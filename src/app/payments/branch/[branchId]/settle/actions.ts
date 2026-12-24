"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole, type Role } from "@/lib/supabase/roles";

const MONEY_ROLES: Role[] = ["accountant", "finance_director", "admin"];

export async function createSettlement(formData: FormData) {
  const { email, role } = await getCurrentUserRole();
  if (!email || !role || !MONEY_ROLES.includes(role)) {
    throw new Error("Your role is not allowed to record a settlement.");
  }

  const supabase = await createClient();

  const branchId = String(formData.get("branch_id") ?? "");
  const paidTo = String(formData.get("paid_to") ?? "").trim();
  const payeeType = String(formData.get("payee_type") ?? "");
  const date = String(formData.get("date") ?? "");
  const paymentIds = formData.getAll("payment_ids").map((v) => String(v));

  if (!branchId || !paidTo || !payeeType || !date || paymentIds.length === 0) {
    throw new Error("Pick at least one payment to clear.");
  }

  const { data: branch, error: branchErr } = await supabase
    .from("branches")
    .select("id, branch_id, local_currency, owning_entity, owning_entity_full_name")
    .eq("id", branchId)
    .single();
  if (branchErr || !branch) throw new Error("Branch not found.");

  // Re-fetch and re-validate the selected payments server-side -- never trust
  // a client-submitted amount for money that's about to be recorded as paid.
  const { data: payments, error: paymentsErr } = await supabase
    .from("payments")
    .select("id, payment_id, branch_id, reimbursement_amount, reimbursement_status, reimbursement_basis, funding_source, individual_name, hq_funding_account, payment_status")
    .in("id", paymentIds);
  if (paymentsErr || !payments) throw new Error("Could not load the selected payments.");

  for (const p of payments) {
    if (p.branch_id !== branchId) throw new Error("A selected payment doesn't belong to this branch.");
    if (p.reimbursement_status === "reimbursed") throw new Error(`${p.payment_id} has already been reimbursed.`);
    if (!["paid", "complete"].includes(p.payment_status)) throw new Error(`${p.payment_id} hasn't been paid yet.`);
    const key = payeeType === "individual" ? p.individual_name : p.hq_funding_account;
    if (key !== paidTo) throw new Error(`${p.payment_id} doesn't belong to ${paidTo}.`);
  }

  const amount = payments.reduce((sum, p) => sum + Number(p.reimbursement_amount), 0);
  const owningEntityName = branch.owning_entity_full_name || branch.owning_entity;

  // Upload the optional proof first: settlements can't be edited once recorded,
  // so the link has to be there from the start.
  const settlementId = crypto.randomUUID();
  let proofPath: string | null = null;
  const proofFile = formData.get("proof") as File | null;
  if (proofFile && proofFile.size > 0) {
    proofPath = `settlements/${settlementId}/${Date.now()}-${proofFile.name}`;
    const { error: upErr } = await supabase.storage.from("payment-documents").upload(proofPath, proofFile);
    if (upErr) throw new Error("The proof of payment couldn't be uploaded, so nothing was recorded. Please try again.");
  }

  const { data: seq, error: seqErr } = await supabase.rpc("allocate_settlement_seq", { p_branch: branch.id });
  if (seqErr || seq == null) throw new Error("Could not assign a settlement number.");

  const settlementNo = `${branch.branch_id}-SETL-${String(seq).padStart(3, "0")}`;

  const { data: settlement, error: insertErr } = await supabase
    .from("settlements")
    .insert({
      id: settlementId,
      settlement_no: settlementNo,
      branch_id: branch.id,
      seq,
      date,
      paid_by: owningEntityName,
      paid_to: paidTo,
      payee_type: payeeType,
      amount,
      currency: branch.local_currency ?? "",
      proof_file_path: proofPath,
      recorded_by: email,
    })
    .select("id, settlement_no")
    .single();
  if (insertErr || !settlement) throw new Error(insertErr?.message ?? "Could not save the settlement.");

  const { error: linkErr } = await supabase.from("settlement_payments").insert(
    payments.map((p) => ({ settlement_id: settlement.id, payment_id: p.id })),
  );
  if (linkErr) throw new Error(linkErr.message);

  const nowIso = new Date(date).toISOString();
  for (const p of payments) {
    const { error: updateErr } = await supabase
      .from("payments")
      .update({ reimbursement_status: "reimbursed", reimbursement_date: nowIso })
      .eq("id", p.id);
    if (updateErr) throw new Error(updateErr.message);
    await supabase.from("audit_log").insert({
      payment_id: p.id,
      changed_by: email,
      field_changed: "reimbursement status",
      old_value: "not_yet",
      new_value: `reimbursed (${settlement.settlement_no})`,
    });
  }

  redirect(`/payments/branch/${branchId}`);
}
