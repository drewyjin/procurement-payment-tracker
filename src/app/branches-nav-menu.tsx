"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export type BranchNavItem = { id: string; branchName: string; country: string };

const CLOSE_DELAY_MS = 200;

// Hover-only flyout: Branches -> country -> branch. Clicking "Branches"
// itself goes to /branches (the All Branches list) as before. Clicking a
// country does nothing -- it's just the thing you hover to reveal branches.
// Only clicking a branch navigates, straight to its Branch View.
//
// The dropdown panels sit a few pixels below/beside their trigger, and a
// mouse moving diagonally briefly crosses that gap -- which used to read as
// "left the menu" and close it before the user could reach it. Fixed two
// ways: the gap itself is now hoverable padding (not a dead margin), and
// closing is delayed slightly so a quick pass through doesn't collapse it.
export default function BranchesNavMenu({ branches }: { branches: BranchNavItem[] }) {
  const [open, setOpen] = useState(false);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setHoveredCountry(null);
    }, CLOSE_DELAY_MS);
  };

  const countries = [...new Set(branches.map((b) => b.country))];
  const byCountry = new Map<string, BranchNavItem[]>();
  for (const b of branches) {
    const list = byCountry.get(b.country) ?? [];
    list.push(b);
    byCountry.set(b.country, list);
  }

  return (
    <div
      className="relative"
      onMouseEnter={() => {
        clearCloseTimer();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
    >
      <Link href="/branches" className="text-gray-600 hover:text-black">
        Branches
      </Link>

      {open && countries.length > 0 && (
        <div className="absolute left-0 top-full z-20 pt-2">
          <div className="min-w-[11rem] rounded-lg border border-black/10 bg-white py-1 shadow-lg">
            {countries.map((country) => (
              <div key={country} className="relative" onMouseEnter={() => setHoveredCountry(country)}>
                <div className="flex cursor-default items-center justify-between px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                  {country}
                  <span className="text-xs text-gray-400">▸</span>
                </div>

                {hoveredCountry === country && (
                  <div className="absolute left-full top-0 z-20 pl-2">
                    <div className="min-w-[12rem] rounded-lg border border-black/10 bg-white py-1 shadow-lg">
                      {(byCountry.get(country) ?? []).map((b) => (
                        <Link
                          key={b.id}
                          href={`/payments/branch/${b.id}`}
                          className="block px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                        >
                          {b.branchName}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
