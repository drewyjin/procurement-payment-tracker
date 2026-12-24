"use client";

import { useState, useTransition } from "react";

// Wraps a Setup "Add X" form so a thrown error (e.g. a duplicate Branch ID
// hitting a unique constraint) shows as a readable inline message instead of
// Next.js's raw crash overlay. Only for actions that don't redirect --
// createPayment/createSettlement etc. call redirect() internally, which
// relies on being able to propagate up uncaught, so those stay as plain
// server-action forms.
export default function SafeForm({
  action,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  className?: string;
  children: React.ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      try {
        await action(formData);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    });
  };

  return (
    <div>
      <form action={handleSubmit} className={className} aria-busy={isPending}>
        {children}
      </form>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
