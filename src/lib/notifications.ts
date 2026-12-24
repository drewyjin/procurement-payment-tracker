import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import type { Role } from "@/lib/supabase/roles";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

const FOOTER =
  '<p style="color:#888;font-size:12px;margin-top:24px;">This is an automated notification from the Procurement Tracker — please do not reply to this email.</p>';

function wrap(bodyHtml: string) {
  return `<div style="font-family:sans-serif;font-size:14px;color:#111;">${bodyHtml}${FOOTER}</div>`;
}

function paymentLink(paymentUuid: string) {
  return `${APP_URL}/payments/${paymentUuid}`;
}

export function formatMoney(amount: number, currency: string) {
  return `${currency} ${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function emailsForRole(role: Role, supabaseClient?: SupabaseClient): Promise<string[]> {
  const supabase = supabaseClient ?? (await createClient());
  // Direct table reads are RLS-restricted to "your own row" for non-admins --
  // this security-definer function returns just the emails for one role,
  // regardless of who's signed in and triggering the notification. An
  // explicit client (e.g. the admin client, for the session-less cron route)
  // can be passed in when there's no signed-in user for the default one.
  const { data } = await supabase.rpc("emails_for_role", { p_role: role });
  return (data ?? []).filter(Boolean);
}

type PaymentSummary = {
  paymentUuid: string;
  paymentCode: string;
  payee: string;
  amount: string;
  branchName: string;
};

function describe(p: PaymentSummary) {
  return `<b>${p.paymentCode}</b> (${p.payee}, ${p.amount}, ${p.branchName})`;
}

export async function notifySubmitted(
  p: PaymentSummary & { submitterEmail: string; overThreshold: boolean },
) {
  const link = paymentLink(p.paymentUuid);
  const nextRole: Role = p.overThreshold ? "finance_director" : "accountant";
  const nextLabel = p.overThreshold ? "Finance Director" : "Accountant";

  await sendEmail({
    to: p.submitterEmail,
    subject: `Submitted: ${p.paymentCode} — sent to ${nextLabel}`,
    html: wrap(
      `<p>Your payment ${describe(p)} has been sent to the ${nextLabel} ${p.overThreshold ? "for approval" : "to process"}.</p><p><a href="${link}">View payment</a></p>`,
    ),
  });

  await sendEmail({
    to: await emailsForRole(nextRole),
    subject: `Action needed: ${p.paymentCode}${p.overThreshold ? " — needs your approval" : ""}`,
    html: wrap(`<p>${describe(p)} needs your ${p.overThreshold ? "approval" : "action"}.</p><p><a href="${link}">Open payment</a></p>`),
  });
}

export async function notifyApproved(p: PaymentSummary & { approverEmail: string }) {
  const link = paymentLink(p.paymentUuid);

  await sendEmail({
    to: p.approverEmail,
    subject: `You approved ${p.paymentCode}`,
    html: wrap(`<p>You approved ${describe(p)}. It's now with the Accountant to pay.</p><p><a href="${link}">View payment</a></p>`),
  });

  await sendEmail({
    to: await emailsForRole("accountant"),
    subject: `Cleared to pay: ${p.paymentCode}`,
    html: wrap(`<p>${describe(p)} has been approved and is cleared to pay.</p><p><a href="${link}">Open payment</a></p>`),
  });
}

export async function notifyRejected(
  p: PaymentSummary & { rejecterEmail: string; submitterEmail: string; reason: string },
) {
  const link = paymentLink(p.paymentUuid);

  await sendEmail({
    to: p.rejecterEmail,
    subject: `You rejected ${p.paymentCode}`,
    html: wrap(`<p>You rejected ${describe(p)}.</p><p><a href="${link}">View payment</a></p>`),
  });

  await sendEmail({
    to: p.submitterEmail,
    subject: `Rejected: ${p.paymentCode}`,
    html: wrap(
      `<p>${describe(p)} was rejected.${p.reason ? ` Reason: ${p.reason}` : ""}</p><p><a href="${link}">View payment</a></p>`,
    ),
  });
}

export async function notifyReminder(
  p: PaymentSummary & {
    submitterEmail: string;
    blockedRole: "finance_director" | "accountant";
    daysWaiting: number;
    supabaseClient?: SupabaseClient;
  },
) {
  const link = paymentLink(p.paymentUuid);
  const roleLabel = p.blockedRole === "finance_director" ? "Finance Director" : "Accountant";
  const actionWord = p.blockedRole === "finance_director" ? "approval" : "payment";

  // One combined email, not the usual actor+next pair -- a reminder isn't
  // triggered by anyone's action, it's a nudge to everyone still involved.
  const recipients = [...(await emailsForRole(p.blockedRole, p.supabaseClient)), p.submitterEmail];
  await sendEmail({
    to: recipients,
    subject: `Reminder: ${p.paymentCode} still awaiting ${actionWord} (${p.daysWaiting} days)`,
    html: wrap(
      `<p>${describe(p)} has been waiting ${p.daysWaiting} days for ${roleLabel} ${actionWord}.</p><p><a href="${link}">Open payment</a></p>`,
    ),
  });
}

export async function notifyPaid(p: PaymentSummary & { payerEmail: string; submitterEmail: string }) {
  const link = paymentLink(p.paymentUuid);

  await sendEmail({
    to: p.payerEmail,
    subject: `Marked as paid: ${p.paymentCode}`,
    html: wrap(`<p>You marked ${describe(p)} as paid.</p><p><a href="${link}">View payment</a></p>`),
  });

  await sendEmail({
    to: p.submitterEmail,
    subject: `Paid: ${p.paymentCode}`,
    html: wrap(`<p>Your payment ${describe(p)} has been paid.</p><p><a href="${link}">View payment</a></p>`),
  });
}
