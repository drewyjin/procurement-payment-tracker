"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { computeReimbursement, isForeign, type FundingSource } from "@/lib/reimbursement";
import { notifySubmitted, formatMoney } from "@/lib/notifications";
import { mirrorDocumentToDrive } from "@/lib/drive";

export async function createPayment(formData: FormData) {
  const { email, role } = await getCurrentUserRole();
  if (!email || !role) throw new Error("You must be signed in with an assigned role.");

  const supabase = await createClient();

  const branchId = String(formData.get("branch_id") ?? "");
  const fundingSource = String(formData.get("funding_source") ?? "") as FundingSource;
  const amount = Number(formData.get("amount") ?? 0);
  const physicalAsset = formData.get("physical_asset") === "on";
  const currency = String(formData.get("currency") ?? "").trim();

  if (!branchId || !fundingSource || !amount || !currency) {
    throw new Error("Branch, funding source, amount and currency are required.");
  }

  const files = formData.getAll("documents").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) {
    throw new Error("At least one document (quotation, invoice, or receipt) must be attached before a payment can be submitted.");
  }

  // Look up the branch (for its code and country).
  const { data: branch, error: branchErr } = await supabase
    .from("branches")
    .select("id, branch_id, branch_name, country, local_currency, drive_folder_link")
    .eq("id", branchId)
    .single();
  if (branchErr || !branch) throw new Error("Branch not found.");

  // Allocate the next per-branch sequence number atomically.
  const { data: seq, error: seqErr } = await supabase.rpc("allocate_payment_seq", {
    p_branch: branch.id,
  });
  if (seqErr || seq == null) throw new Error("Could not assign a payment number.");

  const paymentId = `${branch.branch_id}-${String(seq).padStart(3, "0")}`;

  // Is this invoiced in a currency other than the branch's local currency?
  const foreign = isForeign(currency, branch.local_currency);

  // Reimbursement. The basis is always known; but for a foreign payment
  // the amount owed can't be known until it's paid at the bank's rate, so it stays
  // pending (0) until the Accountant enters the actual local amount.
  const reimb = computeReimbursement(fundingSource, amount, physicalAsset);
  const individualName = String(formData.get("individual_name") ?? "").trim() || null;
  const hqAccount = String(formData.get("hq_funding_account") ?? "").trim() || null;
  const paymentMethod = String(formData.get("payment_method") ?? "bank_transfer");
  const companyCard = String(formData.get("company_card") ?? "").trim() || null;
  const owedTo =
    fundingSource === "individual" ? individualName : fundingSource === "hq_entity" ? hqAccount : null;
  const payee = String(formData.get("payee") ?? "").trim();
  const itemDescription = String(formData.get("item_description") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (paymentMethod === "individual_account" && !notes) {
    throw new Error(
      "The individual's bank account (or e-wallet) details are required in Notes/Remarks, so the Accountant knows where to send the reimbursement.",
    );
  }

  // FD approval by country threshold — only meaningful in the branch's own
  // currency, so it's deferred to payment time for foreign payments.
  const { data: allThresholds } = await supabase
    .from("fd_thresholds")
    .select("country, threshold_amount");
  const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();
  const threshold = allThresholds?.find((t) => norm(t.country) === norm(branch.country));
  const overThreshold = !foreign && threshold ? amount >= Number(threshold.threshold_amount) : false;

  // Self-origination guard: the Accountant can execute payments, so
  // anything they submit always goes to the FD, whatever the amount.
  const selfOriginated = role === "accountant";
  const needsFd = overThreshold || selfOriginated;
  const fdReason = [overThreshold && "Threshold", selfOriginated && "Self-Origination"].filter(Boolean).join(", ") || null;

  // Optional rough conversion estimate, for the budget dashboard only (never
  // FD-threshold or reimbursement math).
  const estimatedLocalRaw = formData.get("estimated_local_amount");
  const estimatedLocalAmount =
    foreign && estimatedLocalRaw ? Number(estimatedLocalRaw) || null : null;

  const { data: payment, error: insertErr } = await supabase
    .from("payments")
    .insert({
      payment_id: paymentId,
      branch_id: branch.id,
      seq,
      funding_source: fundingSource,
      individual_name: fundingSource === "individual" ? individualName : null,
      hq_funding_account: fundingSource === "hq_entity" ? hqAccount : null,
      physical_asset: fundingSource === "hq_entity" ? physicalAsset : null,
      payment_method: paymentMethod,
      company_card: paymentMethod === "company_card" ? companyCard : null,
      payee,
      category: String(formData.get("category") ?? "").trim(),
      item_description: itemDescription,
      amount,
      currency,
      local_currency: branch.local_currency ?? null,
      estimated_local_amount: estimatedLocalAmount,
      reimbursement_basis: reimb.basis,
      reimbursement_amount: foreign ? 0 : reimb.amount,
      owed_to: owedTo,
      requires_fd_approval: needsFd,
      fd_approval_reason: fdReason,
      payment_status: needsFd ? "pending_fd_approval" : "pending_payment",
      notes,
      submitted_by: email,
    })
    .select("id, payment_id")
    .single();
  if (insertErr || !payment) throw new Error(insertErr?.message ?? "Could not save the payment.");

  // Upload attached documents (presence already validated above). The app's
  // own storage is the source of truth; Drive is a best-effort mirror on top.
  let driveFolderId: string | null = null;
  for (const file of files) {
    const path = `${payment.id}/${Date.now()}-${file.name}`;
    const { error: upErr } = await supabase.storage.from("payment-documents").upload(path, file);
    if (!upErr) {
      await supabase.from("payment_documents").insert({
        payment_id: payment.id,
        document_type: String(formData.get("document_type") ?? "Quotation"),
        file_path: path,
        uploaded_by: email,
      });

      if (branch.drive_folder_link) {
        driveFolderId = await mirrorDocumentToDrive({
          branchDriveLink: branch.drive_folder_link,
          existingSubfolderId: driveFolderId,
          paymentCode: payment.payment_id,
          paymentDescription: itemDescription ?? "",
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          buffer: Buffer.from(await file.arrayBuffer()),
        });
      }
    }
  }
  if (driveFolderId) {
    await supabase.from("payments").update({ drive_folder_id: driveFolderId }).eq("id", payment.id);
  }

  // Audit trail: record creation.
  await supabase.from("audit_log").insert({
    payment_id: payment.id,
    changed_by: email,
    field_changed: "created",
    old_value: null,
    new_value: payment.payment_id,
  });

  await notifySubmitted({
    paymentUuid: payment.id,
    paymentCode: payment.payment_id,
    payee,
    amount: formatMoney(amount, currency),
    branchName: branch.branch_name,
    submitterEmail: email,
    overThreshold: needsFd,
  });

  redirect(`/payments/branch/${branchId}`);
}
