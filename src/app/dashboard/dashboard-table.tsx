"use client";

import { SETUP_CAP_PCT } from "@/lib/policy";
import Link from "next/link";
import { useMemo, useState } from "react";
import { capColor, type BranchBudget } from "@/lib/budget";
import { convertAmount, ratesToMap, type RateMap } from "@/lib/exchange";

const COLOR_CLS: Record<string, string> = {
  green: "bg-green-100 text-green-800",
  orange: "bg-orange-100 text-orange-800",
  red: "bg-red-100 text-red-800",
  gray: "bg-gray-100 text-gray-500",
};

export type DashboardBranchRow = {
  id: string;
  branchId: string;
  branchName: string;
  country: string;
  status: string;
  localCurrency: string | null;
  budget: BranchBudget;
};

function money(n: number, currency: string) {
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function DashboardTable({
  branches,
  rateRows,
}: {
  branches: DashboardBranchRow[];
  rateRows: { currency: string; rate_per_myr: number }[];
}) {
  const rates: RateMap = useMemo(() => ratesToMap(rateRows), [rateRows]);
  const currencies = useMemo(() => [...new Set(["MYR", ...rateRows.map((r) => r.currency)])], [rateRows]);
  const [currency, setCurrency] = useState("MYR");

  // Worst overruns first, so the branches needing attention float to the top.
  const sorted = useMemo(
    () =>
      [...branches].sort((a, b) => (b.budget.pctUsed ?? -1) - (a.budget.pctUsed ?? -1)),
    [branches],
  );

  const { grandTotal, excluded } = useMemo(() => {
    let grandTotal = 0;
    let excluded = 0;
    for (const b of branches) {
      const converted = convertAmount(b.budget.cumulativeSpend, b.localCurrency ?? "MYR", currency, rates);
      if (converted == null) excluded++;
      else grandTotal += converted;
    }
    return { grandTotal, excluded };
  }, [branches, rates, currency]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-gray-700">
        <span>Total spend across all branches:</span>
        <span className="font-medium">{money(grandTotal, currency)}</span>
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
        {excluded > 0 && (
          <span className="text-xs text-gray-400">({excluded} branch{excluded === 1 ? "" : "es"} excluded — no exchange rate set)</span>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-black/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-gray-50 text-left text-xs text-gray-500">
              <th className="px-4 py-2 font-medium">Branch</th>
              <th className="px-4 py-2 font-medium">Country</th>
              <th className="px-4 py-2 font-medium">Total spend ({currency})</th>
              <th className="px-4 py-2 font-medium">% of {SETUP_CAP_PCT}% cap used</th>
              <th className="px-4 py-2 font-medium">Remaining budget</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((b) => {
              const converted = convertAmount(b.budget.cumulativeSpend, b.localCurrency ?? "MYR", currency, rates);
              const color = capColor(b.budget.pctUsed);
              return (
                <tr key={b.id} className="border-b border-black/5 last:border-0 hover:bg-black/[0.02]">
                  <td className="px-4 py-3">
                    <Link href={`/payments/branch/${b.id}`} className="font-medium underline">
                      {b.branchName}
                    </Link>
                    <div className="text-xs text-gray-500">{b.branchId}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{b.country}</td>
                  <td className="px-4 py-3">
                    {converted != null ? money(converted, currency) : (
                      <span className="text-xs text-gray-400">no rate set</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {b.budget.pctUsed != null ? (
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_CLS[color]}`}>
                        {Math.round(b.budget.pctUsed)}%
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">no IBV set</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {b.budget.remaining != null ? (
                      <span className={b.budget.remaining < 0 ? "text-red-700" : ""}>
                        {money(b.budget.remaining, b.localCurrency ?? "MYR")}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
