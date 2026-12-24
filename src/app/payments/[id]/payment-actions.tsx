"use client";

import { useState, useTransition } from "react";
import { approvePayment, rejectPayment, markPaid, cancelPayment } from "./actions";
import NumberInput from "@/app/number-input";

export default function PaymentActions({
  paymentId,
  canApprove,
  canMarkPaid,
  canCancel,
  needsLocalAmount,
  localCurrency,
}: {
  paymentId: string;
  canApprove: boolean;
  canMarkPaid: boolean;
  canCancel: boolean;
  needsLocalAmount: boolean;
  localCurrency: string | null;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [localAmount, setLocalAmount] = useState("");

  if (!canApprove && !canMarkPaid && !canCancel) return null;

  const run = (fn: () => Promise<void>) => {
    setError(null);
    startTransition(async () => {
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      }
    });
  };

  const doMarkPaid = () => {
    if (needsLocalAmount) {
      const value = Number(localAmount);
      if (!value || value <= 0) {
        setError(`Enter the actual ${localCurrency} amount paid.`);
        return;
      }
      run(() => markPaid(paymentId, value));
    } else {
      run(() => markPaid(paymentId));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        {canApprove && (
          <>
            <button
              disabled={isPending}
              onClick={() => run(() => approvePayment(paymentId))}
              className="rounded bg-green-700 px-4 py-2 text-white hover:bg-green-800 disabled:opacity-50"
            >
              Approve (Finance Director)
            </button>
            <button
              disabled={isPending}
              onClick={() => {
                const reason = window.prompt("Reason for rejection (shown to the submitter):") ?? "";
                if (reason !== null) run(() => rejectPayment(paymentId, reason));
              }}
              className="rounded border border-red-600 px-4 py-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}

        {canMarkPaid && (
          <>
            {needsLocalAmount && (
              <label className="flex flex-col text-xs text-gray-600">
                Actual {localCurrency} amount paid
                <NumberInput
                  step="0.01"
                  value={localAmount}
                  onChange={(e) => setLocalAmount(e.target.value)}
                  placeholder={`e.g. amount in ${localCurrency}`}
                  className="mt-1 w-48 rounded border border-black/20 bg-white px-3 py-2 text-sm text-black"
                />
              </label>
            )}
            <button
              disabled={isPending}
              onClick={doMarkPaid}
              className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Mark as Paid
            </button>
          </>
        )}

        {canCancel && (
          <button
            disabled={isPending}
            onClick={() => {
              if (!window.confirm("Cancel this payment? It stays on record, marked Cancelled, and its Payment ID is never reused.")) return;
              const reason = window.prompt("Reason for cancelling (kept in the audit history):") ?? "";
              if (reason !== null) run(() => cancelPayment(paymentId, reason));
            }}
            className="rounded border border-gray-400 px-4 py-2 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel payment
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
