const OUT_MS = 420;
const HOME_MS = 300;
const GAP_MS = 380;

/** The light that runs through the cord: out again and again while a call is on its way, and home once with the answer. */
export class Pulse {
  private run: { began: number; isGoingHome: boolean; done?: () => void } | null = null;

  /** `draw` gets a place between 0 (you) and 1 (the plug), or null when there is no light. */
  constructor(private readonly draw: (at: number | null) => void) {}

  get isRunning() {
    return this.run !== null;
  }

  goOut() {
    this.run = { began: performance.now(), isGoingHome: false };
  }

  /** Resolves when the light has arrived at your side. */
  comeHome(): Promise<void> {
    return new Promise((done) => {
      this.run = { began: performance.now(), isGoingHome: true, done };
    });
  }

  move(now: number) {
    if (!this.run) return;
    const { began, isGoingHome } = this.run;
    const time = now - began;
    if (isGoingHome && time >= HOME_MS) return this.stop();
    const part = isGoingHome ? 1 - time / HOME_MS : (time % (OUT_MS + GAP_MS)) / OUT_MS;
    this.draw(part <= 1 ? part : null);
  }

  stop() {
    const { run } = this;
    this.run = null;
    this.draw(null);
    run?.done?.();
  }
}
