import assert from "node:assert/strict";
import test from "node:test";
import { runProductionSyncStep } from "../scripts/production-sync-step.mjs";

const output = {log() {}, error() {}};
test("migration retries a transient P1001 and succeeds before running further sync steps", async () => {
  let calls = 0;
  const waits: number[] = [];
  const status = await runProductionSyncStep("migrate", "prisma", ["migrate","deploy"], {
    retryConnection: true, output,
    run: () => ++calls < 3 ? {status:1, stderr:"Error: P1001: Can't reach database"} : {status:0},
    wait: async (delay: number) => { waits.push(delay); },
  });
  assert.equal(status,0);
  assert.equal(calls,3);
  assert.deepEqual(waits,[3000,6000]);
});
test("persistent connection failure still fails deployment after three attempts", async () => {
  let calls = 0;
  const status = await runProductionSyncStep("migrate", "prisma", [], {
    retryConnection:true, output,
    run: () => { calls++; return {status:1, stderr:"P1001"}; },
    wait: async () => {},
  });
  assert.equal(status,1);
  assert.equal(calls,3);
});
test("schema and credentials errors fail immediately without retrying", async () => {
  for (const code of ["P1000","P3009"]) {
    let calls=0;
    const status = await runProductionSyncStep("migrate","prisma",[],{
      retryConnection:true, output,
      run:()=>{calls++;return {status:1,stderr:code};},
      wait:async()=>{assert.fail("must not retry");},
    });
    assert.equal(status,1);
    assert.equal(calls,1);
  }
});
test("content sync is not retried even if its connection fails", async () => {
  let calls=0;
  await runProductionSyncStep("content","seed",[],{
    output, run:()=>{calls++;return {status:1,stderr:"P1001"};},
    wait:async()=>{assert.fail("must not retry");},
  });
  assert.equal(calls,1);
});
