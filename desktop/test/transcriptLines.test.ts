import { describe, expect, it } from "vitest";
import { groupTranscriptLines, type TranscriptLineSegment } from "../src/lib/transcriptLines";

/** One token per word, back to back, `stepMs` apart: the shape Apple's recognizer returns. */
function tokens(words: string[], startMs = 0, stepMs = 200): TranscriptLineSegment[] {
  return words.map((text, i) => ({ startMs: startMs + i * stepMs, endMs: startMs + (i + 1) * stepMs, text }));
}

describe("groupTranscriptLines", () => {
  it("returns nothing for no segments", () => {
    expect(groupTranscriptLines([])).toEqual([]);
  });

  it("folds single-word tokens into one line with spaces and the full time span", () => {
    expect(groupTranscriptLines(tokens(["open", "the", "settings"]))).toEqual([
      { startMs: 0, endMs: 600, text: "open the settings" },
    ]);
  });

  it("skips empty and whitespace-only tokens and trims the rest", () => {
    const segments = tokens(["  hello ", " ", "", "world"]);
    expect(groupTranscriptLines(segments)).toEqual([{ startMs: 0, endMs: 800, text: "hello world" }]);
  });

  it("puts punctuation tokens straight after the word before them", () => {
    const lines = groupTranscriptLines(tokens(["wait", ",", "it's", "100", "%", "(", "really", ")", "done"]));
    expect(lines.map((l) => l.text)).toEqual(["wait, it's 100% ( really) done"]);
  });

  it("breaks the line after a sentence ends", () => {
    const lines = groupTranscriptLines(tokens(["it", "works.", "next", "one?", "yes!", "and…", "more"]));
    expect(lines.map((l) => l.text)).toEqual(["it works.", "next one?", "yes!", "and…", "more"]);
  });

  it("treats a sentence end followed by a closing quote or bracket as a sentence end", () => {
    const lines = groupTranscriptLines(tokens(['he', 'said', '"stop."', 'then', '(left.)', 'after']));
    expect(lines.map((l) => l.text)).toEqual(['he said "stop."', "then (left.)", "after"]);
  });

  it("breaks the line at a pause of 700 ms or more, not at a shorter one", () => {
    const segments: TranscriptLineSegment[] = [
      { startMs: 0, endMs: 300, text: "one" },
      { startMs: 999, endMs: 1300, text: "two" }, // 699 ms pause: same line
      { startMs: 2000, endMs: 2300, text: "three" }, // 700 ms pause: new line
    ];
    expect(groupTranscriptLines(segments)).toEqual([
      { startMs: 0, endMs: 1300, text: "one two" },
      { startMs: 2000, endMs: 2300, text: "three" },
    ]);
  });

  it("caps an unbroken monologue at 14 seconds per line", () => {
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const lines = groupTranscriptLines(tokens(words, 0, 1000));
    for (const line of lines) expect(line.endMs - line.startMs).toBeLessThan(14_000);
    expect(lines[0]).toEqual({ startMs: 0, endMs: 13_000, text: words.slice(0, 13).join(" ") });
    expect(lines.map((l) => l.text).join(" ")).toBe(words.join(" "));
  });

  it("caps a line at about two wrapped rows of text", () => {
    const words = Array.from({ length: 40 }, () => "word");
    const lines = groupTranscriptLines(tokens(words, 0, 10));
    for (const line of lines) expect(line.text.length).toBeLessThanOrEqual(90);
    expect(lines[0].text.length).toBe(89); // 18 words; a 19th would make it 94
    expect(lines.map((l) => l.text).join(" ")).toBe(words.join(" "));
  });

  it("joins Chinese and Japanese tokens without spaces, also where they meet Latin words", () => {
    expect(groupTranscriptLines(tokens(["你", "好", "世", "界"]))[0].text).toBe("你好世界");
    expect(groupTranscriptLines(tokens(["これ", "は", "iPhone", "です"]))[0].text).toBe("これはiPhoneです");
    expect(groupTranscriptLines(tokens(["สวัสดี", "ครับ"]))[0].text).toBe("สวัสดีครับ");
  });

  it("keeps spaces between Korean words", () => {
    expect(groupTranscriptLines(tokens(["안녕하세요", "세계"]))[0].text).toBe("안녕하세요 세계");
  });

  it("breaks on the full-width sentence ends", () => {
    const lines = groupTranscriptLines(tokens(["好", "了。", "走", "吧！", "对"]));
    expect(lines.map((l) => l.text)).toEqual(["好了。", "走吧！", "对"]);
  });

  it("counts a full-width character as two, so a CJK line holds 45 of them", () => {
    const chars = Array.from({ length: 60 }, () => "字");
    const lines = groupTranscriptLines(tokens(chars, 0, 10));
    expect(lines.map((l) => l.text.length)).toEqual([45, 15]);
  });

  it("never ends a line before it starts, and keeps the latest end time", () => {
    const segments: TranscriptLineSegment[] = [
      { startMs: 500, endMs: 400, text: "odd" },
      { startMs: 600, endMs: 2000, text: "long" },
      { startMs: 700, endMs: 900, text: "short" },
    ];
    expect(groupTranscriptLines(segments)).toEqual([{ startMs: 500, endMs: 2000, text: "odd long short" }]);
  });

  it("does not change the segments it was given", () => {
    const segments = tokens(["a", "b."]);
    const copy = structuredClone(segments);
    groupTranscriptLines(segments);
    expect(segments).toEqual(copy);
  });
});
