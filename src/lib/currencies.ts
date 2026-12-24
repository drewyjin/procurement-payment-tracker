// Currencies a payment can be invoiced in = every branch's Local Currency
// (from FD Thresholds, the one place country->currency is configured) plus
// a small fixed set of common foreign-invoicing currencies not tied to any
// branch's own currency (e.g. RMB for China suppliers). Keeping this derived
// rather than a separate hardcoded list is what fixes new countries (like
// Philippines/PHP) not showing up as a selectable invoice currency.
const EXTRA_INVOICE_CURRENCIES = ["RMB", "USD"];

export function invoiceCurrencies(localCurrencies: (string | null)[]): string[] {
  return [...new Set([...localCurrencies.filter((c): c is string => !!c), ...EXTRA_INVOICE_CURRENCIES])].sort();
}
