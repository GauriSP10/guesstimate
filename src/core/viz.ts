export interface RangeViz {
  /** All values are percentages (0 to 100) along a log-scale line. */
  lowPct: number;
  highPct: number;
  answerPct: number;
}

/**
 * Where to draw the player's range and the answer on a number line.
 * Log scale, because estimates span orders of magnitude. The line extends 2x
 * past the outermost value on each side so nothing sits on the edge.
 */
export function rangeViz(low: number, high: number, answer: number): RangeViz {
  const pad = 2;
  const start = Math.log(Math.min(low, answer) / pad);
  const end = Math.log(Math.max(high, answer) * pad);
  const span = end - start;
  const pos = (v: number): number => Math.min(100, Math.max(0, ((Math.log(v) - start) / span) * 100));
  return { lowPct: pos(low), highPct: pos(high), answerPct: pos(answer) };
}
