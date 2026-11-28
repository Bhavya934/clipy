import { describe, expect, it } from "vitest";
import type { CaptureSourcesDto, DisplayInfoDto } from "../src/lib/bridge";
import {
  displayLayoutKey,
  fallbackSourceForTab,
  savedDisplayLayoutMatches,
  sourceMatchesTab,
} from "../src/lib/captureSelection";

const main: DisplayInfoDto = { id: 1, name: "Built-in", x: 0, y: 0, width: 1920, height: 1080 };
const side: DisplayInfoDto = { id: 4, name: "Monitor", x: 1920, y: -200, width: 2560, height: 1440 };

const sources: CaptureSourcesDto = {
  displays: [main, side],
  windows: [
    { id: 77, app_name: "Code", title: "index.ts", x: 0, y: 0, width: 800, height: 600 },
    { id: 78, app_name: "Chrome", title: "Docs", x: 10, y: 10, width: 800, height: 600 },
  ],
};

describe("sourceMatchesTab", () => {
  it("is false when nothing is selected", () => {
    expect(sourceMatchesTab(null, "display")).toBe(false);
  });

  it("is true only for a source of the tab's type", () => {
    expect(sourceMatchesTab({ type: "display", id: 1 }, "display")).toBe(true);
    expect(sourceMatchesTab({ type: "window", id: 77 }, "display")).toBe(false);
    const area = { type: "area" as const, display_id: 1, x: 0, y: 0, width: 100, height: 100 };
    expect(sourceMatchesTab(area, "area")).toBe(true);
    expect(sourceMatchesTab(area, "window")).toBe(false);
  });
});

describe("fallbackSourceForTab", () => {
  it("picks the first display for the display tab", () => {
    expect(fallbackSourceForTab("display", sources)).toEqual({ type: "display", id: 1 });
  });

  it("picks the first window for the window tab", () => {
    expect(fallbackSourceForTab("window", sources)).toEqual({ type: "window", id: 77 });
  });

  it("never picks anything for the area tab, even with displays connected", () => {
    expect(fallbackSourceForTab("area", sources)).toBeNull();
  });

  it("does not fall back to a display when there are no windows", () => {
    expect(fallbackSourceForTab("window", { ...sources, windows: [] })).toBeNull();
  });

  it("is null when no display is listed", () => {
    expect(fallbackSourceForTab("display", { displays: [], windows: sources.windows })).toBeNull();
  });
});

describe("displayLayoutKey", () => {
  it("names each display by id, position and size", () => {
    expect(displayLayoutKey([main, side])).toBe("1@0,0,1920x1080|4@1920,-200,2560x1440");
  });

  it("is the same whatever order the displays are listed in", () => {
    expect(displayLayoutKey([side, main])).toBe(displayLayoutKey([main, side]));
  });

  it("does not reorder the list it was given", () => {
    const list = [side, main];
    displayLayoutKey(list);
    expect(list).toEqual([side, main]);
  });

  it("rounds fractional positions and sizes (scaled displays)", () => {
    const scaled = { ...side, x: 1919.6, y: -199.5, width: 2559.7, height: 1440.4 };
    expect(displayLayoutKey([scaled])).toBe("4@1920,-199,2560x1440");
  });

  it("changes when a display moves, is resized or is unplugged", () => {
    const key = displayLayoutKey([main, side]);
    expect(displayLayoutKey([main, { ...side, x: -2560 }])).not.toBe(key);
    expect(displayLayoutKey([main, { ...side, width: 3840, height: 2160 }])).not.toBe(key);
    expect(displayLayoutKey([main])).not.toBe(key);
  });

  it("is empty with no displays", () => {
    expect(displayLayoutKey([])).toBe("");
  });
});

describe("savedDisplayLayoutMatches", () => {
  it("matches when settings were saved before the layout was recorded", () => {
    expect(savedDisplayLayoutMatches(null, [main])).toBe(true);
    expect(savedDisplayLayoutMatches(undefined, [main])).toBe(true);
    expect(savedDisplayLayoutMatches("", [main])).toBe(true);
  });

  it("matches the same setup, in any order", () => {
    expect(savedDisplayLayoutMatches(displayLayoutKey([main, side]), [side, main])).toBe(true);
  });

  it("does not match a different setup", () => {
    expect(savedDisplayLayoutMatches(displayLayoutKey([main, side]), [main])).toBe(false);
  });
});
