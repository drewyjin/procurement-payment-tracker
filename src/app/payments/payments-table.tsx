"use client";

import Link from "next/link";
import { useMemo } from "react";
import { basisLabel, type ReimbursementResult } from "@/lib/reimbursement";
import ColumnFilterMenu from "../column-filter-menu";
import { useColumnFilters } from "../use-column-filters";

function money(n: number) {
  return Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type PaymentRow = {
  id: string;
  payment_id: string;
  payee: string;
  item_description: string | null;
  amount: number;
  currency: string;
  local_currency: string | null;
  local_amount: number | null;
  estimated_local_amount: number | null;
  funding_source: string;
  individual_name: string | null;
  hq_funding_account: string | null;
  reimbursement_basis: ReimbursementResult["basis"];
  reimbursement_amount: number;
  requires_fd_approval: boolean;
  fd_approved: string;
  payment_status: string;
  branches:
    | { branch_name: string; owning_entity: string; owning_entity_full_name: string | null }
    | { branch_name: string; owning_entity: string; owning_entity_full_name: string | null }[]
    | null;
};

const STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted",
  pending_fd_approval: "Pending FD approval",
  pending_payment: "Pending payment",
  paid: "Paid",
  complete: "Complete",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

function fundedBy(
  p: Pick<PaymentRow, "funding_source" | "individual_name" | "hq_funding_account">,
  branch: { owning_entity: string; owning_entity_full_name: string | null } | null,
) {
  if (p.funding_source === "owning_entity") {
    return branch ? branch.owning_entity_full_name || branch.owning_entity : "Owning entity";
  }
  if (p.funding_source === "hq_entity") return p.hq_funding_account ? `HQ (${p.hq_funding_account})` : "HQ";
  return p.individual_name ?? "Individual";
}

function amountText(p: PaymentRow, foreign: boolean) {
  let s = `${p.currency} ${money(p.amount)}`;
  if (foreign && p.local_amount != null) s += ` = ${p.local_currency} ${money(p.local_amount)}`;
  else if (foreign && p.local_amount == null && p.estimated_local_amount != null) {
    s += ` ≈ ${p.local_currency} ${money(p.estimated_local_amount)} (estimated)`;
  }
  return s;
}

function reimbursementText(p: PaymentRow, pending: boolean, reimbCurrency: string | null) {
  if (p.reimbursement_basis === "none") return "—";
  if (pending) return `${basisLabel(p.reimbursement_basis)} → pending`;
  return `${basisLabel(p.reimbursement_basis)} → ${reimbCurrency} ${money(p.reimbursement_amount)}`;
}

function fdText(p: PaymentRow) {
  if (!p.requires_fd_approval) return "—";
  if (p.fd_approved === "yes") return "FD approved";
  if (p.fd_approved === "no") return "FD rejected";
  return "Needs FD";
}

type ColumnKey = "payment_id" | "branch" | "payee" | "item" | "amount" | "funded_by" | "reimbursement" | "fd" | "status";

type Row = { p: PaymentRow; branch: { owning_entity: string; owning_entity_full_name: string | null } | null; values: Record<ColumnKey, string> };

export default function PaymentsTable({
  payments,
  showBranchColumn = true,
  emptyMessage = "No payments entered yet.",
  enableFilters = false,
}: {
  payments: PaymentRow[];
  showBranchColumn?: boolean;
  emptyMessage?: string;
  enableFilters?: boolean;
}) {
  const rows = useMemo<Row[]>(
    () =>
      payments.map((p) => {
        const branch = p.branches as unknown as {
          branch_name: string;
          owning_entity: string;
          owning_entity_full_name: string | null;
        } | null;
        const foreign = !!p.local_currency && p.currency !== p.local_currency;
        const pending = foreign && p.local_amount == null;
        const reimbCurrency = foreign ? p.local_currency : p.currency;

        const values: Record<ColumnKey, string> = {
          payment_id: p.payment_id,
          branch: branch?.branch_name ?? "—",
          payee: p.payee,
          item: p.item_description ?? "—",
          amount: amountText(p, foreign),
          funded_by: fundedBy(p, branch),
          reimbursement: reimbursementText(p, pending, reimbCurrency),
          fd: fdText(p),
          status: STATUS_LABEL[p.payment_status] ?? p.payment_status,
        };

        return { p, branch, values };
      }),
    [payments],
  );

  const columns: { key: ColumnKey; label: string }[] = [
    { key: "payment_id", label: "Payment ID" },
    ...(showBranchColumn ? [{ key: "branch" as ColumnKey, label: "Branch" }] : []),
    { key: "payee", label: "Payee" },
    { key: "item", label: "Item" },
    { key: "amount", label: "Amount" },
    { key: "funded_by", label: "Funded by" },
    { key: "reimbursement", label: "Reimbursement" },
    { key: "fd", label: "FD" },
    { key: "status", label: "Status" },
  ];
  const columnKeys = columns.map((c) => c.key);

  const { filters, setFilters, distinctValues, filteredRows } = useColumnFilters<Row, ColumnKey>(
    rows,
    columnKeys,
    (r, key) => r.values[key],
  );

  if (!payments.length) {
    return <p className="text-gray-500">{emptyMessage}</p>;
  }

  return (
    <div>
      {enableFilters && filteredRows.length !== rows.length && (
        <p className="mb-2 text-xs text-gray-500">
          Showing {filteredRows.length} of {rows.length} payments (filtered).
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              {columns.map((col) => (
                <th key={col.key} className="py-2 pr-4 whitespace-nowrap">
                  {col.label}
                  {enableFilters && (
                    <ColumnFilterMenu
                      values={distinctValues.get(col.key) ?? []}
                      active={filters[col.key] ?? null}
                      onChange={(next) => setFilters((f) => ({ ...f, [col.key]: next }))}
                    />
                  )}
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
              filteredRows.map(({ p, branch, values }) => (
                <tr key={p.id} className="border-b border-black/5 hover:bg-black/5">
                  <td className="py-2 pr-4 font-medium">
                    <Link href={`/payments/${p.id}`} className="underline">
                      {p.payment_id}
                    </Link>
                  </td>
                  {showBranchColumn && <td className="py-2 pr-4">{values.branch}</td>}
                  <td className="py-2 pr-4">{p.payee}</td>
                  <td className="max-w-[24rem] truncate py-2 pr-4 text-gray-600" title={p.item_description ?? ""}>
                    {p.item_description ?? "—"}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{values.amount}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{fundedBy(p, branch)}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{values.reimbursement}</td>
                  <td className="py-2 pr-4">
                    {!p.requires_fd_approval ? (
                      "—"
                    ) : p.fd_approved === "yes" ? (
                      <span className="whitespace-nowrap rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">
                        FD approved
                      </span>
                    ) : p.fd_approved === "no" ? (
                      <span className="whitespace-nowrap rounded bg-red-100 px-2 py-0.5 text-xs text-red-800">
                        FD rejected
                      </span>
                    ) : (
                      <span className="whitespace-nowrap rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                        Needs FD
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4">{values.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
