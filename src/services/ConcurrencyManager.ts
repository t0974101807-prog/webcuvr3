export class ConcurrencyLimiter {
  private activeCount = 0;
  private queue: (() => void)[] = [];

  constructor(private maxConcurrency: number) {
    if (!Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1) {
      throw new RangeError("Concurrency limit must be a positive safe integer.");
    }
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.activeCount >= this.maxConcurrency) {
      await new Promise<void>((resolve) => {
        this.queue.push(resolve);
      });
    }
    this.activeCount++;
    try {
      return await fn();
    } finally {
      this.activeCount--;
      const next = this.queue.shift();
      if (next) {
        next();
      }
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  getQueueSize(): number {
    return this.queue.length;
  }

  getMaxConcurrency(): number {
    return this.maxConcurrency;
  }
}

function readConcurrencyLimit(environmentKey: string, fallback: number): number {
  const configured = process.env[environmentKey];
  if (configured === undefined || configured.trim() === "") {
    return fallback;
  }

  const limit = Number(configured);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new Error(`${environmentKey} must be a positive safe integer.`);
  }
  return limit;
}

// Concurrency bounds matching requirements and ENV overrides
export const pdfLimiter = new ConcurrencyLimiter(
  readConcurrencyLimit("PDF_MAX_CONCURRENCY", 2)
);

export const ocrLimiter = new ConcurrencyLimiter(
  readConcurrencyLimit("OCR_MAX_CONCURRENCY", 2)
);

export const aiLimiter = new ConcurrencyLimiter(
  readConcurrencyLimit("AI_MAX_CONCURRENCY", 3)
);

export const embeddingLimiter = new ConcurrencyLimiter(
  readConcurrencyLimit("EMBEDDING_MAX_CONCURRENCY", 3)
);

export const reportLimiter = new ConcurrencyLimiter(
  readConcurrencyLimit("REPORT_MAX_CONCURRENCY", 2)
);
