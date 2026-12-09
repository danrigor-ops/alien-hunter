/** Simulation runs at a fixed 60 Hz no matter how fast the screen renders. */
export const STEP_MS = 1000 / 60;
/** Longest frame gap we catch up on; anything longer (tab hidden, debugger) is dropped. */
export const MAX_FRAME_MS = 250;

/**
 * Accumulates real frame time and reports how many fixed steps to run.
 * Fractional time carries over, so 30 FPS and 60 FPS run the same number of steps.
 */
export class FixedStep {
  private acc = 0;

  /** Returns the number of STEP_MS steps to simulate for this frame. */
  advance(frameMs: number): number {
    this.acc += Math.min(Math.max(frameMs, 0), MAX_FRAME_MS);
    const n = Math.floor(this.acc / STEP_MS + 1e-9);
    this.acc -= n * STEP_MS;
    return n;
  }

  reset(): void { this.acc = 0; }
}
