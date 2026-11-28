import { describe, expect, it } from "vitest";
import {
  FLARE_FADE_MS,
  FLARE_IDLE_MS,
  flareOpacity,
  isTrailBreak,
  splitTrail,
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
