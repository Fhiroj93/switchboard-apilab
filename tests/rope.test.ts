import { describe, expect, test } from "vitest";
import { planFlight } from "@/lib/motion/flight";
import { HOOK, lengthBetween, NODES, pathThrough, Rope, STEP, type Holds } from "@/lib/motion/rope";

const start = { x: 90, y: 40 };
const plugged: Holds = { start, plug: { x: 480, y: 120, angle: 0 }, hook: null, floor: 320, wall: 0 };
const make = (holds: Holds, bottom = 300) => {
  const rope = new Rope(110);
  rope.length = holds.plug ? [0, lengthBetween(start, holds.plug, bottom)] : [0, 150];
  rope.lay(holds);
  rope.settle(holds);
  return rope;
};
const lowest = (rope: Rope) => Math.max(...rope.y.slice(0, NODES));
const long = (rope: Rope) => Array.from({ length: NODES - 1 }, (_, i) => Math.hypot(rope.x[i + 1] - rope.x[i], rope.y[i + 1] - rope.y[i])).reduce((sum, part) => sum + part, 0);

describe("the cord", () => {
  test("hangs down as far as it was told, and keeps its length", () => {
    for (const plug of [plugged.plug!, { x: 480, y: 260, angle: 0 }, { x: 180, y: 60, angle: 0 }]) {
      const rope = make({ ...plugged, plug });
      expect(Math.abs(lowest(rope) - 300)).toBeLessThan(22);
      expect(Math.abs(long(rope) / (rope.length[0] + rope.length[1]) - 1)).toBeLessThan(0.03);
    }
  });

  test("comes to rest after a pull, so the page can sleep", () => {
    const rope = make(plugged);
    rope.push(12, 900, -900);
    rope.step(plugged);
    expect(rope.speed).toBeGreaterThan(300);
    let seconds = 0;
    while (rope.speed > 2 && seconds < 12) {
      rope.step(plugged);
      seconds += STEP;
    }
    expect(seconds).toBeLessThan(6);
  });

  test("without a hand the plug hangs straight down below its start", () => {
    const rope = make({ ...plugged, plug: null });
    const { x, y, angle } = rope.plugPose();
    expect(Math.abs(x - start.x)).toBeLessThan(3);
    expect(y).toBeGreaterThan(start.y + 140);
    expect(Math.abs(angle - Math.PI / 2)).toBeLessThan(0.05);
  });

  test("stays whole when it is thrown about", () => {
    const rope = make(plugged);
    for (let i = 0; i < 600; i++) {
      const plug = { x: 200 + 260 * Math.sin(i / 7), y: 150 + 140 * Math.cos(i / 5), angle: i / 9 };
      rope.length = [0, lengthBetween(start, plug, 300)];
      rope.step({ ...plugged, plug: i % 100 < 80 ? plug : null });
    }
    for (let i = 0; i <= NODES; i++) {
      expect(Number.isFinite(rope.x[i] + rope.y[i])).toBe(true);
      expect(rope.y[i]).toBeLessThan(340);
    }
  });

  test("lies on the hook for calls through the relay", () => {
    const hook = { x: 290, y: 30 };
    const holds = { ...plugged, hook };
    const rope = new Rope(110);
    rope.length = [lengthBetween(start, hook, 200), lengthBetween(hook, plugged.plug!, 290)];
    rope.lay(holds);
    rope.settle(holds);
    const between = (from: number, to: number) => Math.max(...Array.from(rope.y).slice(from, to));
    expect([rope.x[HOOK], rope.y[HOOK]]).toEqual([hook.x, hook.y]);
    expect(Math.abs(between(0, HOOK) - 200)).toBeLessThan(30);
    expect(Math.abs(between(HOOK + 1, NODES) - 290)).toBeLessThan(30);
  });

  test("a loop falls open by itself", () => {
    const narrow: Holds = { start: { x: 40, y: 20 }, plug: { x: 110, y: 60, angle: 0 }, hook: null, floor: 400, wall: -99 };
    const rope = new Rope(80);
    rope.length = [0, 420];
    rope.lay(narrow);
    // Turns the plug once around itself, which leaves a loop in the cord.
    for (let i = 0; i <= 60; i++) rope.step({ ...narrow, plug: { x: 110 + 60 * Math.sin(i / 9.55), y: 120 - 60 * Math.cos(i / 9.55), angle: i / 9.55 } });
    const looped = rope.hasLoop();
    rope.settle(narrow, 3);
    expect([looped, rope.hasLoop()]).toEqual([true, false]);
  });

  test("is drawn as one unbroken path", () => {
    const rope = make(plugged);
    const path = pathThrough(rope.x, rope.y, NODES);
    expect(path).toMatch(/^M[\d.-]+ [\d.-]+(?:C(?:[\d.-]+ ){5}[\d.-]+)+$/);
    expect(path.match(/C/g)).toHaveLength(NODES - 1);
  });
});

describe("the flight of the plug", () => {
  const to = { x: 480, y: 120, angle: 0 };
  test.each([
    ["from hanging", { x: 90, y: 190, angle: Math.PI / 2 }, 0],
    ["from another socket", { x: 480, y: 300, angle: 0 }, 46],
    ["out and in again", to, 46],
  ])("%s it ends in the socket, in one smooth move", (_, from, pullOut) => {
    const flight = planFlight({ from, to, pullOut, runUp: 46 });
    expect(flight.ms).toBeLessThan(730);
    expect(flight.at(0)).toEqual(from);
    expect(flight.at(-5)).toEqual(from);
    expect(flight.at(flight.ms)).toEqual(to);
    expect(flight.at(9999)).toEqual(to);
    let last = flight.at(0);
    for (let ms = 4; ms <= flight.ms; ms += 4) {
      const now = flight.at(ms);
      expect(Math.hypot(now.x - last.x, now.y - last.y), `at ${ms}`).toBeLessThan(16);
      last = now;
    }
  });
});
