// Respect Google AI Studio Free Tier limits (15 RPM and 250k input tokens per minute). Use one per model.
export class GeminiRpmLimiter {
  private calls: Array<{ at: number; tokens: number }> = [];
  private lock: Promise<void> = Promise.resolve();
  private readonly maxPerWindow: number;
  private readonly windowMs: number;
  private readonly maxTokensPerWindow: number;

  constructor(maxPerWindow = 11, windowMs = 62000, maxTokensPerWindow = 230_000) {
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
    this.maxTokensPerWindow = maxTokensPerWindow;
  }

  async waitTurn(giveUpAfterMs?: number, tokens = 0): Promise<boolean> {
    let release!: () => void;
    const prev = this.lock;
    this.lock = new Promise<void>((res) => {
      release = res;
    });
    await prev;

    try {
      while (true) {
        const now = Date.now();
        this.calls = this.calls.filter((c) => now - c.at < this.windowMs);
        const used = this.calls.reduce((sum, c) => sum + c.tokens, 0);
        // A call bigger than the whole budget still runs, alone in its window.
        const fitsTokens = this.calls.length === 0 || used + tokens <= this.maxTokensPerWindow;
        if (this.calls.length < this.maxPerWindow && fitsTokens) {
          this.calls.push({ at: now, tokens });
          return true;
        }
        const waitMs = Math.max(500, this.windowMs - (now - this.calls[0].at) + 250);
        if (giveUpAfterMs !== undefined && now + waitMs > giveUpAfterMs) return false;
        await new Promise((r) => setTimeout(r, waitMs));
      }
    } finally {
      release();
    }
  }
}