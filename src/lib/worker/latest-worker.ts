/** The question was replaced by a newer one, so nobody waits for this answer any more. */
export class Outdated extends Error {}
/** The worker needed longer than allowed and was stopped. */
export class TookTooLong extends Error {}

interface Waiting<Answer> {
  resolve: (answer: Answer) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Does slow work in another thread, so the page never freezes. Only the newest question counts: when a new
 * one comes in while the old one is still being worked on, the old worker is thrown away.
 */
export class LatestWorker<Question, Answer> {
  private worker: Worker | null = null;
  private waiting: Waiting<Answer> | null = null;

  constructor(
    private readonly make: () => Worker,
    private readonly limitMs?: number,
  ) {}

  ask(question: Question): Promise<Answer> {
    if (this.waiting) this.stop(new Outdated());
    const worker = (this.worker ??= this.make());
    return new Promise((resolve, reject) => {
      const timer = this.limitMs ? setTimeout(() => this.stop(new TookTooLong()), this.limitMs) : undefined;
      this.waiting = { resolve, reject, timer };
      worker.onmessage = ({ data }: MessageEvent<Answer>) => this.settle()?.resolve(data);
      worker.onerror = (event) => {
        event.preventDefault();
        this.stop(new Error(event.message || "The worker stopped."));
      };
      worker.postMessage(question);
    });
  }

  stop(reason: Error = new Outdated()) {
    this.worker?.terminate();
    this.worker = null;
    this.settle()?.reject(reason);
  }

  private settle() {
    const { waiting } = this;
    this.waiting = null;
    clearTimeout(waiting?.timer);
    return waiting;
  }
}
