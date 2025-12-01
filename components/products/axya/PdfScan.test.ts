import { describe, expect, it } from "vitest";
import { scanOf, scanPage, scanProgressOf } from "./PdfScan";

describe("a scan being read", () => {
  it("is known from a paper's row, and a paper with a text layer is not one", () => {
    expect(scanOf({ text_source: "optical", optical_done: 12, optical_total: 40 })).toEqual({ done: 12, total: 40 });
    expect(scanOf({ text_source: "layer", optical_done: 0, optical_total: 0 })).toBeNull();
    expect(scanOf({})).toBeNull();
  });

  it("starts with nothing read and the pages to read", () => {
    expect(scanProgressOf({ change: "progress", text_source: "optical", total_pages: 120, optical_total: 50 }, null)).toEqual({ scan: { done: 0, total: 50 }, totalPages: 120 });
  });

  it("counts pages as they are read and never goes backwards when events arrive out of order", () => {
    const first = scanProgressOf({ optical_done: 8, optical_total: 50 }, { done: 4, total: 50 });
    expect(first.scan).toEqual({ done: 8, total: 50 });
    expect(scanProgressOf({ optical_done: 4, optical_total: 50 }, first.scan).scan).toEqual({ done: 8, total: 50 });
  });

  it("starts over when the pages to read change (a plan that now reads more)", () => {
    expect(scanProgressOf({ optical_done: 50, optical_total: 120 }, { done: 50, total: 50 }).scan).toEqual({ done: 50, total: 120 });
    expect(scanProgressOf({ optical_total: 120 }, { done: 50, total: 50 }).scan).toEqual({ done: 0, total: 120 });
  });

  it("names the page being read, never one past the end", () => {
    expect(scanPage({ done: 0, total: 40 })).toBe(1);
    expect(scanPage({ done: 11, total: 40 })).toBe(12);
    expect(scanPage({ done: 40, total: 40 })).toBe(40);
  });
});
