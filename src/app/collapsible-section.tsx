"use client";

import { useState, type ReactNode } from "react";

// A summary line is always visible; the detail table only renders once
// opened, so the payment list below sits closer to the top of the page.
export default function CollapsibleSection({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="mb-6 rounded-xl border border-black/10 text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 p-5 text-left"
      >
        <div className="flex items-center gap-3">
          <span className="font-medium">{title}</span>
          {!open && summary && <span className="text-gray-500">{summary}</span>}
        </div>
        <span className="text-xs text-gray-400">{open ? "▾ Hide" : "▸ Show"}</span>
      </button>

      {open && <div className="px-5 pb-5">{children}</div>}
    </section>
  );
}
