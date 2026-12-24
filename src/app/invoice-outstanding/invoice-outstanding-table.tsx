"use client";

import Link from "next/link";
import { useMemo } from "react";
import ColumnFilterMenu from "../column-filter-menu";
import { useColumnFilters } from "../use-column-filters";

export type OutstandingRow = {
  id: string;
  payment_id: string;
  payee: string;
  item_description: string | null;
  amount: number;
  currency: string;
  payment_date: string | null;
  branchName: string;
  days: number | null;
};

type ColumnKey = "payment_id" | "branch" | "payee" | "item" | "amount" | "paid_on" | "days";

function daysBucket(days: number | null) {
  if (days == null) return "—";
  if (days >= 30) return "30+ days";
  if (days >= 14) return "14-29 days";
  return "Under 14 days";
}

export default function InvoiceOutstandingTable({ rows }: { rows: OutstandingRow[] }) {
  const enriched = useMemo(
    () =>
      rows.map((r) => ({
        r,
        values: {
          payment_id: r.payment_id,
          branch: r.branchName,
          payee: r.payee,
          item: r.item_description ?? "—",
          amount: `${r.currency} ${Number(r.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          paid_on: r.payment_date ? new Date(r.payment_date).toLocaleDateString() : "—",
          days: daysBucket(r.days),
        } as Record<ColumnKey, string>,
      })),
    [rows],
  );

  const columns: { key: ColumnKey; label: string }[] = [
    { key: "payment_id", label: "Payment ID" },
    { key: "branch", label: "Branch" },
    { key: "payee", label: "Payee" },
    { key: "item", label: "Item" },
    { key: "amount", label: "Amount" },
    { key: "paid_on", label: "Paid on" },
    { key: "days", label: "Days outstanding" },
  ];
  const columnKeys = columns.map((c) => c.key);

  const { filters, setFilters, distinctValues, filteredRows } = useColumnFilters(
    enriched,
    columnKeys,
    (row, key) => row.values[key],
  );

  return (
    <div>
      {filteredRows.length !== enriched.length && (
        <p className="mb-2 text-xs text-gray-500">
          Showing {filteredRows.length} of {enriched.length} payments (filtered).
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              {columns.map((col) => (
                <th key={col.key} className="py-2 pr-4 whitespace-nowrap">
                  {col.label}
                  <ColumnFilterMenu
                    values={distinctValues.get(col.key) ?? []}
                    active={filters[col.key] ?? null}
                    onChange={(next) => setFilters((f) => ({ ...f, [col.key]: next }))}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-4 text-gray-500">
                  No payments match the current filters.
                </td>
              </tr>
            ) : (
              filteredRows.map(({ r, values }) => (
                <tr key={r.id} className="border-b border-black/5">
                  <td className="py-2 pr-4 font-medium">
                    <Link href={`/payments/${r.id}`} className="underline">
                      {r.payment_id}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{values.branch}</td>
                  <td className="py-2 pr-4">{r.payee}</td>
                  <td className="max-w-[20rem] truncate py-2 pr-4 text-gray-600">{r.item_description ?? "—"}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{values.amount}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{values.paid_on}</td>
                  <td className="py-2 pr-4">
                    {r.days == null ? (
                      "—"
                    ) : (
                      <span
                        className={`rounded px-2 py-0.5 text-xs ${
                          r.days >= 30
                            ? "bg-red-100 text-red-800"
                            : r.days >= 14
                              ? "bg-amber-100 text-amber-800"
                              : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {r.days} day{r.days === 1 ? "" : "s"}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
