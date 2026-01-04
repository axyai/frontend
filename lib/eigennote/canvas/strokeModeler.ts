/* Port of Eigennote's lib/canvas/strokeModeler.ts, modeled on Google's Ink Stroke Modeler: wobble smoothing (a speed-dependent moving average that removes digitizer jitter at low speed), position modeling (a critically damped spring chasing the input), and resampling (the spring is integrated at a fixed step, so the line does not depend on how often the browser delivered events). Prediction runs the same spring forward with no new input. Free of any DOM import. */

export type RawSample = {
  x: number;
  y: number;
  /* 0..1. Digitisers that do not report pressure send 0.5. */
  pressure: number;
  /* Milliseconds, from the event timestamp. */
  t: number;
};

export type ModeledPoint = { x: number; y: number; pressure: number; t: number };

export type StrokeModelerOptions = {
  /* Output interval in milliseconds. 4ms is 250Hz. */
  samplingIntervalMs: number;
  /* Spring stiffness. Higher tracks the input more tightly and smooths less. */
  springConstant: number;
  /* Speed (px/ms) above which wobble smoothing is fully disabled. */
  wobbleSpeedCeiling: number;
  /* Speed (px/ms) below which wobble smoothing is fully applied. */
  wobbleSpeedFloor: number;
  /* Window over which raw positions are averaged for wobble smoothing. */
  wobbleWindowMs: number;
  /* Upper bound on catch-up work for one input event, in output samples; a long stall must not become thousands of integration steps. */
  maxSamplesPerUpdate: number;
};

export const DEFAULT_MODELER_OPTIONS: StrokeModelerOptions = {
  samplingIntervalMs: 4,
  springConstant: 0.006,
  wobbleSpeedCeiling: 1.2,
  wobbleSpeedFloor: 0.05,
  wobbleWindowMs: 24,
  maxSamplesPerUpdate: 120,
};

type SpringState = { x: number; y: number; vx: number; vy: number };

export class StrokeModeler {
  private readonly options: StrokeModelerOptions;
  private state: SpringState | null = null;
  private lastSampleTime = 0;
  private pressure = 0.5;
  /* Recent raw samples, for the speed estimate and the wobble average. */
  private recent: RawSample[] = [];

  constructor(options: Partial<StrokeModelerOptions> = {}) {
    this.options = { ...DEFAULT_MODELER_OPTIONS, ...options };
  }

  reset(): void {
    this.state = null;
    this.recent = [];
    this.lastSampleTime = 0;
    this.pressure = 0.5;
  }

  get active(): boolean {
    return this.state !== null;
  }

  /* Begin a stroke. The first point is emitted exactly as given. */
  start(sample: RawSample): ModeledPoint {
    this.state = { x: sample.x, y: sample.y, vx: 0, vy: 0 };
    this.recent = [sample];
    this.lastSampleTime = sample.t;
    this.pressure = sample.pressure;
    return { x: sample.x, y: sample.y, pressure: sample.pressure, t: sample.t };
  }

  /* Feed one raw sample and get back the modeled points up to its timestamp; usually several, because the spring is integrated at a fixed step. */
  update(sample: RawSample): ModeledPoint[] {
    const state = this.state;
    if (!state) return [this.start(sample)];

    this.recent.push(sample);
    this.trimRecent(sample.t);
    const target = this.applyWobbleSmoothing(sample);

    const out: ModeledPoint[] = [];
    const { samplingIntervalMs, maxSamplesPerUpdate } = this.options;
    const elapsed = sample.t - this.lastSampleTime;
    if (elapsed <= 0) return out;

    const steps = Math.floor(elapsed / samplingIntervalMs);
    if (steps > maxSamplesPerUpdate) {
      /* Skip the backlog rather than integrating through it, snapping to the raw position (the smoothed target averages stale samples) and dropping the stale history. */
      state.x = sample.x;
      state.y = sample.y;
      state.vx = 0;
      state.vy = 0;
      this.lastSampleTime = sample.t;
      this.pressure = sample.pressure;
      this.recent = [sample];
      return [{ x: sample.x, y: sample.y, pressure: sample.pressure, t: sample.t }];
    }

    for (let i = 0; i < steps; i++) {
      const time = this.lastSampleTime + samplingIntervalMs * (i + 1);
      this.integrate(state, target.x, target.y, samplingIntervalMs);
      /* Pressure is interpolated rather than modeled; a spring on it would make line weight lag the stylus. */
      const progress = (i + 1) / steps;
      const pressure = this.pressure + (sample.pressure - this.pressure) * progress;
      out.push({ x: state.x, y: state.y, pressure, t: time });
    }

    this.lastSampleTime += samplingIntervalMs * steps;
    this.pressure = sample.pressure;
    return out;
  }

  /* Continue the stroke forward without new input. The points are speculative: draw them, discard them on the next input, never store them. */
  predict(durationMs: number): ModeledPoint[] {
    const state = this.state;
    if (!state || durationMs <= 0) return [];

    const { samplingIntervalMs, springConstant, maxSamplesPerUpdate } = this.options;
    const steps = Math.min(Math.floor(durationMs / samplingIntervalMs), maxSamplesPerUpdate);
    if (steps <= 0) return [];

    /* Predict against a target extrapolated from the current velocity; the last known position would pull the ink backwards. */
    const speculative: SpringState = { ...state };
    const targetX = state.x + state.vx * durationMs;
    const targetY = state.y + state.vy * durationMs;
    const damping = 2 * Math.sqrt(springConstant);
    const out: ModeledPoint[] = [];
    for (let i = 0; i < steps; i++) {
      const dt = samplingIntervalMs;
      const ax = (targetX - speculative.x) * springConstant - speculative.vx * damping;
      const ay = (targetY - speculative.y) * springConstant - speculative.vy * damping;
      speculative.vx += ax * dt;
      speculative.vy += ay * dt;
      speculative.x += speculative.vx * dt;
      speculative.y += speculative.vy * dt;
      out.push({ x: speculative.x, y: speculative.y, pressure: this.pressure, t: this.lastSampleTime + dt * (i + 1) });
    }
    return out;
  }

  /* Finish the stroke, letting the spring settle onto the final position, so the ink ends where the pen lifted. */
  finish(sample: RawSample): ModeledPoint[] {
    const state = this.state;
    if (!state) return [this.start(sample)];

    const out = this.update(sample);
    const { samplingIntervalMs } = this.options;
    for (let i = 0; i < 24; i++) {
      if (Math.hypot(sample.x - state.x, sample.y - state.y) < 0.15) break;
      this.integrate(state, sample.x, sample.y, samplingIntervalMs);
      out.push({ x: state.x, y: state.y, pressure: sample.pressure, t: this.lastSampleTime + samplingIntervalMs * (i + 1) });
    }
    /* Land exactly on the reported end point. */
    out.push({ x: sample.x, y: sample.y, pressure: sample.pressure, t: sample.t });
    return out;
  }

  /* Critical damping: the fastest approach that does not overshoot; overshoot in ink reads as a wobble on every direction change. */
  private integrate(state: SpringState, targetX: number, targetY: number, dt: number): void {
    const k = this.options.springConstant;
    const damping = 2 * Math.sqrt(k);
    const ax = (targetX - state.x) * k - state.vx * damping;
    const ay = (targetY - state.y) * k - state.vy * damping;
    state.vx += ax * dt;
    state.vy += ay * dt;
    state.x += state.vx * dt;
    state.y += state.vy * dt;
  }

  private trimRecent(now: number): void {
    const cutoff = now - this.options.wobbleWindowMs;
    while (this.recent.length > 2 && this.recent[0].t < cutoff) this.recent.shift();
  }

  /* Current input speed in pixels per millisecond. */
  private speed(): number {
    if (this.recent.length < 2) return 0;
    const first = this.recent[0];
    const last = this.recent[this.recent.length - 1];
    const dt = last.t - first.t;
    if (dt <= 0) return 0;
    return Math.hypot(last.x - first.x, last.y - first.y) / dt;
  }

  /* Blend the raw position toward a short moving average by how slowly the pen moves: fast movement keeps the raw position (averaging reads as lag), slow movement takes the average (where jitter shows). */
  private applyWobbleSmoothing(sample: RawSample): { x: number; y: number } {
    const { wobbleSpeedFloor, wobbleSpeedCeiling } = this.options;
    const speed = this.speed();
    if (speed >= wobbleSpeedCeiling) return { x: sample.x, y: sample.y };

    let averageX = 0;
    let averageY = 0;
    for (const point of this.recent) {
      averageX += point.x;
      averageY += point.y;
    }
    averageX /= this.recent.length;
    averageY /= this.recent.length;

    const range = wobbleSpeedCeiling - wobbleSpeedFloor;
    const weight = range <= 0 ? 0 : Math.min(1, Math.max(0, (wobbleSpeedCeiling - speed) / range));
    return { x: sample.x + (averageX - sample.x) * weight, y: sample.y + (averageY - sample.y) * weight };
  }
}
