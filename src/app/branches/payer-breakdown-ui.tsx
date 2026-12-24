import Link from "next/link";
import type { PayerRow } from "@/lib/payer-breakdown";

function money(n: number, currency: string) {
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const STATUS_CLS: Record<string, string> = {
  "Not yet": "bg-amber-100 text-amber-800",
  Requested: "bg-blue-100 text-blue-800",
  Reimbursed: "bg-green-100 text-green-800",
  Partial: "bg-orange-100 text-orange-800",
  "N/A": "bg-gray-100 text-gray-500",
};

const PAYEE_TYPE: Record<PayerRow["payerType"], "individual" | "hq_entity" | null> = {
  "Owning entity": null,
  "HQ entity": "hq_entity",
  Individual: "individual",
};

export function payerBreakdownSummary(rows: PayerRow[], currency: string): string {
  if (!rows.length) return "No paid payments yet";
  const owed = rows.reduce((sum, r) => sum + r.owed, 0);
  const payerLabel = `${rows.length} payer${rows.length === 1 ? "" : "s"}`;
  return owed > 0 ? `${payerLabel}, ${money(owed, currency)} still owed` : `${payerLabel}, all reimbursed`;
}

export function PayerBreakdownTable({
  rows,
  currency,
  branchId,
  canSettle,
}: {
  rows: PayerRow[];
  currency: string;
  branchId: string;
  canSettle: boolean;
}) {
  if (!rows.length) {
    return (
      <p className="text-gray-500">
        No paid payments yet for this branch — the payer breakdown fills in once payments are marked
        Paid.
      </p>
    );
  }

  return (
    <div>
      <p className="mb-3 text-xs text-gray-500">
        Who has actually paid for this branch so far, and what&apos;s still owed back to them.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              <th className="py-2 pr-4">Payer</th>
              <th className="py-2 pr-4">Type</th>
              <th className="py-2 pr-4">Total paid</th>
              <th className="py-2 pr-4">Reimbursement basis</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Still owed</th>
              <th className="py-2 pr-4"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const payeeType = PAYEE_TYPE[r.payerType];
              return (
                <tr key={r.payer} className="border-b border-black/5">
                  <td className="py-2 pr-4 font-medium">{r.payer}</td>
                  <td className="py-2 pr-4 text-gray-600">{r.payerType}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{money(r.totalPaid, currency)}</td>
                  <td className="py-2 pr-4">{r.basisLabel}</td>
                  <td className="py-2 pr-4">
                    <span
                      className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${STATUS_CLS[r.statusLabel] ?? "bg-gray-100 text-gray-600"}`}
                    >
                      {r.statusLabel}
                    </span>
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{r.owed > 0 ? money(r.owed, currency) : "—"}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {canSettle && payeeType && r.owed > 0 && (
                      <Link
                        href={`/payments/branch/${branchId}/settle?payee=${encodeURIComponent(r.payer)}&type=${payeeType}`}
                        className="text-xs underline"
                      >
                        Record settlement
                      </Link>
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
