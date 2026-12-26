import assert from "node:assert/strict";
import { test } from "node:test";
import { isTelephonySimulationEnabled } from "./telephony.simulation";

test("telephony simulation is disabled by default", () => {
  assert.equal(isTelephonySimulationEnabled({ NODE_ENV: "test" } as NodeJS.ProcessEnv), false);
  assert.equal(isTelephonySimulationEnabled({ NODE_ENV: "development" } as NodeJS.ProcessEnv), false);
});

test("telephony simulation requires explicit opt-in outside production", () => {
  assert.equal(isTelephonySimulationEnabled({
    NODE_ENV: "test",
    TELEPHONY_SIMULATION: "true",
  } as NodeJS.ProcessEnv), true);
  assert.equal(isTelephonySimulationEnabled({
    NODE_ENV: "production",
    TELEPHONY_SIMULATION: "true",
  } as NodeJS.ProcessEnv), false);
});
