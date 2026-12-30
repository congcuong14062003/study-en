import { spawnSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";

/**
 * @param {string} label
 * @param {string} cli
 * @param {string[]} args
 * @param {{
 *   retryConnection?: boolean,
 *   run?: (command: string, args: string[], options: import("node:child_process").SpawnSyncOptionsWithStringEncoding) => {status: number | null, stdout?: string, stderr?: string, error?: Error},
 *   wait?: (delay: number) => Promise<unknown>,
 *   output?: Pick<Console, "log" | "error">,
 *   env?: NodeJS.ProcessEnv
 * }} options
 */
export async function runProductionSyncStep(label, cli, args, {
  retryConnection = false,
  run = spawnSync,
  wait = setTimeout,
  output = console,
  env = process.env,
} = {}) {
  const attempts = retryConnection ? 3 : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    output.log("Running: " + label + (attempt > 1 ? " (attempt " + attempt + "/" + attempts + ")" : ""));
    const result = run(process.execPath, [cli, ...args], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, env });
    if (result.stdout) output.log(result.stdout);
    if (result.stderr) output.error(result.stderr);
    if (result.error) {
      output.error(result.error);
      return 1;
    }
    if (result.status === 0) return 0;
    const connectionFailure = /\bP1001\b/.test((result.stdout || "") + (result.stderr || ""));
    if (!connectionFailure || attempt === attempts) {
      if (connectionFailure) output.error(
        "Production database is unreachable. Check DATABASE_URL and DIRECT_URL in Vercel Production and the database provider status, then redeploy.",
      );
      return result.status ?? 1;
    }
    const delay = attempt * 3000;
    output.log("Database connection failed (P1001). Retrying in " + delay / 1000 + " seconds.");
    await wait(delay);
  }
  return 1;
}
