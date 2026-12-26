export function testNow(): number {
  return Date.now();
}

export function testIso(): string {
  return new Date(testNow()).toISOString();
}

export function testFutureIso(offsetMs: number): string {
  return new Date(testNow() + offsetMs).toISOString();
}

export function testPastIso(offsetMs: number): string {
  return new Date(testNow() - offsetMs).toISOString();
}

export function waitForTestInterval(offsetMs: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, offsetMs));
}
