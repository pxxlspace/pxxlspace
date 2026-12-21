# Pxxl docs style

How every page in `docs/` is written. Based on the page pattern of well-run platform docs: short task names in the sidebar, the same skeleton on every page, tables for facts, a troubleshooting list and next steps at the end.

## Names

- **Sidebar name (`sidebarTitle`)**: what the reader wants to do, 1 to 4 words, sentence case. Tasks are verbs: "Add a custom domain", "Roll back a deployment", "Manage environment variables", "Connect a database". Concepts are plain nouns: "Projects and services", "How builds work", "Request lifecycle". Troubleshooting pages are the symptom: "502 Bad Gateway", "Build failed", "Deployment is stuck".
- **Page title (`title`)**: the sidebar name, or a slightly longer form after a colon when it helps: "Project metrics: CPU, memory and response time". Never a marketing line.
- **Description**: one plain sentence that says what the page lets you do. It is shown under the title and in search.
- Never a small label above a title, and no emoji in titles.

## Page skeleton

Use the parts that apply, in this order:

1. **Opening, 1 or 2 short paragraphs.** What it is and what it's for, in the reader's terms. When a neighbour feature is easy to confuse, say what this is not and link the other ("This is separate from web analytics, which counts visitors").
2. **At a glance table** (optional) for limits, plans, where it runs: a two-column table with an empty header row (`| | |`).
3. **## Prerequisites** (task pages): a short bullet list. Plan, project type, access.
4. **Task sections** named as actions: "## Add a domain", "## Change the size", "## Remove it". Steps use `<Steps>` with `<Step title="...">`, one click or command per step. Bold the exact UI labels: **Secrets**, **New file**. Put a screenshot in a `<Frame>` right after the step it shows.
5. **Reference sections**: tables for fields, options, limits, plans, metrics. A "Which one to use" or "When to use X vs Y" table when the reader has to choose.
6. **## Troubleshooting**: a list of bold symptoms, each followed by the cause and the fix in one or two sentences. `- **Gauges show 0% with traffic.** ...`. Only real problems we know of.
7. **## Next steps**: 2 or 3 bullets, each a link and a few words on why: `- [Logs](/observability/logs), for what your app printed.`

## Writing

- Plain words, short sentences, active voice, second person ("you"). Present tense.
- Say what happens and why it matters. One practical tip beats three generic ones.
- No filler ("simply", "just", "easily", "powerful", "seamless", "robust"). No "In this guide we will".
- Numbers as numerals with units: 500 KB, 30 days, 2,048 rules.
- UI labels bold and exactly as they appear. Code, paths, env names and commands in backticks.
- Dashes: avoid em dashes; use a comma, a colon or a new sentence.
- Plans are Free, Plus, Pro and Enterprise. Don't add prices: link to pricing only where a page already did.
- Never show internal infrastructure: no IP addresses, internal hostnames, ports of Pxxl's own services, Tailscale, Vault internals, host names.

## Rules for the rewrite

- **Keep every fact.** Restructure, rename and tighten, but don't drop a limit, a plan rule, a command or a caveat, and never invent one. If something is unclear, keep the original wording.
- Keep every page's URL (file path). Don't move or delete files.
- Keep every image and its alt text. Keep code blocks working.
- Keep headings that other pages link to by anchor: before renaming a heading, `git grep -n "<page-path>#<anchor>" docs` and keep that heading text if anything links to it.
- Mintlify components only: Steps, Step, Frame, Card, CardGroup, Note, Warning, Tip, Tabs, Tab, Accordion, CodeGroup, ParamField, ResponseField.
