"use client";

import { useState, useTransition } from "react";
import { updateThresholdAmount, deleteThreshold } from "./actions";
import NumberInput from "@/app/number-input";
import SaveCancel from "./save-cancel";

export default function ThresholdRow({
  id,
  country,
  currency,
  threshold_amount,
}: {
  id: string;
  country: string;
  currency: string;
  threshold_amount: number;
}) {
  const [isPending, startTransition] = useTransition();

  const [committed, setCommitted] = useState(String(threshold_amount));
  const [draft, setDraft] = useState(committed);
  const dirty = draft !== committed;

  const handleSave = () => {
    startTransition(async () => {
      try {
        await updateThresholdAmount(id, Number(draft));
        setCommitted(draft);
      } catch (e) {
        alert(e instanceof Error ? e.message : "Something went wrong saving this row.");
      }
    });
  };
  const handleCancel = () => setDraft(committed);

  return (
    <tr className="border-b border-black/5">
      <td className="py-2 pr-4">{country}</td>
      <td className="py-2 pr-4">{currency}</td>
      <td className="py-2 pr-4">
        <NumberInput
          value={draft}
          disabled={isPending}
          onChange={(e) => setDraft(e.target.value)}
          className="w-32 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
      </td>
      <td className="py-2 text-right whitespace-nowrap">
        <SaveCancel dirty={dirty} isPending={isPending} onSave={handleSave} onCancel={handleCancel} />
        <button
          disabled={isPending}
          onClick={() => {
            if (confirm(`Remove threshold for ${country}?`)) {
              startTransition(() => deleteThreshold(id));
            }
          }}
          className="text-sm text-red-600 hover:underline"
        >
          Remove
        </button>
      </td>
    </tr>
  );
}
