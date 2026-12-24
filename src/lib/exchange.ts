// Rates are stored as "units of this currency per 1 MYR" (MYR is the fixed
// anchor). Converting any currency A -> B: (amount / rate[A]) * rate[B].
// Manually maintained in Setup, no live FX-rate lookup (same call already
// made for foreign-payment estimates).

export type RateMap = Record<string, number>;

export function ratesToMap(rows: { currency: string; rate_per_myr: number }[]): RateMap {
  return Object.fromEntries(rows.map((r) => [r.currency, Number(r.rate_per_myr)]));
}

// Returns null if either currency has no known rate -- callers should treat
// that as "can't convert this one" rather than silently showing a wrong number.
export function convertAmount(amount: number, from: string, to: string, rates: RateMap): number | null {
  if (from === to) return amount;
  const fromRate = rates[from];
  const toRate = rates[to];
  if (!fromRate || !toRate) return null;
  return (amount / fromRate) * toRate;
}
