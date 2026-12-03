// Respect Google AI Studio Free Tier limits (15 RPM for gemini-3.5-flash-lite)
export class GeminiRpmLimiter {
  private timestamps: number[] = [];
  private lock: Promise<void> = Promise.resolve();
  private readonly maxPerWindow: number;
  private readonly windowMs: number;

  constructor(maxPerWindow = 11, windowMs = 62000) {
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
  }

  async waitTurn(giveUpAfterMs?: number): Promise<boolean> {
    let release!: () => void;
    const prev = this.lock;
    this.lock = new Promise<void>((res) => {
      release = res;
    });
    await prev;

    try {
      while (true) {
        const now = Date.now();
        this.timestamps = this.timestamps.filter((t) => now - t < this.windowMs);
        if (this.timestamps.length < this.maxPerWindow) {
          this.timestamps.push(now);
          return true;
        }
        const waitMs = Math.max(500, this.windowMs - (now - this.timestamps[0]) + 250);
        if (giveUpAfterMs !== undefined && now + waitMs > giveUpAfterMs) return false;
        await new Promise((r) => setTimeout(r, waitMs));
      }
    } finally {
      release();
    }
  }
}
