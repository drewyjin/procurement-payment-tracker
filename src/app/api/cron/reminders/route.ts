import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyReminder, formatMoney } from "@/lib/notifications";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

// Called once a day by Vercel Cron (see vercel.json). Every payment still
// sitting in a non-final status gets a reminder every 3 days -- to whoever
// currently needs to act (FD if not yet approved, Accountant once cleared)
// plus the original submitter -- until it's Paid, Rejected, or Cancelled.
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { data: payments, error } = await supabase
    .from("payments")
    .select(
      "id, payment_id, payee, amount, currency, submitted_by, created_at, last_reminder_at, requires_fd_approval, fd_approved, branches(branch_name)",
    )
    .in("payment_status", ["pending_fd_approval", "pending_payment"]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const now = Date.now();
  let remindedCount = 0;

  for (const p of payments ?? []) {
    const lastCheckpoint = new Date(p.last_reminder_at ?? p.created_at).getTime();
    if (now - lastCheckpoint < THREE_DAYS_MS) continue;

    const blockedRole = p.requires_fd_approval && p.fd_approved !== "yes" ? "finance_director" : "accountant";
    const daysWaiting = Math.floor((now - new Date(p.created_at).getTime()) / (24 * 60 * 60 * 1000));
    const branchRow = Array.isArray(p.branches) ? p.branches[0] : p.branches;

    await notifyReminder({
      paymentUuid: p.id,
      paymentCode: p.payment_id,
      payee: p.payee,
      amount: formatMoney(p.amount, p.currency),
      branchName: branchRow?.branch_name ?? "—",
      submitterEmail: p.submitted_by,
      blockedRole,
      daysWaiting,
      supabaseClient: supabase,
    });

    await supabase.from("payments").update({ last_reminder_at: new Date().toISOString() }).eq("id", p.id);
    remindedCount++;
  }

  return NextResponse.json({ checked: payments?.length ?? 0, reminded: remindedCount });
}
