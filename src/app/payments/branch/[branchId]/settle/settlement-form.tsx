"use client";

import { useMemo, useState } from "react";
import { createSettlement } from "./actions";

type OutstandingPayment = {
  id: string;
  payment_id: string;
  item_description: string | null;
  reimbursement_amount: number;
};

const field = "w-full rounded border border-black/20 bg-white px-3 py-2 text-black";

export default function SettlementForm({
  branchId,
  paidTo,
  payeeType,
  currency,
  payments,
}: {
  branchId: string;
  paidTo: string;
  payeeType: "individual" | "hq_entity";
  currency: string;
  payments: OutstandingPayment[];
}) {
  const [checked, setChecked] = useState<Set<string>>(new Set(payments.map((p) => p.id)));

  const total = useMemo(
    () => payments.filter((p) => checked.has(p.id)).reduce((sum, p) => sum + Number(p.reimbursement_amount), 0),
    [payments, checked],
  );

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <form action={createSettlement} className="grid gap-4">
      <input type="hidden" name="branch_id" value={branchId} />
      <input type="hidden" name="paid_to" value={paidTo} />
      <input type="hidden" name="payee_type" value={payeeType} />

      <div>
        <p className="mb-2 text-sm font-medium">Payments being cleared</p>
        <div className="divide-y divide-black/5 rounded-lg border border-black/10">
          {payments.map((p) => (
            <label key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <input
                type="checkbox"
                name="payment_ids"
                value={p.id}
                checked={checked.has(p.id)}
                onChange={() => toggle(p.id)}
              />
              <span className="flex-1">
                <span className="font-medium">{p.payment_id}</span>{" "}
                <span className="text-gray-500">{p.item_description ?? ""}</span>
              </span>
              <span className="whitespace-nowrap">
                {currency} {Number(p.reimbursement_amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3">
        <span className="text-sm text-gray-600">Settlement amount (auto-totalled from ticked payments)</span>
        <span className="text-lg font-semibold">
          {currency} {total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Date repaid</label>
          <input name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className={field} />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Proof of payment (optional)</label>
          <input name="proof" type="file" accept=".pdf,.jpg,.jpeg,.png,.heic" className={field} />
        </div>
      </div>

      <button
        type="submit"
        disabled={checked.size === 0}
        className="mt-2 rounded bg-black px-4 py-2 text-white disabled:opacity-50"
      >
        Record settlement
      </button>
    </form>
  );
}
