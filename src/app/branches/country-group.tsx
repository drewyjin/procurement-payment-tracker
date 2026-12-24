"use client";

import { useState, type ReactNode } from "react";

// Resets to expanded on every page load -- collapsing is just a way to
// declutter while you're looking at the page, not a saved preference.
export default function CountryGroup({ country, children }: { country: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);

  return (
    <section className="mb-6">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mb-3 flex items-center gap-2 text-left"
      >
        <span className="text-xs text-gray-400">{open ? "▾" : "▸"}</span>
        <h2 className="text-sm font-semibold text-gray-700">{country}</h2>
      </button>

      {open && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>}
    </section>
  );
}
