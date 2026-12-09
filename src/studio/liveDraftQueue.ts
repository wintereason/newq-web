/** One draft request at a time. The first draft appears promptly, then new speech is batched. */
export class LiveDraftQueue {
  private dirty = false;
  private lastStart = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;

  constructor(private readonly update: () => Promise<void>, private readonly intervalMs = 20_000) {}

  markDirty(): void {
    this.dirty = true;
    this.schedule();
  }

  private schedule(): void {
    if (!this.dirty || this.running || this.timer !== undefined) return;
    const delay = Math.max(0, this.lastStart + this.intervalMs - Date.now());
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.run();
    }, delay);
  }

  private run(): Promise<void> | undefined {
    if (!this.dirty || this.running) return this.running;
    this.dirty = false;
    this.lastStart = Date.now();
    this.running = Promise.resolve().then(this.update).finally(() => {
      this.running = undefined;
      this.schedule();
    });
    return this.running;
  }

  /** After the recorder and transcription queue drain, publish any last words. */
  async flush(): Promise<void> {
    await this.running;
    while (this.dirty) {
      clearTimeout(this.timer);
      this.timer = undefined;
      await this.run();
    }
  }

  cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.dirty = false;
    this.lastStart = -Infinity;
  }
}
