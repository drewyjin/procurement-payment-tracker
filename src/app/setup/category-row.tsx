"use client";

import { useTransition } from "react";
import { deleteCategory } from "./actions";

export default function CategoryRow({ id, name }: { id: string; name: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <li className="flex items-center justify-between border-b border-black/5 py-2">
      <span>{name}</span>
      <button
        disabled={isPending}
        onClick={() => {
          if (confirm(`Remove category "${name}"?`)) {
            startTransition(() => deleteCategory(id));
          }
        }}
        className="text-sm text-red-600 hover:underline"
      >
        Remove
      </button>
    </li>
  );
}
