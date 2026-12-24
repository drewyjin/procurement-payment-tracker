import { SETUP_CAP_PCT } from "@/lib/policy";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { computeBranchBudget, type BudgetPaymentRow } from "@/lib/budget";
import DashboardTable, { type DashboardBranchRow } from "./dashboard-table";

export default async function DashboardPage() {
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");
  if (!role || !["admin", "accountant", "finance_director"].includes(role)) redirect("/");

  const supabase = await createClient();
  const [{ data: branches }, { data: payments }, { data: rateRows }] = await Promise.all([
    supabase
      .from("branches")
      .select("id, branch_id, branch_name, country, status, ibv, local_currency")
      .order("branch_id"),
    supabase
      .from("payments")
      .select(
        "branch_id, payment_status, funding_source, reimbursement_basis, reimbursement_amount, amount, currency, local_currency, local_amount, estimated_local_amount, hq_funding_account",
      ),
    supabase.from("exchange_rates").select("currency, rate_per_myr").order("currency"),
  ]);

  const byBranch = new Map<string, BudgetPaymentRow[]>();
  for (const p of payments ?? []) {
    const list = byBranch.get(p.branch_id) ?? [];
    list.push(p as BudgetPaymentRow);
    byBranch.set(p.branch_id, list);
  }

  const rows: DashboardBranchRow[] = (branches ?? []).map((b) => ({
    id: b.id,
    branchId: b.branch_id,
    branchName: b.branch_name,
    country: b.country,
    status: b.status,
    localCurrency: b.local_currency,
    budget: computeBranchBudget(byBranch.get(b.id) ?? [], b.ibv),
  }));

  return (
    <main className="mx-auto max-w-6xl p-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-gray-500">
          Every branch, side by side — total spend and how close each is to its {SETUP_CAP_PCT}% setup cost cap.
        </p>
      </div>

      {!rows.length ? (
        <p className="text-gray-500">No branches set up yet.</p>
      ) : (
        <DashboardTable branches={rows} rateRows={rateRows ?? []} />
      )}
    </main>
  );
}
