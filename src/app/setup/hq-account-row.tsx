"use client";

import { useState, useTransition } from "react";
import {
  updateHqAccountEntity,
  updateHqAccountDescription,
  updateHqAccountStatus,
  deleteHqAccount,
} from "./actions";
import SaveCancel from "./save-cancel";

type Draft = { hq_entity: string; description: string; status: string };

export default function HqAccountRow({
  id,
  account_id,
  hq_entity,
  description,
  status,
  hqEntities,
}: {
  id: string;
  account_id: string;
  hq_entity: string | null;
  description: string | null;
  status: string;
  hqEntities: string[];
}) {
  const [isPending, startTransition] = useTransition();

  const asDraft = (): Draft => ({ hq_entity: hq_entity ?? "", description: description ?? "", status });
  const [committed, setCommitted] = useState<Draft>(asDraft);
  const [draft, setDraft] = useState<Draft>(committed);

  const dirty =
    draft.hq_entity !== committed.hq_entity ||
    draft.description !== committed.description ||
    draft.status !== committed.status;

  const handleSave = () => {
    startTransition(async () => {
      try {
        const tasks: Promise<unknown>[] = [];
        if (draft.hq_entity !== committed.hq_entity) tasks.push(updateHqAccountEntity(id, draft.hq_entity));
        if (draft.description !== committed.description) {
          tasks.push(updateHqAccountDescription(id, draft.description));
        }
        if (draft.status !== committed.status) tasks.push(updateHqAccountStatus(id, draft.status));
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
      <td className="py-2 pr-4 font-medium">{account_id}</td>
      <td className="py-2 pr-4">
        <input
          type="text"
          list={`hq-entities-acct-${id}`}
          value={draft.hq_entity}
          placeholder="e.g. Northwind Studios Thailand"
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, hq_entity: e.target.value }))}
          className="w-40 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
        <datalist id={`hq-entities-acct-${id}`}>
          {hqEntities.map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
      </td>
      <td className="py-2 pr-4">
        <input
          type="text"
          value={draft.description}
          placeholder="e.g. Example Bank — Current Account"
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
          className="w-64 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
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
            if (confirm(`Remove HQ account ${account_id}?`)) {
              startTransition(() => deleteHqAccount(id));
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
