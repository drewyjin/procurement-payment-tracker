"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole, type Role } from "@/lib/supabase/roles";
import { computeReimbursement, type FundingSource } from "@/lib/reimbursement";
import { notifyApproved, notifyRejected, notifyPaid, formatMoney } from "@/lib/notifications";
import { mirrorDocumentToDrive } from "@/lib/drive";
import { blockedFromPayingOwn } from "@/lib/self-origination";

async function load(paymentId: string) {
  const { email, role } = await getCurrentUserRole();
  if (!email || !role) throw new Error("You must be signed in with a role.");
  const supabase = await createClient();
  const { data: payment, error } = await supabase
    .from("payments")
    .select("*, branches(branch_name, drive_folder_link)")
    .eq("id", paymentId)
    .single();
  if (error || !payment) throw new Error("Payment not found.");
  return { email, role, supabase, payment };
}

function summary(payment: { id: string; payment_id: string; payee: string; amount: number; currency: string; branches: { branch_name: string } | null }) {
  return {
    paymentUuid: payment.id,
    paymentCode: payment.payment_id,
    payee: payment.payee,
    amount: formatMoney(payment.amount, payment.currency),
    branchName: payment.branches?.branch_name ?? "—",
  };
}

// The database refuses changes that break the rules. Stop there, so nothing is
// logged or emailed about a change that didn't happen.
function orThrow({ error }: { error: { message: string } | null }) {
  if (error) throw new Error(error.message);
}

function requireRole(role: Role, allowed: Role[], action: string) {
  if (!allowed.includes(role)) {
    throw new Error(`Your role (${role}) is not allowed to ${action}.`);
  }
}

export async function approvePayment(paymentId: string) {
  const { email, role, supabase, payment } = await load(paymentId);
  requireRole(role, ["finance_director", "admin"], "approve payments");

  orThrow(
    await supabase
      .from("payments")
      .update({
        fd_approved: "yes",
        fd_approved_by: email,
        fd_approval_date: new Date().toISOString(),
        payment_status: "pending_payment",
      })
      .eq("id", paymentId),
  );

  await supabase.from("audit_log").insert({
    payment_id: paymentId,
    changed_by: email,
    field_changed: "FD approval",
    old_value: payment.fd_approved,
    new_value: "yes (approved)",
  });

  await notifyApproved({ ...summary(payment), approverEmail: email });

  revalidatePath(`/payments/${paymentId}`);
}

export async function rejectPayment(paymentId: string, reason: string) {
  const { email, role, supabase, payment } = await load(paymentId);
  requireRole(role, ["finance_director", "admin"], "reject payments");

  orThrow(
    await supabase
      .from("payments")
      .update({
        fd_approved: "no",
        fd_approved_by: email,
        fd_approval_date: new Date().toISOString(),
        rejection_reason: reason || null,
        payment_status: "rejected",
      })
      .eq("id", paymentId),
  );

  await supabase.from("audit_log").insert({
    payment_id: paymentId,
    changed_by: email,
    field_changed: "FD approval",
    old_value: payment.fd_approved,
    new_value: `rejected${reason ? ` — ${reason}` : ""}`,
  });

  await notifyRejected({
    ...summary(payment),
    rejecterEmail: email,
    submitterEmail: payment.submitted_by,
    reason,
  });

  revalidatePath(`/payments/${paymentId}`);
}

const FINAL_STATUSES = ["paid", "rejected", "cancelled"];

export async function cancelPayment(paymentId: string, reason: string) {
  const { email, supabase, payment } = await load(paymentId);

  if (FINAL_STATUSES.includes(payment.payment_status)) {
    throw new Error("This payment is already finalised and can't be cancelled.");
  }

  // A wrong entry is marked Cancelled, never deleted -- the Payment
  // ID is never reused, and the record (with its reason) stays as the answer
  // to "what happened to this one?".
  orThrow(
    await supabase
      .from("payments")
      .update({ payment_status: "cancelled" })
      .eq("id", paymentId),
  );

  await supabase.from("audit_log").insert({
    payment_id: paymentId,
    changed_by: email,
    field_changed: "payment status",
    old_value: payment.payment_status,
    new_value: `cancelled${reason ? ` — ${reason}` : ""}`,
  });

  revalidatePath(`/payments/${paymentId}`);
}

export async function addDocument(formData: FormData) {
  const paymentId = String(formData.get("payment_id") ?? "");
  const { email, supabase, payment } = await load(paymentId);

  const docType = String(formData.get("document_type") ?? "Invoice");
  const files = formData
    .getAll("documents")
    .filter((f): f is File => f instanceof File && f.size > 0);

  let driveFolderId: string | null = payment.drive_folder_id;
  for (const file of files) {
    const path = `${paymentId}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("payment-documents").upload(path, file);
    if (!error) {
      await supabase.from("payment_documents").insert({
        payment_id: paymentId,
        document_type: docType,
        file_path: path,
        uploaded_by: email,
      });
      await supabase.from("audit_log").insert({
        payment_id: paymentId,
        changed_by: email,
        field_changed: "document added",
        old_value: null,
        new_value: `${docType}: ${file.name}`,
      });

      if (payment.branches?.drive_folder_link) {
        driveFolderId = await mirrorDocumentToDrive({
          branchDriveLink: payment.branches.drive_folder_link,
          existingSubfolderId: driveFolderId,
          paymentCode: payment.payment_id,
          paymentDescription: payment.item_description ?? "",
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          buffer: Buffer.from(await file.arrayBuffer()),
        });
      }
    }
  }
  if (driveFolderId && driveFolderId !== payment.drive_folder_id) {
    await supabase.from("payments").update({ drive_folder_id: driveFolderId }).eq("id", paymentId);
  }

  revalidatePath(`/payments/${paymentId}`);
}

export async function updateEstimatedLocalAmount(paymentId: string, value: number | null) {
  const { email, supabase, payment } = await load(paymentId);

  if (["paid", "rejected", "cancelled"].includes(payment.payment_status)) {
    throw new Error("This payment is already finalised — the estimate no longer applies.");
  }

  orThrow(
    await supabase
      .from("payments")
      .update({ estimated_local_amount: value })
      .eq("id", paymentId),
  );

  await supabase.from("audit_log").insert({
    payment_id: paymentId,
    changed_by: email,
    field_changed: "estimated local amount",
    old_value: payment.estimated_local_amount != null ? String(payment.estimated_local_amount) : null,
    new_value: value != null ? String(value) : null,
  });

  revalidatePath(`/payments/${paymentId}`);
}

export async function markPaid(paymentId: string, localAmount?: number) {
  const { email, role, supabase, payment } = await load(paymentId);
  requireRole(role, ["accountant", "finance_director", "admin"], "mark payments paid");
  if (blockedFromPayingOwn(role, email, payment)) {
    throw new Error("You submitted this payment, so someone else has to mark it paid.");
  }

  const isFdOrAdmin = role === "finance_director" || role === "admin";
  const foreign = !!payment.local_currency && payment.currency !== payment.local_currency;

  // The effective local-currency cost. For a same-currency payment it's just the
  // amount; for a foreign payment the Accountant enters the actual bank-settled amount now.
  let effectiveLocal = Number(payment.amount);
  if (foreign) {
    if (!localAmount || localAmount <= 0) {
      throw new Error(`Enter the actual ${payment.local_currency} amount paid.`);
    }
    effectiveLocal = localAmount;
  }

  // Whether FD sign-off is needed. For foreign payments the threshold couldn't be
  // judged until now — re-check it against the actual local amount.
  let needsApproval = payment.requires_fd_approval && payment.fd_approved !== "yes";
  let approvalReason = payment.fd_approval_reason as string | null;
  if (foreign && payment.fd_approved !== "yes") {
    const { data: branch } = await supabase
      .from("branches")
      .select("country")
      .eq("id", payment.branch_id)
      .single();
    const { data: allThresholds } = await supabase
      .from("fd_thresholds")
      .select("country, threshold_amount");
    const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();
    const threshold = allThresholds?.find((t) => norm(t.country) === norm(branch?.country));
    if (threshold && effectiveLocal >= Number(threshold.threshold_amount)) {
      needsApproval = true;
      approvalReason = "Threshold (at payment)";
    }
  }

  // The Accountant cannot pay something that needs FD sign-off.
  if (!isFdOrAdmin && needsApproval) {
    throw new Error("This payment's local amount needs Finance Director approval before it can be paid.");
  }

  // An FD (or Admin) paying an as-yet-unapproved payment approves it in the same step.
  if (isFdOrAdmin && needsApproval) {
    orThrow(
      await supabase
        .from("payments")
        .update({
          requires_fd_approval: true,
          fd_approval_reason: approvalReason,
          fd_approved: "yes",
          fd_approved_by: email,
          fd_approval_date: new Date().toISOString(),
        })
        .eq("id", paymentId),
    );
    await supabase.from("audit_log").insert({
      payment_id: paymentId,
      changed_by: email,
      field_changed: "FD approval",
      old_value: payment.fd_approved,
      new_value: "yes (approved while disbursing)",
    });
  }

  // Finalise reimbursement from the now-known local amount.
  const reimb = computeReimbursement(
    payment.funding_source as FundingSource,
    effectiveLocal,
    !!payment.physical_asset,
  );

  orThrow(
    await supabase
      .from("payments")
      .update({
        payment_status: "paid",
        paid_by: email,
        payment_date: new Date().toISOString(),
        local_amount: foreign ? effectiveLocal : payment.local_amount,
        reimbursement_amount: reimb.amount,
      })
      .eq("id", paymentId),
  );

  if (foreign) {
    await supabase.from("audit_log").insert({
      payment_id: paymentId,
      changed_by: email,
      field_changed: "local amount paid",
      old_value: null,
      new_value: `${payment.local_currency} ${effectiveLocal.toLocaleString()}`,
    });
  }

  await supabase.from("audit_log").insert({
    payment_id: paymentId,
    changed_by: email,
    field_changed: "payment status",
    old_value: payment.payment_status,
    new_value: "paid",
  });

  await notifyPaid({
    ...summary(payment),
    payerEmail: email,
    submitterEmail: payment.submitted_by,
  });

  revalidatePath(`/payments/${paymentId}`);
}
