import type { Pxxl } from "./index.js";
export declare const toolsHelp: {
    tunnel: string;
    webhook: string;
    check: string;
    tools: string;
};
export declare function tunnelCommand(pxxl: Pxxl, args: string[]): Promise<boolean | void>;
export declare function webhookCommand(pxxl: Pxxl, args: string[]): Promise<boolean | void>;
export declare function checkCommand(pxxl: Pxxl, args: string[]): Promise<boolean | undefined>;
export declare function toolsCommand(pxxl: Pxxl, args: string[]): Promise<boolean | undefined>;
//# sourceMappingURL=cli-tools.d.ts.map