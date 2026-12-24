"use client";

import { useState, useTransition } from "react";
import {
  updateCompanyCardHolder,
  updateCompanyCardEntity,
  updateCompanyCardStatus,
  deleteCompanyCard,
} from "./actions";
import SaveCancel from "./save-cancel";

type Draft = { holder_name: string; hq_entity: string; status: string };

export default function CompanyCardRow({
  id,
  card_label,
  holder_name,
  hq_entity,
  status,
  hqEntities,
}: {
  id: string;
  card_label: string;
  holder_name: string | null;
  hq_entity: string | null;
  status: string;
  hqEntities: string[];
}) {
  const [isPending, startTransition] = useTransition();

  const asDraft = (): Draft => ({ holder_name: holder_name ?? "", hq_entity: hq_entity ?? "", status });
  const [committed, setCommitted] = useState<Draft>(asDraft);
  const [draft, setDraft] = useState<Draft>(committed);

  const dirty =
    draft.holder_name !== committed.holder_name ||
    draft.hq_entity !== committed.hq_entity ||
    draft.status !== committed.status;

  const handleSave = () => {
    startTransition(async () => {
      try {
        const tasks: Promise<unknown>[] = [];
        if (draft.holder_name !== committed.holder_name) {
          tasks.push(updateCompanyCardHolder(id, draft.holder_name));
        }
        if (draft.hq_entity !== committed.hq_entity) tasks.push(updateCompanyCardEntity(id, draft.hq_entity));
        if (draft.status !== committed.status) tasks.push(updateCompanyCardStatus(id, draft.status));
        await Promise.all(tasks);
        setCommitted(draft);
      } catch (e) {
        alert(e instanceof Error ? e.message : "Something went wrong saving this row.");
      }
    });
  };
  const handleCancel = () => setDraft(committed);

  return (
    <tr className="border-b border-black/5">
      <td className="py-2 pr-4 font-medium">{card_label}</td>
      <td className="py-2 pr-4">
        <input
          type="text"
          value={draft.holder_name}
          placeholder="e.g. Alex Tan"
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, holder_name: e.target.value }))}
          className="w-40 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
      </td>
      <td className="py-2 pr-4">
        <select
          value={draft.hq_entity}
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, hq_entity: e.target.value }))}
          className="w-48 rounded border border-black/20 bg-white px-2 py-1 text-black"
        >
          <option value="">— none —</option>
          {hqEntities.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-4">
        <select
          value={draft.status}
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}
          className="rounded border border-black/20 bg-white px-2 py-1 text-black"
        >
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </td>
      <td className="py-2 text-right whitespace-nowrap">
        <SaveCancel dirty={dirty} isPending={isPending} onSave={handleSave} onCancel={handleCancel} />
        <button
          disabled={isPending}
          onClick={() => {
            if (confirm(`Remove card ${card_label}?`)) {
              startTransition(() => deleteCompanyCard(id));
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
