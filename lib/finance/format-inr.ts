// Display rules (brief 3.4): user-given amounts exactly; derived instalments to the nearest rupee;
// derived totals of ₹1,000 or more to the nearest ₹10 with "≈"; rates as whole numbers.

/** Indian digit grouping: 150000 -> "1,50,000". Rounds to a whole rupee. */
export function formatINR(n: number): string {
  const neg = n < 0;
  const s = String(Math.round(Math.abs(n)));
  let out: string;
  if (s.length <= 3) {
    out = s;
  } else {
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    out = `${rest},${last3}`;
  }
  return neg ? `-${out}` : out;
}

/** "₹8,360" */
export function rupees(n: number): string {
  return `₹${formatINR(n)}`;
}

/** Derived instalment: nearest rupee. */
export function roundInstalment(n: number): number {
  return Math.round(n);
}

/** Derived totals, interest and savings: nearest ₹10 at ₹1,000 or more, else nearest rupee. */
export function roundDerivedTotal(n: number): number {
  return Math.abs(n) >= 1000 ? Math.round(n / 10) * 10 : Math.round(n);
}

/** Rates are spoken and shown as whole rupees per ₹100 per year. */
export function wholeRate(pct: number): number {
  return Math.round(pct);
}

/** "70.1" style, for the small "(≈70.1% saalana)" text and the expander. */
export function oneDecimal(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

/** Round up to the next ₹1,000, for gold needed: never understate what the user must pledge. */
export function roundUpThousand(n: number): number {
  return Math.ceil(n / 1000) * 1000;
}
