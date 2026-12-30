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
const tsxCli = join(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
const steps = [
  ["Apply pending migrations", prismaCli, ["migrate", "deploy"]],
  ["Sync shared learning content", tsxCli, ["prisma/seed.ts", "--content-only"]],
  ["Import missing vocabulary", prismaCli, ["db", "execute", "--schema", "prisma/schema.prisma", "--file", "prisma/seed-vocabulary-5000.sql"]],
  ["Import 3,000 additional vocabulary entries", prismaCli, ["db", "execute", "--schema", "prisma/schema.prisma", "--file", "prisma/seed-vocabulary-additional-3000.sql"]],
];

for (const [label, cli, args] of steps) {
  if (dryRun) {
    console.log("Would run: " + label);
    continue;
  }
  const status = await runProductionSyncStep(label, cli, args, {
    retryConnection: label === "Apply pending migrations",
  });
  if (status !== 0) process.exit(status);
}
