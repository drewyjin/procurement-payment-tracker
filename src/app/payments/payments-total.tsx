"use client";

import { useMemo, useState } from "react";
import { convertAmount, ratesToMap, type RateMap } from "@/lib/exchange";

type Row = { amount: number; currency: string; local_amount: number | null; local_currency: string | null };

// One shared currency choice drives both the live on-screen total and what
// gets exported -- two separate dropdowns for the "same" currency choice
// was confusing (they didn't stay in sync).
export default function PaymentsTotal({
  payments,
  rateRows,
  branchId,
}: {
  payments: Row[];
  rateRows: { currency: string; rate_per_myr: number }[];
  branchId?: string;
}) {
  const rates: RateMap = useMemo(() => ratesToMap(rateRows), [rateRows]);
  const currencies = useMemo(() => [...new Set(["MYR", ...rateRows.map((r) => r.currency)])], [rateRows]);
  const [currency, setCurrency] = useState("MYR");

  const { total, excluded } = useMemo(() => {
    let total = 0;
    let excluded = 0;
    for (const p of payments) {
      const sourceAmount = p.local_amount ?? p.amount;
      const sourceCurrency = p.local_amount != null ? (p.local_currency ?? p.currency) : p.currency;
      const converted = convertAmount(Number(sourceAmount), sourceCurrency, currency, rates);
      if (converted == null) excluded++;
      else total += converted;
    }
    return { total, excluded };
  }, [payments, rates, currency]);

  const exportHref = `/api/export/payments?currency=${currency}${branchId ? `&branch=${branchId}` : ""}`;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-gray-700">
      <span>Total:</span>
      <span className="font-medium">
        {payments.length
          ? `${currency} ${total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : "—"}
      </span>
      <select
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        className="rounded border border-black/20 bg-white px-2 py-1 text-xs text-black"
      >
        {currencies.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      {payments.length > 0 && excluded > 0 && (
        <span className="text-xs text-gray-400">({excluded} excluded — no exchange rate set)</span>
      )}
      <a href={exportHref} className="ml-2 rounded border border-black/20 px-3 py-1 text-xs">
        Export to Excel ({currency})
      </a>
    </div>
  );
}
