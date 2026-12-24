import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { FlapRow, leavesTo } from "@/lib/motion/flaps";

/** Just enough of an element for a tile. */
const face = () => ({ textContent: " ", style: { transform: "" }, firstElementChild: null as unknown });
const half = () => Object.assign(face(), { firstElementChild: face() });
const big = () => ({ children: [half(), half(), half(), half()] });
const small = () => ({ children: [face()] });
type Fake = ReturnType<typeof big> | ReturnType<typeof small>;

const read = (tiles: Fake[]) => tiles.map(({ children }) => children.slice(0, 2).map((part) => (part.firstElementChild as { textContent: string } | null)?.textContent ?? part.textContent).join("")).join(" ");
const angles = (tiles: Fake[]) => tiles.flatMap(({ children }) => children.map((part) => part.style.transform)).filter(Boolean);
const rowOf = (tiles: Fake[], leaves = (i: number) => 3 + i * 2) => new FlapRow(tiles as unknown as HTMLElement[], "", leaves);

let frames = 0;
let frameMs = 16;
let isCalm = false;
beforeEach(() => {
  frames = 0;
  frameMs = 16;
  isCalm = false;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("requestAnimationFrame", (work: FrameRequestCallback) => {
    frames++;
    return setTimeout(() => work(performance.now()), frameMs);
  });
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  vi.stubGlobal("matchMedia", () => ({ matches: isCalm }));
  vi.stubGlobal("document", { hidden: false });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the flaps", () => {
  test("always stop at the right letter", () => {
    expect(leavesTo("2", 4)).toEqual(["Z", "0", "1", "2"]);
    expect(leavesTo(" ", 3).at(-1)).toBe(" ");
    expect(leavesTo("A", 3)).toEqual([".", " ", "A"]);
  });

  test("fall leaf by leaf and then rest", async () => {
    const tiles = [big(), big(), big()];
    rowOf(tiles).show("200");
    await vi.advanceTimersByTimeAsync(120);
    expect(angles(tiles).length).toBe(3);
    expect(read(tiles)).not.toBe("22 00 00");
    await vi.advanceTimersByTimeAsync(600);
    expect(read(tiles)).toBe("22 00 00");
    expect(angles(tiles)).toEqual([]);
    const before = frames;
    await vi.advanceTimersByTimeAsync(500);
    expect(frames).toBe(before);
  });

  test.each([16, 90, 400])("show the newest text, also when it changes on the way and a frame takes %i ms", async (ms) => {
    frameMs = ms;
    const tiles = [small(), big(), small()];
    const row = rowOf(tiles);
    for (const text of ["200", "...", "404", "A7"]) {
      row.show(text);
      await vi.advanceTimersByTimeAsync(110);
    }
    await vi.advanceTimersByTimeAsync(2500);
    expect(read(tiles)).toBe(["A", "77", " "].join(" "));
    expect(angles(tiles)).toEqual([]);
  });

  test("change at once for people who want less motion, also in the middle of a fall", async () => {
    const tiles = [big(), small()];
    const row = rowOf(tiles);
    row.show("42");
    await vi.advanceTimersByTimeAsync(100);
    isCalm = true;
    row.show("7X");
    expect(read(tiles)).toBe("77 X");
    expect(angles(tiles)).toEqual([]);
    const before = frames;
    await vi.advanceTimersByTimeAsync(300);
    expect(frames).toBe(before);
  });
});
