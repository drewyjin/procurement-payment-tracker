import type { Role } from "@/lib/supabase/roles";

// Self-origination guard: whoever submitted a payment can't also be
// the one who marks it paid. Exceptions: Admin (all-access by design) and the
// Finance Director, who may approve and/or pay any payment, own ones included
// (the audit log is the control there, not prevention).
export function blockedFromPayingOwn(
  role: Role | null,
  email: string | null,
  payment: { submitted_by: string | null },
): boolean {
  if (role === "admin" || role === "finance_director") return false;
  return !!email && payment.submitted_by === email;
}
