"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Excel-style column filter: click the funnel, see every distinct value in
// that column, tick which ones to keep. Values come from the full unfiltered
// dataset (not what's currently showing), same as Excel, so unchecking a
// value elsewhere doesn't make it disappear from this column's own list.
//
// Selections are staged locally and only handed to the parent (which does
// the actual filtering) when Apply is clicked -- so ticking/unticking boxes
// never causes the table underneath to jump around while this is open.
export default function ColumnFilterMenu({
  values,
  active,
  onChange,
}: {
  values: string[];
  active: Set<string> | null;
  onChange: (next: Set<string> | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<Set<string>>(active ?? new Set(values));

  // Rendered via a portal into <body> (see below), positioned to line up
  // under the button -- otherwise it's a child of whatever scroll wrapper
  // the table sits in, which (per the CSS spec, mixing overflow-x:auto with
  // overflow-y:visible) silently clips it vertically too once the table
  // itself is short, e.g. after filtering down to a couple of rows.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setPos({ top: rect.bottom + window.scrollY + 4, left: rect.left + window.scrollX });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node) &&
        panelRef.current &&
        !panelRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const isFiltered = active != null;
  const visibleValues = values.filter((v) => v.toLowerCase().includes(search.toLowerCase()));

  function toggleValue(v: string) {
    setPending((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }

  function apply() {
    onChange(pending.size === values.length ? null : new Set(pending));
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        onClick={() => {
          if (!open) setPending(active ?? new Set(values));
          setOpen((o) => !o);
        }}
        className={`ml-1 rounded px-1 text-xs ${isFiltered ? "text-black font-bold" : "text-gray-400"}`}
        title="Filter"
      >
        ▾
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={{ position: "absolute", top: pos.top, left: pos.left }}
            className="z-30 w-56 rounded-lg border border-black/10 bg-white p-2 text-xs font-normal normal-case text-black shadow-lg"
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search values..."
              className="mb-2 w-full rounded border border-black/20 px-2 py-1 text-xs"
            />
            <div className="mb-2 flex justify-between text-xs">
              <button type="button" className="underline" onClick={() => setPending(new Set(values))}>
                Select all
              </button>
              <button type="button" className="underline" onClick={() => setPending(new Set())}>
                Clear all
              </button>
            </div>
            {/* Fixed height, not max-height -- the scroll area stays the same
                comfortable size whether 1 value or 20 are in the list. */}
            <div className="h-72 overflow-y-auto">
              {visibleValues.map((v) => (
                <label key={v} className="flex items-center gap-2 py-1 hover:bg-gray-50">
                  <input type="checkbox" checked={pending.has(v)} onChange={() => toggleValue(v)} />
                  <span className="truncate">{v}</span>
                </label>
              ))}
              {visibleValues.length === 0 && <p className="py-1 text-gray-400">No matching values</p>}
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded bg-black py-1 text-xs text-white hover:bg-black/80"
                onClick={apply}
              >
                Apply
              </button>
              <button
                type="button"
                className="flex-1 rounded border border-black/10 py-1 text-xs hover:bg-gray-50"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
