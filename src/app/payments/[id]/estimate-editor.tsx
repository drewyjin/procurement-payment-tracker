"use client";

import { useState, useTransition } from "react";
import { updateEstimatedLocalAmount } from "./actions";
import NumberInput from "@/app/number-input";

export default function EstimateEditor({
  paymentId,
  localCurrency,
  initialValue,
}: {
  paymentId: string;
  localCurrency: string | null;
  initialValue: number | null;
}) {
  const [isPending, startTransition] = useTransition();
  const [value, setValue] = useState(initialValue != null ? String(initialValue) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = () => {
    setError(null);
    setSaved(false);
    const parsed = value.trim() ? Number(value) : null;
    if (value.trim() && (!parsed || parsed <= 0)) {
      setError("Enter a positive number, or clear the box to remove the estimate.");
      return;
    }
    startTransition(async () => {
      try {
        await updateEstimatedLocalAmount(paymentId, parsed);
        setSaved(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-gray-500">
        Estimated {localCurrency} amount <span className="text-gray-400">(rough guess for the budget dashboard only)</span>
      </label>
      <div className="flex items-center gap-2">
        <NumberInput
          step="0.01"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          placeholder={`e.g. rough ${localCurrency} amount`}
          className="w-48 rounded border border-black/20 bg-white px-3 py-2 text-sm text-black"
        />
        <button
          disabled={isPending}
          onClick={save}
          className="rounded bg-black px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          Save
        </button>
        {saved && <span className="text-xs text-green-700">Saved</span>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
