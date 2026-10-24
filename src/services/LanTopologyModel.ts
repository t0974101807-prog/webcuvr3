export function calculateBytesPerSecond(
  previousCounter: bigint | null,
  currentCounter: bigint,
  elapsedMs: number,
): number {
  if (previousCounter === null || currentCounter < previousCounter || elapsedMs <= 0) return 0;
  const bytesPerSecond = Number(currentCounter - previousCounter) * 1000 / elapsedMs;
  return Number.isFinite(bytesPerSecond) ? Math.max(0, bytesPerSecond) : 0;
}
