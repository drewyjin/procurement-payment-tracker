"use client";

import { useState, useTransition } from "react";
import { updateExchangeRate, deleteExchangeRate } from "./actions";
import NumberInput from "@/app/number-input";
import SaveCancel from "./save-cancel";

export default function ExchangeRateRow({
  id,
  currency,
  rate_per_myr,
}: {
  id: string;
  currency: string;
  rate_per_myr: number;
}) {
  const [isPending, startTransition] = useTransition();

  const [committed, setCommitted] = useState(String(rate_per_myr));
  const [draft, setDraft] = useState(committed);
  const dirty = draft !== committed;
  const isAnchor = currency === "MYR";

  const handleSave = () => {
    startTransition(async () => {
      try {
        await updateExchangeRate(id, Number(draft));
        setCommitted(draft);
      } catch (e) {
        alert(e instanceof Error ? e.message : "Something went wrong saving this row.");
      }
    });
  };
  const handleCancel = () => setDraft(committed);

  return (
    <tr className="border-b border-black/5">
      <td className="py-2 pr-4 font-medium">{currency}</td>
      <td className="py-2 pr-4">
        {isAnchor ? (
          <span className="text-gray-500" title="MYR is the anchor currency, always 1">
            1 (anchor)
          </span>
        ) : (
          <NumberInput
            step="0.0001"
            value={draft}
            disabled={isPending}
            onChange={(e) => setDraft(e.target.value)}
            className="w-32 rounded border border-black/20 bg-white px-2 py-1 text-black"
          />
        )}
      </td>
      <td className="py-2 text-right whitespace-nowrap">
        {!isAnchor && <SaveCancel dirty={dirty} isPending={isPending} onSave={handleSave} onCancel={handleCancel} />}
        {!isAnchor && (
          <button
            disabled={isPending}
            onClick={() => {
              if (confirm(`Remove exchange rate for ${currency}?`)) {
                startTransition(() => deleteExchangeRate(id));
              }
            }}
            className="text-sm text-red-600 hover:underline"
          >
            Remove
          </button>
        )}
      </td>
    </tr>
  );
}
