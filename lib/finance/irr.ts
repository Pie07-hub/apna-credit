// Periodic IRR for a level-instalment loan: solve CF0 = sum of instalment / (1+i)^t for i.
// Newton's method first, bisection as a fallback. Capped at about 60 iterations each.

const MAX_ITER = 60;
const TOL = 1e-12;

/** Present value of n level payments at periodic rate i. */
export function annuityPV(instalment: number, n: number, i: number): number {
  if (i === 0) return instalment * n;
  return (instalment * (1 - Math.pow(1 + i, -n))) / i;
}

/** d(PV)/di, used by Newton's method. */
function annuityPVDerivative(instalment: number, n: number, i: number): number {
  let d = 0;
  for (let t = 1; t <= n; t++) d -= (t * instalment) / Math.pow(1 + i, t + 1);
  return d;
}

export type IrrOutcome =
  | { ok: true; rate: number }
  | { ok: false; error: "NEGATIVE_COST_ERROR" | "INVALID_INPUT" };

/**
 * Periodic IRR for receiving cf0 now and paying `instalment` for `n` periods.
 * Returns NEGATIVE_COST_ERROR when the payments add up to less than the cash received.
 */
export function levelIrr(cf0: number, instalment: number, n: number): IrrOutcome {
  if (!(cf0 > 0) || !(instalment > 0) || !Number.isInteger(n) || n < 1) {
    return { ok: false, error: "INVALID_INPUT" };
  }
  const total = instalment * n;
  if (Math.abs(total - cf0) < 1e-9) return { ok: true, rate: 0 };
  if (total < cf0) return { ok: false, error: "NEGATIVE_COST_ERROR" };

  const f = (i: number) => annuityPV(instalment, n, i) - cf0;

  // Newton from a flat-rate guess.
  let i = (total - cf0) / cf0 / n;
  for (let k = 0; k < MAX_ITER; k++) {
    const fx = f(i);
    if (Math.abs(fx) < TOL * cf0) return { ok: true, rate: i };
    const d = annuityPVDerivative(instalment, n, i);
    if (d === 0 || !Number.isFinite(d)) break;
    const next = i - fx / d;
    if (!Number.isFinite(next) || next <= 0) break;
    if (Math.abs(next - i) < 1e-15) return { ok: true, rate: next };
    i = next;
  }

  // Bisection fallback. PV falls as i rises, so f(lo) > 0 > f(hi).
  let lo = 0;
  let hi = 1;
  while (f(hi) > 0 && hi < 1e6) hi *= 2;
  for (let k = 0; k < MAX_ITER * 2; k++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-15) break;
  }
  return { ok: true, rate: (lo + hi) / 2 };
}
