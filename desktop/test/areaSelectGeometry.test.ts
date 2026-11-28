import { describe, expect, it } from "vitest";
import {
  clampPoint,
  displayContaining,
  handleCursor,
  isUsableSelection,
  MIN_SELECTION_PX,
  moveRect,
  RESIZE_HANDLES,
  rectFromPoints,
  resizeRect,
  roundRect,
  type Rect,
} from "../src/lib/areaSelectGeometry";

const bounds = { width: 1920, height: 1080 };
const box: Rect = { x: 100, y: 100, width: 200, height: 150 };

describe("clampPoint", () => {
  it("keeps a point inside the display as it is", () => {
    expect(clampPoint({ x: 500, y: 300 }, bounds)).toEqual({ x: 500, y: 300 });
  });

  it("pulls a point outside the display back to the nearest edge", () => {
    expect(clampPoint({ x: -40, y: -1 }, bounds)).toEqual({ x: 0, y: 0 });
    expect(clampPoint({ x: 5000, y: 2000 }, bounds)).toEqual({ x: 1920, y: 1080 });
  });
});

describe("rectFromPoints", () => {
  it("gives the same box whichever way the drag went", () => {
    const expected = { x: 10, y: 20, width: 90, height: 60 };
    expect(rectFromPoints({ x: 10, y: 20 }, { x: 100, y: 80 })).toEqual(expected);
    expect(rectFromPoints({ x: 100, y: 80 }, { x: 10, y: 20 })).toEqual(expected);
    expect(rectFromPoints({ x: 100, y: 20 }, { x: 10, y: 80 })).toEqual(expected);
    expect(rectFromPoints({ x: 10, y: 80 }, { x: 100, y: 20 })).toEqual(expected);
  });

  it("is empty for a click without a drag", () => {
    expect(rectFromPoints({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: 5, y: 5, width: 0, height: 0 });
  });
});

describe("isUsableSelection", () => {
  it("accepts a box exactly the minimum size and rejects one pixel less on either side", () => {
    expect(isUsableSelection({ x: 0, y: 0, width: MIN_SELECTION_PX, height: MIN_SELECTION_PX })).toBe(true);
    expect(isUsableSelection({ x: 0, y: 0, width: MIN_SELECTION_PX - 1, height: 100 })).toBe(false);
    expect(isUsableSelection({ x: 0, y: 0, width: 100, height: MIN_SELECTION_PX - 1 })).toBe(false);
  });

  it("uses a custom minimum when given one", () => {
    expect(isUsableSelection({ x: 0, y: 0, width: 20, height: 20 }, 32)).toBe(false);
    expect(isUsableSelection({ x: 0, y: 0, width: 32, height: 32 }, 32)).toBe(true);
  });
});

describe("moveRect", () => {
  it("slides the box by the delta and keeps its size", () => {
    expect(moveRect(box, { x: 50, y: -30 }, bounds)).toEqual({ x: 150, y: 70, width: 200, height: 150 });
  });

  it("stops at the top-left corner", () => {
    expect(moveRect(box, { x: -500, y: -500 }, bounds)).toEqual({ x: 0, y: 0, width: 200, height: 150 });
  });

  it("stops with the right and bottom edges on the display edge", () => {
    expect(moveRect(box, { x: 5000, y: 5000 }, bounds)).toEqual({ x: 1720, y: 930, width: 200, height: 150 });
  });

  it("pins a box larger than the display to the top-left corner", () => {
    const huge = { x: 0, y: 0, width: 3000, height: 2000 };
    expect(moveRect(huge, { x: 100, y: 100 }, bounds)).toEqual(huge);
  });
});

describe("resizeRect", () => {
  it("moves only the dragged edge, the opposite edge stays put", () => {
    expect(resizeRect(box, "e", { x: 40, y: 99 }, bounds)).toEqual({ x: 100, y: 100, width: 240, height: 150 });
    expect(resizeRect(box, "w", { x: -40, y: 99 }, bounds)).toEqual({ x: 60, y: 100, width: 240, height: 150 });
    expect(resizeRect(box, "n", { x: 99, y: -20 }, bounds)).toEqual({ x: 100, y: 80, width: 200, height: 170 });
    expect(resizeRect(box, "s", { x: 99, y: 20 }, bounds)).toEqual({ x: 100, y: 100, width: 200, height: 170 });
  });

  it("moves both edges for a corner grip", () => {
    expect(resizeRect(box, "se", { x: 10, y: 20 }, bounds)).toEqual({ x: 100, y: 100, width: 210, height: 170 });
    expect(resizeRect(box, "nw", { x: -10, y: -20 }, bounds)).toEqual({ x: 90, y: 80, width: 210, height: 170 });
    expect(resizeRect(box, "ne", { x: 10, y: -20 }, bounds)).toEqual({ x: 100, y: 80, width: 210, height: 170 });
    expect(resizeRect(box, "sw", { x: -10, y: 20 }, bounds)).toEqual({ x: 90, y: 100, width: 210, height: 170 });
  });

  it("never lets an edge leave the display", () => {
    expect(resizeRect(box, "nw", { x: -5000, y: -5000 }, bounds)).toEqual({ x: 0, y: 0, width: 300, height: 250 });
    expect(resizeRect(box, "se", { x: 5000, y: 5000 }, bounds)).toEqual({ x: 100, y: 100, width: 1820, height: 980 });
  });

  it.each(RESIZE_HANDLES)("never inverts or collapses below the minimum when %s is dragged across the box", (handle) => {
    const across = { x: handle.includes("w") ? 5000 : -5000, y: handle.includes("n") ? 5000 : -5000 };
    const rect = resizeRect(box, handle, across, bounds);
    expect(rect.width).toBeGreaterThanOrEqual(MIN_SELECTION_PX);
    expect(rect.height).toBeGreaterThanOrEqual(MIN_SELECTION_PX);
    // The edges the grip does not touch are where they started.
    if (!handle.includes("w")) expect(rect.x).toBe(box.x);
    if (!handle.includes("n")) expect(rect.y).toBe(box.y);
    if (!handle.includes("e") && !handle.includes("w")) expect(rect.width).toBe(box.width);
    if (!handle.includes("n") && !handle.includes("s")) expect(rect.height).toBe(box.height);
  });

  it("stops exactly at the minimum, with the opposite edge unchanged", () => {
    expect(resizeRect(box, "w", { x: 5000, y: 0 }, bounds)).toEqual({ x: 292, y: 100, width: 8, height: 150 });
    expect(resizeRect(box, "s", { x: 0, y: -5000 }, bounds)).toEqual({ x: 100, y: 100, width: 200, height: 8 });
  });

  it("uses a custom minimum when given one", () => {
    expect(resizeRect(box, "e", { x: -5000, y: 0 }, bounds, 50).width).toBe(50);
  });
});

describe("roundRect", () => {
  it("rounds every field to a whole pixel", () => {
    expect(roundRect({ x: 10.4, y: 10.5, width: 99.6, height: 0.2 })).toEqual({ x: 10, y: 11, width: 100, height: 0 });
  });
});

describe("handleCursor", () => {
  it("gives every grip the cursor for its direction", () => {
    expect(Object.fromEntries(RESIZE_HANDLES.map((h) => [h, handleCursor(h)]))).toEqual({
      n: "ns-resize",
      s: "ns-resize",
      e: "ew-resize",
      w: "ew-resize",
      ne: "nesw-resize",
      sw: "nesw-resize",
      nw: "nwse-resize",
      se: "nwse-resize",
    });
  });
});

describe("displayContaining", () => {
  const left = { id: 2, x: -1280, y: 0, width: 1280, height: 1024 };
  const main = { id: 1, x: 0, y: 0, width: 1920, height: 1080 };
  const right = { id: 3, x: 1920, y: 0, width: 2560, height: 1440 };
  const displays = [main, right, left];

  it("is null without a point", () => {
    expect(displayContaining(displays, null)).toBeNull();
  });

  it("finds the display under the point, including one left of the main display", () => {
    expect(displayContaining(displays, { x: 100, y: 100 })).toBe(main);
    expect(displayContaining(displays, { x: 3000, y: 1200 })).toBe(right);
    expect(displayContaining(displays, { x: -10, y: 500 })).toBe(left);
  });

  it("counts the left and top edges in and the right and bottom edges out", () => {
    expect(displayContaining(displays, { x: 0, y: 0 })).toBe(main);
    expect(displayContaining(displays, { x: 1920, y: 10 })).toBe(right);
    expect(displayContaining([main], { x: 1920, y: 10 })).toBeNull();
    expect(displayContaining([main], { x: 10, y: 1080 })).toBeNull();
  });

  it("is null for a point on no display, such as below a shorter one", () => {
    expect(displayContaining(displays, { x: -10, y: 1050 })).toBeNull();
  });

  it("picks the first display listed when displays overlap (mirrored)", () => {
    const mirror = { ...main, id: 9 };
    expect(displayContaining([main, mirror], { x: 10, y: 10 })).toBe(main);
    expect(displayContaining([mirror, main], { x: 10, y: 10 })).toBe(mirror);
  });
});
