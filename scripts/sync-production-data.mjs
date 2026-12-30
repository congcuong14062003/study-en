import { join } from "node:path";
import { runProductionSyncStep } from "./production-sync-step.mjs";

const production = process.env.VERCEL_ENV === "production";
const dryRun = process.argv.includes("--dry-run");

if (!production) {
  console.log("Skipping database synchronization outside Vercel Production.");
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required for Vercel Production database synchronization.");
  process.exit(1);
}

const prismaCli = join(process.cwd(), "node_modules", "prisma", "build", "index.js");
const steps = [
  ["Apply pending migrations", prismaCli, ["migrate", "deploy"]],
];

for (const [label, cli, args] of steps) {
  if (dryRun) {
    console.log("Would run: " + label);
    continue;
  }
  const status = await runProductionSyncStep(label, cli, args, {
    retryConnection: label === "Apply pending migrations",
    env: {...process.env, DATABASE_URL: process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL},
  });
  if (status !== 0) process.exit(status);
}
console.log("Content seed is not run during deployment. Use pnpm db:sync-content explicitly when learning content changes.");
