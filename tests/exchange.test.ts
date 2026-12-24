import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { exchange } from "@/lib/motion/exchange";

/** Just enough of a page for the cord: boxes, attributes and frames. */
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
const drawn = new Map<string, string>();
const part = (name: string, box: Box = { left: 0, top: 0, width: 0, height: 0 }) => ({
  dataset: {} as Record<string, string>,
  style: {} as Record<string, string>,
  getBoundingClientRect: () => box,
  setAttribute: (key: string, value: string) => void drawn.set(`${name} ${key}`, value),
  addEventListener: () => {},
});
const jack = (id: string, top: number) => Object.assign(part(id, { left: 588, top, width: 24, height: 24 }), { dataset: { jack: id } as Record<string, string> });
const jacks = [jack("books", 60), jack("own", 290)];
const parts: Record<string, ReturnType<typeof part>> = {
  "[data-pulse]": part("pulse"),
  "[data-plug]": part("plug"),
  "[data-tip]": part("tip"),
  "[data-gland]": part("gland", { left: 50, top: 6, width: 40, height: 40 }),
  "[data-hook]": part("hook", { left: 320, top: 14, width: 24, height: 24 }),
};
/** The same board on a phone: everything is close together. */
const phone = {
  jacks: Array.from({ length: 8 }, (_, i) => jack(`p${i}`, 50 + i * 44)).map((item) => Object.assign(item, { getBoundingClientRect: () => ({ left: 152, top: 50 + Number(item.dataset.jack!.slice(1)) * 44, width: 24, height: 24 }) })),
  gland: { left: 6, top: 0, width: 30, height: 30 },
  // There is no room for the hook, so it is not shown.
  hook: { left: 0, top: 0, width: 0, height: 0 },
};
let isPhone = false;
const gland = parts["[data-gland]"].getBoundingClientRect;
parts["[data-gland]"].getBoundingClientRect = () => (isPhone ? phone.gland : gland());
const hook = parts["[data-hook]"].getBoundingClientRect;
parts["[data-hook]"].getBoundingClientRect = () => (isPhone ? phone.hook : hook());

const root = Object.assign(part("root"), {
  getBoundingClientRect: () => ({ left: 0, top: 0, width: isPhone ? 358 : 1360, height: isPhone ? 402 : 332 }),
  querySelector: (selector: string) => parts[selector],
  querySelectorAll: (selector: string) => (selector === "[data-jack]" ? (isPhone ? phone.jacks : jacks) : [part("cord")]),
});

let frames = 0;
let detach = () => {};
let isCalm = false;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("requestAnimationFrame", (work: FrameRequestCallback) => {
    frames++;
    return setTimeout(() => work(performance.now()), 16);
  });
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => (isPhone ? " 0.68" : " 1") }));
  vi.stubGlobal("matchMedia", () => ({ matches: isCalm }));
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  detach = exchange.attach(root as unknown as HTMLElement, { onPlug: () => {}, onPull: () => {} });
});
afterEach(() => {
  detach();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  isCalm = false;
});

const tipAt = () => {
  const [, x, y, angle] = /translate\(([\d.-]+) ([\d.-]+)\) rotate\(([\d.-]+)\)/.exec(drawn.get("plug transform")!)!.map(Number);
  return { x, y, angle };
};
/** Runs the clock until the promise is done and says how long that took. */
async function timeOf(work: Promise<void>) {
  const began = performance.now();
  let isDone = false;
  void work.then(() => (isDone = true));
  while (!isDone && performance.now() - began < 3000) await vi.advanceTimersByTimeAsync(16);
  return performance.now() - began;
}
const isPlugged = () => jacks.filter((item) => "plugged" in item.dataset).map((item) => item.dataset.jack);

describe("the exchange", () => {
  test("hangs from the panel first, then flies into the socket", async () => {
    expect(Math.abs(tipAt().angle - 90)).toBeLessThan(4);
    expect(await timeOf(exchange.place("books", "direct"))).toBeLessThan(750);
    await vi.advanceTimersByTimeAsync(50);
    expect(isPlugged()).toEqual(["books"]);
    expect(tipAt()).toMatchObject({ y: 72, angle: 0 });
    expect(drawn.get("cord d")).not.toContain("NaN");
  });

  test("brings the light back, and sleeps afterwards", async () => {
    await timeOf(exchange.place("own", "direct"));
    expect(await timeOf(exchange.finish("answered"))).toBeLessThan(500);
    await vi.advanceTimersByTimeAsync(6000);
    const before = frames;
    await vi.advanceTimersByTimeAsync(1000);
    expect(frames - before).toBe(0);
  });

  test("falls out when nobody answers, and lies over the hook for the relay", async () => {
    await timeOf(exchange.place("own", "relay"));
    await vi.advanceTimersByTimeAsync(3000);
    expect(drawn.get("cord d")).toContain("332 26");
    await timeOf(exchange.finish("blocked"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(isPlugged()).toEqual([]);
    expect(Math.abs(tipAt().angle - 90)).toBeLessThan(6);
    expect(tipAt().x).toBeLessThan(90);
  });

  test("never leaves a loop in the cord, also where there is little room", { timeout: 30_000 }, async () => {
    detach();
    isPhone = true;
    detach = exchange.attach(root as unknown as HTMLElement, { onPlug: () => {}, onPull: () => {} });
    const looped: string[] = [];
    let widest = 0;
    for (let from = 0; from < 8; from++) {
      for (let to = 0; to < 8; to++) {
        await timeOf(exchange.place(`p${from}`, "direct"));
        await vi.advanceTimersByTimeAsync(700);
        await timeOf(exchange.place(`p${to}`, "direct"));
        await vi.advanceTimersByTimeAsync(700);
        if (exchange["rope"].hasLoop()) looped.push(`${from} to ${to}`);
        widest = Math.min(widest, ...exchange["rope"].x);
      }
    }
    for (let to = 0; to < 8; to++) {
      await timeOf(exchange.place(`p${to}`, "relay"));
      await vi.advanceTimersByTimeAsync(2000);
      if (exchange["rope"].hasLoop()) looped.push(`relay to ${to}`);
    }
    isPhone = false;
    expect(looped).toEqual([]);
    // It does not swing out of the page either.
    expect(widest).toBeGreaterThan(-24);
  });

  test("goes straight on to the next line while it is still falling", async () => {
    await timeOf(exchange.place("books", "direct"));
    await timeOf(exchange.finish("stopped"));
    await timeOf(exchange.place("own", "direct"));
    expect(isPlugged()).toEqual(["own"]);
    await vi.advanceTimersByTimeAsync(4000);
    expect(drawn.get("cord d")).not.toContain("NaN");
    expect(tipAt()).toMatchObject({ y: 302, angle: 0 });
  });

  test("without motion everything is in its place at once", async () => {
    isCalm = true;
    const before = frames;
    expect(await timeOf(exchange.place("books", "direct"))).toBeLessThan(20);
    expect(tipAt()).toMatchObject({ y: 72, angle: 0 });
    expect(await timeOf(exchange.finish("unreachable"))).toBeLessThan(20);
    expect(isPlugged()).toEqual([]);
    expect(frames).toBe(before);
  });

  test("a page in the background does not wait for frames", async () => {
    vi.stubGlobal("requestAnimationFrame", () => 0);
    expect(await timeOf(exchange.place("books", "direct"))).toBeLessThan(1100);
    expect(isPlugged()).toEqual(["books"]);
  });
});
