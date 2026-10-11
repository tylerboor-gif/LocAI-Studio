// Minimal ambient types for the Node built-ins used by vite.config.ts.
//
// Deliberately a local shim rather than a new @types/node devDependency: the
// project's dependency set is frozen on purpose (gpt-tokenizer is the only
// runtime addition in its history), and vite.config touches exactly one Node
// API. If Node usage in config ever grows beyond this, swap the shim for
// @types/node and delete this file — do not keep extending it.
declare module 'node:https' {
  export interface AgentOptions {
    keepAlive?: boolean;
    maxSockets?: number;
    [key: string]: unknown;
  }
  export class Agent {
    constructor(options?: AgentOptions);
  }
  const https: { Agent: typeof Agent };
  export default https;
}
