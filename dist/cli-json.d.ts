import { Pxxl } from "./index.js";
export declare const EXIT: {
    readonly ok: 0;
    readonly error: 1;
    readonly usage: 2;
    readonly auth: 3;
    readonly forbidden: 4;
    readonly notFound: 5;
    readonly deploymentFailed: 6;
    readonly planLimit: 7;
    readonly unavailable: 8;
    readonly timeout: 9;
    readonly rateLimited: 10;
};
export declare const ERRORS_DOCS_URL = "https://docs.pxxl.app/cli/errors";
export interface CliErrorBody {
    code: string;
    message: string;
    hint: string;
    docsUrl: string;
    deploymentId: string | null;
    phase: string | null;
    status?: number;
}
/** An error the CLI raises itself with a known code and exit code. */
export declare class CliError extends Error {
    readonly code: string;
    readonly exitCode: number;
    readonly extra: Partial<CliErrorBody>;
    constructor(message: string, code: string, exitCode: number, extra?: Partial<CliErrorBody>);
}
/** Converts any thrown value into the stable error body and its exit code. */
export declare function describeError(error: unknown): {
    body: CliErrorBody;
    exitCode: number;
};
/** Prints the failure as JSON on stdout ({ ok: false, error }) and sets the exit code. */
export declare function printJSONError(error: unknown): void;
/** The structured error of a failed deployment, from GET /cli/deployments/:id. */
export declare function deploymentError(deployment: Record<string, unknown>, deploymentId: string, status: string, timedOut?: boolean): CliErrorBody;
/**
 * Waits for a deployment and prints one JSON result: { ok, deploymentId,
 * projectId, status, url, error }. Exit code 6 when it failed, 9 when the
 * wait timed out.
 */
export declare function reportDeploymentJSON(pxxl: Pxxl, started: Record<string, unknown>, wait: boolean): Promise<void>;
//# sourceMappingURL=cli-json.d.ts.map