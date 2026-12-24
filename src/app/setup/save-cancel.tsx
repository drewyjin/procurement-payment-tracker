"use client";

// Shown next to Remove on a Setup row whenever it has unsaved edits, so a
// change only ever takes effect on a conscious click -- not a stray blur,
// tab-away, or dropdown change.
export default function SaveCancel({
  dirty,
  isPending,
  onSave,
  onCancel,
}: {
  dirty: boolean;
  isPending: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  if (!dirty) return null;
  return (
    <span className="mr-3 inline-flex gap-2">
      <button
        type="button"
        disabled={isPending}
        onClick={onSave}
        className="rounded bg-black px-2 py-1 text-xs text-white"
      >
        Save
      </button>
      <button
        type="button"
        disabled={isPending}
        onClick={onCancel}
        className="text-xs text-gray-500 hover:underline"
      >
        Cancel
      </button>
    </span>
  );
}
