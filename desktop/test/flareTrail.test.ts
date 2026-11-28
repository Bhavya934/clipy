import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FLARE_FADE_MS,
  FLARE_IDLE_MS,
  flareOpacity,
  isTrailBreak,
  splitTrail,
  strokeFlarePath,
  TRAIL_SPLIT_MS,
  trailSplitDistance,
  type TrailSample,
} from "../src/lib/flareTrail";

describe("flareOpacity", () => {
  it("stays fully visible while the pen is idle for less than the idle time", () => {
    expect(flareOpacity(1000, 1000)).toBe(1);
    expect(flareOpacity(1000 + FLARE_IDLE_MS, 1000)).toBe(1);
  });

  it("fades linearly over the fade time, then stays gone", () => {
    expect(flareOpacity(FLARE_IDLE_MS + FLARE_FADE_MS / 2, 0)).toBeCloseTo(0.5);
    expect(flareOpacity(FLARE_IDLE_MS + FLARE_FADE_MS, 0)).toBe(0);
    expect(flareOpacity(FLARE_IDLE_MS + FLARE_FADE_MS * 10, 0)).toBe(0);
  });

  it("never goes above 1, even if the clock reads before the last stroke", () => {
    expect(flareOpacity(0, 5000)).toBe(1);
  });
});

describe("trailSplitDistance", () => {
  it("is half of the longer viewport edge", () => {
    expect(trailSplitDistance(2560, 1440)).toBe(1280);
    expect(trailSplitDistance(1080, 1920)).toBe(960);
  });
});

describe("isTrailBreak", () => {
  const split = trailSplitDistance(2560, 1440);
  const at = (x: number, y: number, t: number, breakBefore?: boolean): TrailSample => ({ x, y, t, breakBefore });

  it("keeps a fast flick as one stroke: 200 px in one 16 ms poll is not a break", () => {
    expect(isTrailBreak(at(0, 0, 0), at(200, 0, 16), split)).toBe(false);
  });

  it("breaks when the flare was turned off and on between the samples", () => {
    expect(isTrailBreak(at(0, 0, 0), at(1, 1, 16, true), split)).toBe(true);
  });

  it("breaks on a pause longer than the split time, not on one exactly as long", () => {
    expect(isTrailBreak(at(0, 0, 0), at(1, 1, TRAIL_SPLIT_MS), split)).toBe(false);
    expect(isTrailBreak(at(0, 0, 0), at(1, 1, TRAIL_SPLIT_MS + 1), split)).toBe(true);
  });

  it("breaks on a jump longer than the split distance, whatever the timing (a display hop)", () => {
    expect(isTrailBreak(at(0, 0, 0), at(split, 0, 16), split)).toBe(false);
    expect(isTrailBreak(at(0, 0, 0), at(split + 1, 0, 16), split)).toBe(true);
    expect(isTrailBreak(at(0, 0, 0), at(1000, 1000, 16), split)).toBe(true); // diagonal: about 1414 px
  });
});

describe("splitTrail", () => {
  const split = 1000;

  it("returns no strokes for no points", () => {
    expect(splitTrail([], split)).toEqual([]);
  });

  it("keeps a continuous stroke whole", () => {
    const points = [0, 16, 32, 48].map((t) => ({ x: t * 5, y: 0, t }));
    expect(splitTrail(points, split)).toEqual([points]);
  });

  it("splits at every break and keeps every point in order", () => {
    const points: TrailSample[] = [
      { x: 0, y: 0, t: 0 },
      { x: 5, y: 0, t: 16 },
      { x: 10, y: 0, t: 500 }, // pause
      { x: 15, y: 0, t: 516 },
      { x: 20, y: 0, t: 532, breakBefore: true }, // flare off and on
      { x: 2000, y: 0, t: 548 }, // jump
    ];
    const strokes = splitTrail(points, split);
    expect(strokes).toEqual([[points[0], points[1]], [points[2], points[3]], [points[4]], [points[5]]]);
    expect(strokes.flat()).toEqual(points);
  });

  it("keeps a single-point stroke so a click leaves a dot", () => {
    const click = { x: 50, y: 50, t: 1000 };
    expect(splitTrail([{ x: 0, y: 0, t: 0 }, click], split)).toEqual([[{ x: 0, y: 0, t: 0 }], [click]]);
  });

  it("hands back the caller's own point objects, extra fields included", () => {
    const points = [
      { x: 0, y: 0, t: 0, color: "#ff4d29" },
      { x: 1, y: 1, t: 16, color: "#2979ff" },
    ];
    const [stroke] = splitTrail(points, split);
    expect(stroke[0]).toBe(points[0]);
    expect(stroke[1].color).toBe("#2979ff");
  });
});

/** Node has no canvas: a Path2D and a 2D context that record what was drawn. */
class FakePath2D {
  readonly calls: unknown[][] = [];
  moveTo(...args: number[]) {
    this.calls.push(["moveTo", ...args]);
  }
  quadraticCurveTo(...args: number[]) {
    this.calls.push(["quadraticCurveTo", ...args]);
  }
  lineTo(...args: number[]) {
    this.calls.push(["lineTo", ...args]);
  }
}

function fakeContext() {
  const calls: unknown[][] = [];
  const ctx = {
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 0,
    beginPath: () => calls.push(["beginPath"]),
    arc: (...args: number[]) => calls.push(["arc", ...args]),
    fill: () => calls.push(["fill"]),
    stroke: (path: FakePath2D) => calls.push(["stroke", path]),
  };
  return { ctx, calls, canvas: ctx as unknown as CanvasRenderingContext2D };
}

describe("strokeFlarePath", () => {
  beforeEach(() => {
    vi.stubGlobal("Path2D", FakePath2D);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws nothing for no points", () => {
    const { ctx, calls, canvas } = fakeContext();
    strokeFlarePath(canvas, []);
    expect(calls).toEqual([]);
    expect(ctx).toMatchObject({ strokeStyle: "", fillStyle: "", lineWidth: 0 });
  });

  it("draws a single point as a filled dot as wide as the pen, in the default colour", () => {
    const { ctx, calls, canvas } = fakeContext();
    strokeFlarePath(canvas, [{ x: 40, y: 30 }]);
    expect(calls).toEqual([["beginPath"], ["arc", 40, 30, 3, 0, Math.PI * 2], ["fill"]]);
    expect(ctx).toMatchObject({ strokeStyle: "#ff4d29", fillStyle: "#ff4d29", lineWidth: 6 });
  });

  it("uses the point's own colour and pen width for a dot", () => {
    const { ctx, calls, canvas } = fakeContext();
    strokeFlarePath(canvas, [{ x: 1, y: 2, color: "#2979ff", width: 10 }]);
    expect(calls[1]).toEqual(["arc", 1, 2, 5, 0, Math.PI * 2]);
    expect(ctx).toMatchObject({ strokeStyle: "#2979ff", fillStyle: "#2979ff", lineWidth: 10 });
  });

  it("draws two points as one straight stroke", () => {
    const { calls, canvas } = fakeContext();
    strokeFlarePath(canvas, [{ x: 0, y: 0 }, { x: 100, y: 50 }]);
    expect(calls).toHaveLength(1);
    const [name, path] = calls[0] as [string, FakePath2D];
    expect(name).toBe("stroke");
    expect(path.calls).toEqual([["moveTo", 0, 0], ["lineTo", 100, 50]]);
  });

  it("smooths longer strokes through the midpoints and ends on the last point", () => {
    const { calls, canvas } = fakeContext();
    strokeFlarePath(canvas, [{ x: 0, y: 0 }, { x: 10, y: 20 }, { x: 30, y: 40 }, { x: 50, y: 40 }]);
    const path = (calls[0] as [string, FakePath2D])[1];
    expect(path.calls).toEqual([
      ["moveTo", 0, 0],
      ["quadraticCurveTo", 10, 20, 20, 30],
      ["quadraticCurveTo", 30, 40, 40, 40],
      ["lineTo", 50, 40],
    ]);
  });

  it("takes the colour and pen width of the whole stroke from its first point", () => {
    const { ctx, canvas } = fakeContext();
    strokeFlarePath(canvas, [
      { x: 0, y: 0, color: "#00c853", width: 4 },
      { x: 5, y: 5, color: "#ff4d29", width: 12 },
    ]);
    expect(ctx).toMatchObject({ strokeStyle: "#00c853", lineWidth: 4 });
  });
});
