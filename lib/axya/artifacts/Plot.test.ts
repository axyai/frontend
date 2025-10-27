import { describe, expect, it } from "vitest";
import { axisTicks, formatQuantity, parsePlot, peakOf, plotRanges, sampleCurve, type PlotFunction } from "./Plot";

/* CODATA 2018 exact values of h, c, and k, and Wien's displacement constant b. */
const planck = {
  title: "Planck's law",
  x: { label: "Wavelength", unit: "nm", min: 100, max: 3000 },
  y: { label: "Spectral radiance", unit: "kW sr⁻¹ m⁻² nm⁻¹" },
  constants: { h: 6.62607015e-34, c: 299792458, k: 1.380649e-23, b: 2.897771955e-3 },
  curves: [3000, 4000, 5772].map((T) => ({ label: `${T} K`, y: `1e-12 * 2*h*c^2/(x*1e-9)^5/(exp(h*c/(x*1e-9*k*${T}))-1)`, peak: true })),
  marks: [{ x: "b/5772*1e9", label: "Wien peak, 5772 K" }],
};

describe("Plot", () => {
  it("puts each Planck curve's maximum where Wien's law does", () => {
    const plot = parsePlot(JSON.stringify(planck));
    if (!plot.ok) throw new Error(plot.message);
    const ranges = plotRanges(plot.value);
    for (const [index, T] of [3000, 4000, 5772].entries()) {
      const peak = peakOf(plot.value.curves[index] as PlotFunction, ranges.x, "linear")!;
      expect(peak.x / ((2.897771955e-3 / T) * 1e9)).toBeCloseTo(1, 6);
    }
    expect(plot.value.marks[0].x).toBeCloseTo(502.04, 1);
  });

  it("gives the Sun's peak radiance in kilowatts per steradian per square metre per nanometre", () => {
    const plot = parsePlot(JSON.stringify(planck));
    if (!plot.ok) throw new Error(plot.message);
    const sun = plot.value.curves[2] as PlotFunction;
    expect(sun.f(502.04)).toBeGreaterThan(26);
    expect(sun.f(502.04)).toBeLessThan(27);
  });

  it("computes the Kepler period from the third law", () => {
    const plot = parsePlot(
      JSON.stringify({
        aspect: "equal",
        constants: { a: 1.523679, e: 0.0934 },
        parametric: [{ label: "Mars", x: "a*(cos(t) - e)", y: "a*sqrt(1 - e^2)*sin(t)", t: [0, "2*pi"] }],
        readouts: [
          { label: "Period", value: "sqrt(a^3)", unit: "yr" },
          { label: "Perihelion", value: "a*(1-e)", unit: "AU" },
        ],
      }),
    );
    if (!plot.ok) throw new Error(plot.message);
    expect(plot.value.readouts[0].value).toBeCloseTo(1.8808, 3);
    expect(plot.value.readouts[1].value).toBeCloseTo(1.3814, 3);
    const points = sampleCurve(plot.value.curves[0], [0, 1], "linear", 100).filter(Boolean);
    const sunToPerihelion = Math.min(...points.map((p) => Math.hypot(p!.x, p!.y)));
    expect(sunToPerihelion).toBeCloseTo(1.3814, 3);
  });

  it("ranges a reversed logarithmic axis over the data", () => {
    const plot = parsePlot(JSON.stringify({ x: { scale: "log", reverse: true }, y: { scale: "log" }, series: [{ label: "Stars", points: [[5772, 1, "Sun"], [3042, 0.00155, "Proxima Centauri"], [12100, 120000, "Rigel"]] }] }));
    if (!plot.ok) throw new Error(plot.message);
    const { x, y } = plotRanges(plot.value);
    expect(x[0]).toBeLessThan(3042);
    expect(x[1]).toBeGreaterThan(12100);
    expect(y[0]).toBeLessThan(0.00155);
    expect(y[1]).toBeGreaterThan(120000);
    expect(plot.value.x.reverse).toBe(true);
  });

  it("refuses what it cannot draw, with one sentence", () => {
    expect(parsePlot("{}")).toMatchObject({ ok: false, message: expect.stringContaining("nothing to draw") });
    expect(parsePlot('{"curves": [{"y": "x +"}]}')).toMatchObject({ ok: false });
    expect(parsePlot('{"curves": [{"y": "z"}]}')).toMatchObject({ ok: false, message: expect.stringContaining('"z" is not defined') });
    expect(parsePlot('{"x": {"scale": "log", "min": -1, "max": 10}, "curves": [{"y": "x"}]}')).toMatchObject({ ok: false });
    expect(parsePlot("not json")).toMatchObject({ ok: false });
  });

  it("chooses ticks inside the range", () => {
    expect(axisTicks(0, 10, "linear")).toEqual([0, 2, 4, 6, 8, 10]);
    expect(axisTicks(1, 1e6, "log")).toEqual([1, 10, 100, 1000, 10000, 100000, 1000000]);
    expect(axisTicks(1, 10, "log")).toEqual([1, 2, 5, 10]);
  });

  it("writes quantities as scientists do", () => {
    expect(formatQuantity(5772)).toBe("5,772");
    expect(formatQuantity(0.00155)).toBe("0.00155");
    expect(formatQuantity(1e-4)).toBe("10⁻⁴");
    expect(formatQuantity(2.6e13)).toBe("2.6×10¹³");
  });
});
