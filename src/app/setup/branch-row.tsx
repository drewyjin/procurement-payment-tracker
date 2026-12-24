"use client";

import { useState, useTransition } from "react";
import {
  updateBranchStatus,
  updateOfficialBranchCode,
  updateBranchIbv,
  updateBranchCountry,
  updateBranchHqEntity,
  updateBranchDriveLink,
  deleteBranch,
} from "./actions";
import NumberInput from "@/app/number-input";
import SaveCancel from "./save-cancel";

type Draft = {
  country: string;
  hq_entity: string;
  status: string;
  ibv: string;
  official_branch_code: string;
  drive_folder_link: string;
};

export default function BranchRow({
  id,
  branch_id,
  branch_name,
  country,
  owning_entity,
  status,
  official_branch_code,
  local_currency,
  ibv,
  hq_entity,
  drive_folder_link,
  isAdmin,
  countries,
  hqEntities,
}: {
  id: string;
  branch_id: string;
  branch_name: string;
  country: string;
  owning_entity: string;
  status: string;
  official_branch_code: string | null;
  local_currency: string | null;
  ibv: number | null;
  hq_entity: string | null;
  drive_folder_link: string | null;
  isAdmin: boolean;
  countries: string[];
  hqEntities: string[];
}) {
  const [isPending, startTransition] = useTransition();

  const asDraft = (): Draft => ({
    country,
    hq_entity: hq_entity ?? "",
    status,
    ibv: ibv != null ? String(ibv) : "",
    official_branch_code: official_branch_code ?? "",
    drive_folder_link: drive_folder_link ?? "",
  });
  const [committed, setCommitted] = useState<Draft>(asDraft);
  const [draft, setDraft] = useState<Draft>(committed);

  const dirty =
    draft.country !== committed.country ||
    draft.hq_entity !== committed.hq_entity ||
    draft.status !== committed.status ||
    draft.ibv !== committed.ibv ||
    draft.official_branch_code !== committed.official_branch_code ||
    draft.drive_folder_link !== committed.drive_folder_link;

  const handleSave = () => {
    startTransition(async () => {
      try {
        const tasks: Promise<unknown>[] = [];
        if (draft.country !== committed.country) tasks.push(updateBranchCountry(id, draft.country));
        if (draft.hq_entity !== committed.hq_entity) tasks.push(updateBranchHqEntity(id, draft.hq_entity));
        if (draft.status !== committed.status) tasks.push(updateBranchStatus(id, draft.status));
        if (draft.ibv !== committed.ibv) {
          tasks.push(updateBranchIbv(id, draft.ibv ? Number(draft.ibv) : null));
        }
        if (draft.official_branch_code !== committed.official_branch_code) {
          tasks.push(updateOfficialBranchCode(id, draft.official_branch_code));
        }
        if (isAdmin && draft.drive_folder_link !== committed.drive_folder_link) {
          tasks.push(updateBranchDriveLink(id, draft.drive_folder_link));
        }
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
      <td className="py-2 pr-4">{branch_id}</td>
      <td className="py-2 pr-4">{branch_name}</td>
      <td className="py-2 pr-4">
        <select
          value={countries.includes(draft.country) ? draft.country : ""}
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}
          className="rounded border border-black/20 bg-white px-2 py-1 text-black"
        >
          {!countries.includes(draft.country) && (
            <option value="" disabled>
              {draft.country} (not in threshold list)
            </option>
          )}
          {countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-4">{owning_entity}</td>
      <td className="py-2 pr-4">
        <input
          type="text"
          list={`hq-entities-${id}`}
          value={draft.hq_entity}
          placeholder="e.g. Northwind Studios Thailand"
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, hq_entity: e.target.value }))}
          className="w-40 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
        <datalist id={`hq-entities-${id}`}>
          {hqEntities.map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
      </td>
      <td className="py-2 pr-4">
        <select
          value={draft.status}
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}
          className="rounded border border-black/20 bg-white px-2 py-1 text-black"
        >
          <option value="Active">Active</option>
          <option value="Opening">Opening</option>
          <option value="Closed">Closed</option>
        </select>
      </td>
      <td className="py-2 pr-4 text-gray-600" title="Follows Country — change Country to change this">
        {local_currency ?? "—"}
      </td>
      <td className="py-2 pr-4">
        <NumberInput
          step="0.01"
          value={draft.ibv}
          placeholder="Not set"
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, ibv: e.target.value }))}
          className="w-28 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
      </td>
      <td className="py-2 pr-4">
        <input
          type="text"
          value={draft.official_branch_code}
          placeholder="Not yet assigned"
          disabled={isPending}
          onChange={(e) => setDraft((d) => ({ ...d, official_branch_code: e.target.value }))}
          className="w-32 rounded border border-black/20 bg-white px-2 py-1 text-black"
        />
      </td>
      {isAdmin && (
        <td className="py-2 pr-4">
          <input
            type="text"
            value={draft.drive_folder_link}
            placeholder="Paste Drive folder link"
            disabled={isPending}
            onChange={(e) => setDraft((d) => ({ ...d, drive_folder_link: e.target.value }))}
            className="w-48 rounded border border-black/20 bg-white px-2 py-1 text-black"
          />
        </td>
      )}
      <td className="py-2 text-right whitespace-nowrap">
        <SaveCancel dirty={dirty} isPending={isPending} onSave={handleSave} onCancel={handleCancel} />
        <button
          disabled={isPending}
          onClick={() => {
            if (confirm(`Remove branch ${branch_name}?`)) {
              startTransition(() => deleteBranch(id));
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
