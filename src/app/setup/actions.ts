"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole, type Role } from "@/lib/supabase/roles";

async function requireRole(allowed: Role[]) {
  const { role } = await getCurrentUserRole();
  if (!role || !allowed.includes(role)) {
    throw new Error("Your role is not allowed to do this.");
  }
}

// Translates the common, expected database error (a duplicate unique value)
// into a plain-English message. Anything else is passed through as-is.
function friendlyError(error: { code?: string; message: string }, label: string): Error {
  if (error.code === "23505") return new Error(`${label} already exists — pick a different one.`);
  return new Error(error.message);
}

// Branches & Categories: managed by Procurement and Admin (branch onboarding is
// Procurement's job). FD Thresholds stay Admin-only — they gate financial approval.
const SETUP_MANAGERS: Role[] = ["admin", "procurement"];
const ADMIN_ONLY: Role[] = ["admin"];

// --- Branches ---

// A branch's Local Currency is never entered directly -- it always follows
// its Country, looked up from FD Thresholds (the one place country->currency
// is actually configured). This is the fix for a real drift bug: Local
// Currency used to be a separate manually-typed field, so adding a new
// country to FD Thresholds (e.g. Philippines/PHP) didn't flow through to
// what branches could select as their currency.
async function currencyForCountry(supabase: Awaited<ReturnType<typeof createClient>>, country: string) {
  const { data } = await supabase
    .from("fd_thresholds")
    .select("currency")
    .eq("country", country)
    .maybeSingle();
  if (!data) throw new Error(`No FD Threshold (and therefore no currency) configured for ${country} yet.`);
  return data.currency;
}

export async function addBranch(formData: FormData) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const country = String(formData.get("country") ?? "").trim();
  const branch_id = String(formData.get("branch_id") ?? "").trim();
  const local_currency = await currencyForCountry(supabase, country);
  const { error } = await supabase.from("branches").insert({
    branch_id,
    branch_name: String(formData.get("branch_name") ?? "").trim(),
    country,
    owning_entity: String(formData.get("owning_entity") ?? "").trim(),
    owning_entity_full_name: String(formData.get("owning_entity_full_name") ?? "").trim() || null,
    hq_entity: String(formData.get("hq_entity") ?? "").trim() || null,
    status: String(formData.get("status") ?? "Opening"),
    official_branch_code: String(formData.get("official_branch_code") ?? "").trim() || null,
    local_currency,
    ibv: formData.get("ibv") ? Number(formData.get("ibv")) : null,
  });
  if (error) throw friendlyError(error, `Branch ID "${branch_id}"`);
  revalidatePath("/setup");
}

export async function updateBranchIbv(id: string, ibv: number | null) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("branches").update({ ibv }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateBranchCountry(id: string, country: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const local_currency = await currencyForCountry(supabase, country);
  const { error } = await supabase.from("branches").update({ country, local_currency }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

// Drive Folder Link is Admin-only to set -- unlike the other
// Branch fields, which Procurement also manages.
export async function updateBranchDriveLink(id: string, drive_folder_link: string) {
  await requireRole(ADMIN_ONLY);
  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ drive_folder_link: drive_folder_link.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateBranchHqEntity(id: string, hq_entity: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ hq_entity: hq_entity.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateBranchStatus(id: string, status: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("branches").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateOfficialBranchCode(id: string, official_branch_code: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ official_branch_code: official_branch_code || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function deleteBranch(id: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("branches").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

// --- Payment Categories ---

export async function addCategory(formData: FormData) {
  await requireRole(SETUP_MANAGERS);
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  const supabase = await createClient();
  const { error } = await supabase.from("payment_categories").insert({ name });
  if (error) throw friendlyError(error, `Category "${name}"`);
  revalidatePath("/setup");
}

export async function deleteCategory(id: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("payment_categories").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

// --- HQ Funding Accounts ---

export async function addHqAccount(formData: FormData) {
  await requireRole(SETUP_MANAGERS);
  const account_id = String(formData.get("account_id") ?? "").trim();
  if (!account_id) return;
  const supabase = await createClient();
  const { error } = await supabase.from("hq_funding_accounts").insert({
    account_id,
    hq_entity: String(formData.get("hq_entity") ?? "").trim() || null,
    description: String(formData.get("description") ?? "").trim() || null,
  });
  if (error) throw friendlyError(error, `Account ID "${account_id}"`);
  revalidatePath("/setup");
}

export async function updateHqAccountEntity(id: string, hq_entity: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase
    .from("hq_funding_accounts")
    .update({ hq_entity: hq_entity.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateHqAccountDescription(id: string, description: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase
    .from("hq_funding_accounts")
    .update({ description: description.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateHqAccountStatus(id: string, status: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("hq_funding_accounts").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function deleteHqAccount(id: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("hq_funding_accounts").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

// --- Company Cards ---

export async function addCompanyCard(formData: FormData) {
  await requireRole(SETUP_MANAGERS);
  const card_label = String(formData.get("card_label") ?? "").trim();
  if (!card_label) return;
  const supabase = await createClient();
  const { error } = await supabase.from("company_cards").insert({
    card_label,
    holder_name: String(formData.get("holder_name") ?? "").trim() || null,
    hq_entity: String(formData.get("hq_entity") ?? "").trim() || null,
  });
  if (error) throw friendlyError(error, `Card "${card_label}"`);
  revalidatePath("/setup");
}

export async function updateCompanyCardEntity(id: string, hq_entity: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_cards")
    .update({ hq_entity: hq_entity.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateCompanyCardHolder(id: string, holder_name: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_cards")
    .update({ holder_name: holder_name.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function updateCompanyCardStatus(id: string, status: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("company_cards").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function deleteCompanyCard(id: string) {
  await requireRole(SETUP_MANAGERS);
  const supabase = await createClient();
  const { error } = await supabase.from("company_cards").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

// --- FD Thresholds (Admin only — a financial control) ---

export async function addThreshold(formData: FormData) {
  await requireRole(ADMIN_ONLY);
  const supabase = await createClient();
  const country = String(formData.get("country") ?? "").trim();
  const { error } = await supabase.from("fd_thresholds").insert({
    country,
    currency: String(formData.get("currency") ?? "").trim(),
    threshold_amount: Number(formData.get("threshold_amount") ?? 0),
  });
  if (error) throw friendlyError(error, `A threshold for "${country}"`);
  revalidatePath("/setup");
}

export async function updateThresholdAmount(id: string, threshold_amount: number) {
  await requireRole(ADMIN_ONLY);
  const supabase = await createClient();
  const { error } = await supabase.from("fd_thresholds").update({ threshold_amount }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function deleteThreshold(id: string) {
  await requireRole(ADMIN_ONLY);
  const supabase = await createClient();
  const { error } = await supabase.from("fd_thresholds").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

// --- Exchange Rates (Admin only — a financial control) ---

export async function addExchangeRate(formData: FormData) {
  await requireRole(ADMIN_ONLY);
  const currency = String(formData.get("currency") ?? "").trim().toUpperCase();
  const rate = Number(formData.get("rate_per_myr") ?? 0);
  if (!currency || !rate) return;
  const supabase = await createClient();
  const { error } = await supabase.from("exchange_rates").insert({ currency, rate_per_myr: rate });
  if (error) throw friendlyError(error, `A rate for "${currency}"`);
  revalidatePath("/setup");
}

export async function updateExchangeRate(id: string, rate_per_myr: number) {
  await requireRole(ADMIN_ONLY);
  const supabase = await createClient();
  const { error } = await supabase
    .from("exchange_rates")
    .update({ rate_per_myr, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}

export async function deleteExchangeRate(id: string) {
  await requireRole(ADMIN_ONLY);
  const supabase = await createClient();
  const { error } = await supabase.from("exchange_rates").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/setup");
}
