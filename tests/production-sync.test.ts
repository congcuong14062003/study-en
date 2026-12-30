import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";

const script = join(process.cwd(), "scripts", "sync-production-data.mjs");

function dryRun(vercelEnv: string, databaseUrl?: string) {
  return spawnSync(process.execPath, [script, "--dry-run"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: { ...process.env, VERCEL_ENV: vercelEnv, DATABASE_URL: databaseUrl ?? "" },
  });
}

test("preview builds never synchronize the database", () => {
  const result = dryRun("preview", "postgresql://example.invalid/preview");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Skipping database synchronization/);
  assert.doesNotMatch(result.stdout, /migrations|content|vocabulary/i);
});

test("production requires a database URL", () => {
  const result = dryRun("production");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL is required/);
});

test("production deploy applies migrations without repeating content seed or vocabulary import", () => {
  const result = dryRun("production", "postgresql://example.invalid/production");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Would run: Apply pending migrations/);
  assert.doesNotMatch(result.stdout, /Would run:.*(content|vocabulary)/i);
  assert.match(result.stdout, /Content seed is not run during deployment/);
});

test("content sync is an explicit separate command and cannot run in Preview", () => {
  const script = join(process.cwd(), "scripts", "sync-learning-content.mjs");
  const run = (env: string) => spawnSync(process.execPath, [script, "--dry-run"], {
    cwd:process.cwd(), encoding:"utf8",
    env:{...process.env, VERCEL_ENV:env, DATABASE_URL:"postgresql://example.invalid/test"},
  });
  const result = run("production");
  assert.equal(result.status,0);
  assert.match(result.stdout,/shared learning content[\s\S]*missing vocabulary[\s\S]*3,000 additional vocabulary/i);
  const preview = run("preview");
  assert.equal(preview.status,1);
  assert.doesNotMatch(preview.stdout,/Would run/);
});
