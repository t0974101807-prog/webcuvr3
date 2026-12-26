import assert from "node:assert/strict";
import { test } from "node:test";
import { isPaymentSimulationEnabled } from "./payment.simulation";

test("payment simulation is disabled by default outside production", () => {
  assert.equal(isPaymentSimulationEnabled({ NODE_ENV: "development" } as NodeJS.ProcessEnv), false);
  assert.equal(isPaymentSimulationEnabled({ NODE_ENV: "test" } as NodeJS.ProcessEnv), false);
});

test("payment simulation requires the explicit opt-in", () => {
  assert.equal(isPaymentSimulationEnabled({
    NODE_ENV: "test",
    PAYMENT_SIMULATION: "true",
  } as NodeJS.ProcessEnv), true);
  assert.equal(isPaymentSimulationEnabled({
    NODE_ENV: "production",
    PAYMENT_SIMULATION: "true",
  } as NodeJS.ProcessEnv), false);
});
