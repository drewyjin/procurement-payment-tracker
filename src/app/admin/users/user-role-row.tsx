"use client";

import { useTransition } from "react";
import { updateUserRole, deleteUserRole } from "./actions";
import type { Role } from "@/lib/supabase/roles";

type RoleOption = { value: string; label: string };

export default function UserRoleRow({
  id,
  email,
  role,
  roles,
}: {
  id: string;
  email: string;
  role: Role;
  roles: RoleOption[];
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <tr className="border-b border-black/5">
      <td className="py-2">{email}</td>
      <td className="py-2">
        <select
          defaultValue={role}
          disabled={isPending}
          onChange={(e) => startTransition(() => updateUserRole(id, e.target.value as Role))}
          className="rounded border border-black/20 px-2 py-1"
        >
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 text-right">
        <button
          disabled={isPending}
          onClick={() => {
            if (confirm(`Remove ${email}'s access?`)) {
              startTransition(() => deleteUserRole(id));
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
