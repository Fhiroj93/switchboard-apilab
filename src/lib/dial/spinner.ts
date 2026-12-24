import { everyFrame, prefersCalm } from "@/lib/motion/spring";
import { clockwise, follow, fullTurn, hasDialled, type Digit } from "./turn";

/** Degrees per second when nobody holds the dial. Back is slower and even: a small brake sees to that. */
const FORWARD = 720;
const BACK = 430;

/** Turns the dial. It follows the finger, runs back by itself, and says which digit was dialled. */
export class Spinner {
  private turned = 0;
  private digit: Digit | null = null;
  private finger: number | null = null;
  private way: "forward" | "back" | null = null;
  private moved = 0;
  private stop: (() => void) | null = null;

  constructor(
    private readonly wheel: SVGElement,
    private readonly onDial: (digit: Digit) => void,
  ) {}

  /** Dials a digit without a finger, for clicks and the keyboard. */
  dial(digit: Digit) {
    if (this.way || this.finger !== null) return;
    if (prefersCalm()) return this.onDial(digit);
    this.digit = digit;
    this.run("forward");
  }

  /** `angle` is where the finger is, seen from the middle of the dial. */
  hold(digit: Digit, angle: number): boolean {
    if (this.way === "forward") return false;
    this.stop?.();
    this.way = this.stop = null;
    this.digit = digit;
    this.finger = angle;
    this.moved = this.turned = 0;
    this.draw();
    return true;
  }

  move(angle: number) {
    if (this.finger === null || this.digit === null) return;
    const step = clockwise(this.finger, angle);
    this.finger = angle;
    this.moved += Math.abs(step);
    this.turned = follow(this.turned, step, this.digit);
    this.draw();
  }

  /** Returns true when the finger only tapped, so the click may dial. */
  letGo(): boolean {
    const { digit } = this;
    if (this.finger === null || digit === null) return false;
    this.finger = null;
    if (this.moved < 4) return true;
    if (hasDialled(this.turned, digit)) this.onDial(digit);
    this.run("back");
    return false;
  }

  destroy() {
    this.stop?.();
  }

  private run(way: "forward" | "back") {
    this.way = way;
    this.stop ??= everyFrame((seconds) => {
      const digit = this.digit!;
      if (this.way === "forward") {
        this.turned = Math.min(fullTurn(digit), this.turned + FORWARD * seconds);
        if (this.turned === fullTurn(digit)) {
          this.way = "back";
          this.onDial(digit);
        }
      } else this.turned = Math.max(0, this.turned - BACK * seconds);
      this.draw();
      const goesOn = this.way === "forward" || this.turned > 0;
      if (!goesOn) this.way = this.stop = null;
      return goesOn;
    });
  }

  private draw() {
    this.wheel.style.transform = `rotate(${this.turned.toFixed(2)}deg)`;
  }
}
