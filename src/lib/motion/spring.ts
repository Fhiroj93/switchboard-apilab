/** A weight on a spring. Everything on this site that moves to a place and settles there uses it. */
export class Spring {
  speed = 0;

  constructor(
    public value: number,
    /** How hard it pulls, and how much it is slowed down. With damping = 2 * sqrt(stiffness) it never swings past its goal. */
    private readonly stiffness = 120,
    private readonly damping = 14,
    public goal = value,
  ) {}

  /** Moves on in small steps, so that a slow frame never makes it explode. */
  advance(seconds: number) {
    const step = 1 / 240;
    for (let left = Math.min(seconds, 0.1); left > 0; left -= step) {
      const time = Math.min(step, left);
      this.speed += ((this.goal - this.value) * this.stiffness - this.speed * this.damping) * time;
      this.value += this.speed * time;
    }
  }

  isStill(precision = 0.005) {
    return Math.abs(this.goal - this.value) < precision && Math.abs(this.speed) < precision * 8;
  }

  rest() {
    this.value = this.goal;
    this.speed = 0;
  }
}

export const prefersCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls a function on every frame until it returns false. Returns a way to stop it. */
export function everyFrame(work: (seconds: number, now: number) => boolean): () => void {
  let before = performance.now();
  let frame = requestAnimationFrame(function next(now) {
    const seconds = Math.min(0.1, Math.max(0, (now - before) / 1000));
    before = now;
    frame = work(seconds, now) ? requestAnimationFrame(next) : 0;
  });
  return () => cancelAnimationFrame(frame);
}
