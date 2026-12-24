import type { FailureKind } from "@/lib/call/types";
import type { Route } from "@/lib/request/types";
import { CordView, PLUG_LENGTH } from "./cord-view";
import { planFlight, type Flight } from "./flight";
import { followHand, type Hand } from "./hand";
import { Pulse } from "./pulse";
import { HOOK, lengthBetween, NODES, Rope, STEP, type Holds, type Point, type Pose } from "./rope";
import { everyFrame, prefersCalm } from "./spring";

type Ending = "answered" | "ringing" | FailureKind;

/** What the board tells the rest of the page. */
export interface ExchangeEvents {
  /** The visitor put the plug into a socket. */
  onPlug: (line: string) => void;
  /** The visitor took the plug. */
  onPull: () => void;
}

const HANGING = 150;
/** Nobody waits longer than this for an animation, for example when the page is in the background. */
const PATIENCE_MS = 1000;

const later = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * The cord between you and the other side. It flies into a socket when a call is made, carries the light
 * of the call and falls out when the call fails. Its loop runs only while something moves.
 */
class Exchange {
  private view: CordView | null = null;
  private rope = new Rope(PLUG_LENGTH);
  private events: ExchangeEvents | null = null;
  private line: string | null = null;
  private route: Route = "direct";
  /** Where the plug is, while a socket, a hand or a flight holds it. */
  private plug: Pose | null = null;
  private flight: (Flight & { began: number; done: () => void }) | null = null;
  private hook: { from: Point; began: number } | null = null;
  private goal: [number, number] = [0, HANGING];
  private pulse = new Pulse((at) => this.view?.drawPulse(at));
  private grip: Point | null = null;
  private quiet = 0;
  private rest = 0;
  private stopLoop: (() => void) | null = null;

  /** Connects the cord with the elements of the board. Returns a function that disconnects it. */
  attach(root: HTMLElement, events: ExchangeEvents): () => void {
    this.view = new CordView(root);
    this.events = events;
    this.reset();
    const resize = new ResizeObserver(() => {
      this.view?.measure();
      this.reset();
    });
    resize.observe(root);
    const off = new AbortController();
    followHand(this.view, this.hand, off.signal);
    return () => {
      off.abort();
      resize.disconnect();
      this.stopLoop?.();
      this.flight?.done();
      this.pulse.stop();
      this.stopLoop = this.flight = this.view = this.events = null;
    };
  }

  /** Brings the plug to a line. Resolves when it clicks in. */
  async place(line: string, route: Route): Promise<void> {
    const { view } = this;
    const jack = view?.jacks.get(line);
    if (!view || !jack) return;
    this.flight?.done();
    const from = this.rope.plugPose();
    const wasPlugged = this.line !== null;
    const to = view.seat(jack);
    this.line = line;
    this.setRoute(route);
    view.mark("plugged", null);
    if (prefersCalm() || document.hidden) return this.seat();
    await Promise.race([
      new Promise<void>((done) => {
        this.flight = { ...planFlight({ from, to, pullOut: wasPlugged ? 44 * view.scale : 0, runUp: 44 * view.scale }), began: performance.now(), done };
        this.wake();
      }),
      later(PATIENCE_MS),
    ]);
    // Without frames nothing has moved yet. Then it simply is where it belongs.
    if (this.flight && this.line === line) this.seat();
  }

  /** Shows how the call ended. Resolves when the news has travelled back to you. */
  async finish(ending: Ending): Promise<void> {
    if (!this.view || prefersCalm() || document.hidden) {
      this.pulse.stop();
      if (ending !== "answered" && ending !== "ringing") this.hang();
      return;
    }
    if (ending === "answered" || ending === "ringing") {
      const isHome = this.pulse.comeHome();
      this.wake();
      return Promise.race([isHome, later(PATIENCE_MS)]);
    }
    this.pulse.stop();
    if (ending !== "stopped" || this.line) this.fall(ending === "timeout" ? 60 : 420);
    await later(260);
  }

  /** The plug sits in the socket. The jolt runs back through the cord. */
  private seat() {
    const { view, rope, line } = this;
    const jack = line === null ? undefined : view?.jacks.get(line);
    const flight = this.flight;
    this.flight = null;
    if (view && jack) {
      this.plug = view.seat(jack);
      this.goal = this.lengthsTo(this.plug);
      view.mark("plugged", line);
      if (prefersCalm() || document.hidden) this.reset();
      else {
        for (let i = NODES - 9; i < NODES - 2; i++) rope.push(i, 60, 260);
        this.pulse.goOut();
        this.wake();
      }
    }
    flight?.done();
  }

  /** The plug jumps out and swings below "You" until it is still. */
  private fall(kick: number) {
    this.view?.mark("plugged", null);
    this.line = null;
    this.plug = null;
    this.grip = null;
    this.setRoute("direct");
    this.goal = [0, HANGING * (this.view?.scale ?? 1)];
    this.rope.push(NODES - 1, -kick, -kick * 0.5);
    this.rope.push(NODES, -kick * 0.7, -kick * 0.2);
    this.wake();
  }

  private hang() {
    this.line = null;
    this.plug = null;
    this.setRoute("direct");
    this.view?.mark("plugged", null);
    this.reset();
  }

  private setRoute(route: Route) {
    this.route = route;
    if (!this.view) return;
    this.view.root.dataset.route = route;
    const isOverHook = route === "relay" && this.view.hook !== null;
    if (isOverHook === (this.hook !== null)) return;
    const { rope } = this;
    const whole = rope.length[0] + rope.length[1];
    if (isOverHook) {
      this.hook = { from: { x: rope.x[HOOK], y: rope.y[HOOK] }, began: performance.now() };
      rope.length = [(whole * HOOK) / (NODES - 1), whole * (1 - HOOK / (NODES - 1))];
    } else {
      this.hook = null;
      rope.length = [0, whole];
    }
  }

  /** How much cord is out. A plug on its way pulls it almost tight, and in a socket it gets its slack. */
  private lengthsTo(plug: Point, isOnItsWay = false): [number, number] {
    const { start, hook, floor, scale } = this.view!;
    if (isOnItsWay) {
      const tight = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) * 1.1 + 24 * scale;
      return this.hook && hook ? [tight(start, hook), tight(hook, plug)] : [0, Math.max(HANGING * scale, tight(start, plug))];
    }
    // Between two near points the cord is shorter, so it hangs in a calm curve and not in a heap.
    const deepest = floor - 10 * scale;
    const slack = (a: Point, b: Point, most = deepest) => lengthBetween(a, b, Math.min(most, Math.max(a.y, b.y) + Math.abs(b.x - a.x) * 0.7));
    return this.hook && hook ? [slack(start, hook, start.y + (deepest - start.y) * 0.62), slack(hook, plug)] : [0, slack(start, plug)];
  }

  /** Puts everything where it belongs at once: at the start, after a change of size and without motion. */
  private reset() {
    const { view, rope } = this;
    if (!view) return;
    const jack = this.line === null ? undefined : view.jacks.get(this.line);
    this.setRoute(this.route);
    rope.plugLength = PLUG_LENGTH * view.scale;
    if (jack) {
      if (this.flight) this.flight.done();
      this.flight = null;
      this.plug = view.seat(jack);
      view.mark("plugged", this.line);
    }
    this.goal = this.plug ? this.lengthsTo(this.plug) : [0, HANGING * view.scale];
    rope.length = [...this.goal];
    if (this.hook) this.hook.began = 0;
    const holds = this.holds(performance.now());
    rope.lay(holds);
    rope.settle(holds);
    view.draw(rope, jack ?? null);
    view.root.dataset.ready = "";
  }

  private holds(now: number): Holds {
    const { start, hook, floor, left, scale } = this.view!;
    const holds: Holds = { start, plug: this.plug, floor, wall: 14 * scale - left, hook: null };
    if (!this.hook || !hook) return holds;
    const { from, began } = this.hook;
    const part = 1 - (1 - Math.min(1, Math.max(0, (now - began) / 260))) ** 3;
    return { ...holds, hook: { x: from.x + (hook.x - from.x) * part, y: from.y + (hook.y - from.y) * part } };
  }

  private wake() {
    this.quiet = 0;
    this.stopLoop ??= everyFrame((seconds, now) => {
      const goesOn = this.tick(seconds, now);
      if (!goesOn) this.stopLoop = null;
      return goesOn;
    });
  }

  private tick(seconds: number, now: number): boolean {
    const { view, rope, flight } = this;
    if (!view) return false;
    if (flight) {
      this.plug = flight.at(now - flight.began);
      this.goal = this.lengthsTo(this.plug, true);
      if (now - flight.began >= flight.ms) this.seat();
    }
    const holds = this.holds(now);
    this.rest = Math.min(this.rest + seconds, STEP * 6);
    for (; this.rest >= STEP; this.rest -= STEP) {
      this.reelIn();
      rope.step(holds);
      this.quiet = rope.speed < 5 && !flight && !this.grip ? this.quiet + 1 : 0;
    }
    const isStill = this.quiet > 24;
    if (!isStill) view.draw(rope, (this.line !== null && view.jacks.get(this.line)) || null);
    this.pulse.move(now);
    return !isStill || this.pulse.isRunning;
  }

  /** The cord is wound up inside the panel, so its length follows the plug. It never becomes too short. */
  private reelIn() {
    const { length } = this.rope;
    const { start, scale } = this.view!;
    const pull = 1 - Math.exp((-9 / (scale * scale)) * STEP);
    const least = this.plug && !this.hook ? Math.hypot(this.plug.x - start.x, this.plug.y - start.y) * 1.03 : 0;
    length[0] += (this.goal[0] - length[0]) * pull;
    length[1] = Math.max(length[1] + (this.goal[1] - length[1]) * pull, least);
  }

  private readonly hand: Hand = {
    take: (at) => {
      this.events?.onPull();
      this.flight?.done();
      this.flight = null;
      this.pulse.stop();
      this.setRoute("direct");
      this.line = null;
      this.view!.mark("plugged", null);
      this.plug = this.rope.plugPose();
      this.grip = { x: at.x - this.plug.x, y: at.y - this.plug.y };
      this.view!.root.dataset.held = "";
      this.wake();
    },
    move: (at) => {
      const { view, grip, plug } = this;
      if (!view || !grip || !plug) return;
      // The hand slides to the middle of the plug while it turns level.
      grip.x += (62 * view.scale - grip.x) * 0.2;
      grip.y -= grip.y * 0.2;
      this.plug = { x: at.x - grip.x, y: at.y - grip.y, angle: plug.angle * 0.8 };
      this.goal = this.lengthsTo(this.plug, true);
      view.mark("near", view.nearest(this.plug));
      this.wake();
    },
    letGo: () => {
      const { view, plug } = this;
      if (!view || !this.grip || !plug) return;
      const line = view.nearest(plug);
      this.grip = null;
      delete view.root.dataset.held;
      view.mark("near", null);
      if (line) this.events?.onPlug(line);
      else this.fall(0);
    },
    // The mouse can pluck the cord like a string.
    brush: (at, by) => {
      if (!prefersCalm() && this.rope.pluck(at, by)) this.wake();
    },
  };
}

export const exchange = new Exchange();
