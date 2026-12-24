"use client";

import { useMemo, useState } from "react";

// Shared filtering logic behind every Excel-style column filter in the app:
// given rows and a way to read each column's display value off a row, tracks
// which values are ticked per column and returns only the rows that match
// every active filter (AND across columns, same as Excel).
export function useColumnFilters<Row, ColumnKey extends string>(
  rows: Row[],
  columnKeys: ColumnKey[],
  getValue: (row: Row, key: ColumnKey) => string,
) {
  const [filters, setFilters] = useState<Partial<Record<ColumnKey, Set<string> | null>>>({});

  const distinctValues = useMemo(() => {
    const map = new Map<ColumnKey, string[]>();
    for (const key of columnKeys) {
      map.set(key, [...new Set(rows.map((r) => getValue(r, key)))].sort());
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const filteredRows = useMemo(
    () =>
      rows.filter((r) =>
        columnKeys.every((key) => {
          const active = filters[key];
          if (!active) return true;
          return active.has(getValue(r, key));
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, filters],
  );

  return { filters, setFilters, distinctValues, filteredRows };
}
