import assert from "node:assert/strict";
import test from "node:test";
import { ConcurrencyLimiter } from "./ConcurrencyManager";

test("ConcurrencyLimiter rejects invalid concurrency limits", () => {
  assert.throws(() => new ConcurrencyLimiter(0), /positive safe integer/);
  assert.throws(() => new ConcurrencyLimiter(Number.NaN), /positive safe integer/);
  assert.throws(() => new ConcurrencyLimiter(1.5), /positive safe integer/);
});

test("ConcurrencyLimiter keeps concurrent work within its configured limit", async () => {
  const limiter = new ConcurrencyLimiter(1);
  let active = 0;
  let peakActive = 0;

  await Promise.all(Array.from({ length: 3 }, () => limiter.run(async () => {
    active++;
    peakActive = Math.max(peakActive, active);
    await new Promise<void>((resolve) => setImmediate(resolve));
    active--;
  })));

  assert.equal(peakActive, 1);
  assert.equal(limiter.getActiveCount(), 0);
  assert.equal(limiter.getQueueSize(), 0);
});
