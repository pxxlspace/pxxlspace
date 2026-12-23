import { flag, statusTone } from "./cli-platform.js";
// One-off jobs: `pxxl jobs run "<command>"` runs a command once in a new container
// of the linked project's running app and streams its output; `pxxl jobs`
// lists, follows and cancels them.
const tty = () => !process.env.NO_COLOR && process.stdout.isTTY;
const paint = (code) => (value) => (tty() ? `\u001b[${code}m${value}\u001b[0m` : value);
const dim = paint(2);
const red = paint(31);
const green = paint(32);
const cyan = paint(36);
const print = (value = "") => process.stdout.write(`${value}\n`);
const record = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
const text = (value) => (value === undefined || value === null ? "" : String(value));
const sleep = (ms) => new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
/** The command is everything after `run` that isn't a pxxl flag, or what follows `--`. */
export function jobCommandFromArgs(args) {
    const dash = args.indexOf("--");
    if (dash >= 0)
        return args.slice(dash + 1).join(" ").trim();
    const out = [];
    for (let index = 0; index < args.length; index += 1) {
        const arg = args[index];
        if (["--project", "--timeout", "--team"].includes(arg)) {
            index += 1;
            continue;
        }
        if (arg.startsWith("--"))
            continue;
        out.push(arg);
    }
    return out.join(" ").trim();
}
export function jobTimeoutSeconds(value) {
    if (!value)
        return undefined;
    const match = /^(\d+)\s*(s|m|h)?$/i.exec(value.trim());
    if (!match)
        throw new Error("--timeout takes seconds or a duration such as 90s, 15m or 1h");
    const amount = Number(match[1]);
    return amount * ({ s: 1, m: 60, h: 3600 }[(match[2] || "s").toLowerCase()]);
}
const helpText = () => `Usage:
  ${cyan('pxxl jobs run "<command>"')} [--timeout 15m] [--detach] [--project <id>]
  ${cyan("pxxl jobs run --")} npm run migrate
  ${cyan("pxxl jobs")} [ls]                 Recent jobs of the linked project
  ${cyan("pxxl jobs logs")} <job-id> [-f]   Output of a job (-f follows it)
  ${cyan("pxxl jobs cancel")} <job-id>      Stop a running job`;
export async function runJobCommand(pxxl, ctx, args) {
    const command = jobCommandFromArgs(args);
    if (!command || args.includes("--help"))
        return print(helpText());
    const projectId = await ctx.resolveProject(args);
    const job = record(await pxxl.runProjectJob(projectId, { command, timeoutSeconds: jobTimeoutSeconds(flag(args, "--timeout")) }));
    const jobId = text(job.id);
    if (args.includes("--json") && args.includes("--detach"))
        return print(JSON.stringify(job, null, 2));
    print(dim(`Job ${jobId} queued: ${command}`));
    if (args.includes("--detach"))
        return print(dim(`Follow it with pxxl jobs logs ${jobId} -f`));
    const final = await followJob(pxxl, projectId, jobId);
    if (args.includes("--json"))
        return print(JSON.stringify(final, null, 2));
    const status = text(final.status);
    if (status !== "succeeded")
        process.exitCode = typeof final.exitCode === "number" && final.exitCode > 0 ? final.exitCode : 1;
}
/** Prints the job's output as it arrives and returns the finished job. Ctrl-C cancels it. */
export async function followJob(pxxl, projectId, jobId, options = { cancelOnInterrupt: true }) {
    let after = 0;
    let interrupted = false;
    const onInterrupt = () => {
        if (interrupted)
            process.exit(130);
        interrupted = true;
        print(dim("\nCancelling the job… (Ctrl-C again to stop waiting)"));
        void pxxl.cancelProjectJob(projectId, jobId).catch(() => undefined);
    };
    if (options.cancelOnInterrupt)
        process.on("SIGINT", onInterrupt);
    try {
        for (;;) {
            const page = record(await pxxl.projectJobLogs(projectId, jobId, after));
            for (const line of Array.isArray(page.lines) ? page.lines : []) {
                const entry = record(line);
                const message = text(entry.message);
                print(entry.type === "system" ? dim(message) : message);
                after = Math.max(after, Number(entry.n) || after);
            }
            const job = record(page.job);
            if (page.done && !(Array.isArray(page.lines) && page.lines.length)) {
                const status = text(job.status);
                print(status === "succeeded" ? green("✓ Job succeeded") : red(`✗ Job ${status.replace("_", " ")}${job.exitCode != null ? ` (exit ${job.exitCode})` : ""}${job.error ? `: ${job.error}` : ""}`));
                return job;
            }
            await sleep(1500);
        }
    }
    finally {
        if (options.cancelOnInterrupt)
            process.off("SIGINT", onInterrupt);
    }
}
export async function jobsCommand(pxxl, ctx, args) {
    const [sub = "ls", target] = args.filter((arg) => !arg.startsWith("-") && arg !== flag(args, "--project") && arg !== flag(args, "--limit"));
    if (sub === "help")
        return print(helpText());
    // `pxxl run` runs a command on this machine with the project's variables;
    // `pxxl jobs run` runs it once on Pxxl, in a copy of the app.
    if (sub === "run") {
        const rest = [...args];
        rest.splice(rest.indexOf("run"), 1);
        return runJobCommand(pxxl, ctx, rest);
    }
    const projectId = await ctx.resolveProject(args);
    if (sub === "logs") {
        if (!target)
            throw new Error("pxxl jobs logs <job-id>");
        if (args.includes("-f") || args.includes("--follow"))
            return void (await followJob(pxxl, projectId, target, { cancelOnInterrupt: false }));
        const page = record(await pxxl.projectJobLogs(projectId, target, 0));
        for (const line of Array.isArray(page.lines) ? page.lines : [])
            print(text(record(line).message));
        return print(dim(`status: ${text(record(page.job).status)}`));
    }
    if (sub === "cancel") {
        if (!target)
            throw new Error("pxxl jobs cancel <job-id>");
        const job = record(await pxxl.cancelProjectJob(projectId, target));
        return print(`${green("✓")} ${text(job.status) === "cancelled" ? "Cancelled" : "Stopping"} ${target}`);
    }
    const result = record(await pxxl.projectJobs(projectId, { limit: Number(flag(args, "--limit")) || 20 }));
    if (args.includes("--json"))
        return print(JSON.stringify(result, null, 2));
    const jobs = Array.isArray(result.jobs) ? result.jobs.map(record) : [];
    if (!jobs.length)
        return print(dim('No jobs yet. Run one with pxxl jobs run "<command>".'));
    for (const job of jobs) {
        const took = typeof job.durationMs === "number" ? `${(job.durationMs / 1000).toFixed(1)}s` : "-";
        print(`${text(job.id).padEnd(26)} ${statusTone(text(job.status)).padEnd(tty() ? 20 : 10)} ${took.padStart(8)}  ${dim(text(job.trigger).padEnd(6))} ${text(job.command).slice(0, 60)}`);
    }
}
