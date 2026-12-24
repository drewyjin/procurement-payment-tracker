import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { computeBranchBudget, type BudgetPaymentRow } from "@/lib/budget";
import { BudgetBadge } from "./budget-ui";
import CountryGroup from "./country-group";

const STATUS_COLOR: Record<string, string> = {
  Active: "bg-green-100 text-green-800",
  Opening: "bg-amber-100 text-amber-800",
  Closed: "bg-gray-100 text-gray-600",
};

export default async function BranchesPage() {
  const { email } = await getCurrentUserRole();
  if (!email) redirect("/");

  const supabase = await createClient();
  const [{ data: branches }, { data: payments }] = await Promise.all([
    supabase
      .from("branches")
      .select("id, branch_id, branch_name, country, status, ibv, local_currency")
      .order("country")
      .order("branch_name"),
    supabase
      .from("payments")
      .select(
        "branch_id, payment_status, funding_source, reimbursement_basis, reimbursement_amount, amount, currency, local_currency, local_amount, estimated_local_amount, hq_funding_account",
      ),
  ]);

  const counts = new Map<string, { total: number; open: number }>();
  const byBranch = new Map<string, BudgetPaymentRow[]>();
  for (const p of payments ?? []) {
    const entry = counts.get(p.branch_id) ?? { total: 0, open: 0 };
    entry.total += 1;
    if (!["complete", "rejected", "cancelled"].includes(p.payment_status)) entry.open += 1;
    counts.set(p.branch_id, entry);

    const list = byBranch.get(p.branch_id) ?? [];
    list.push(p as BudgetPaymentRow);
    byBranch.set(p.branch_id, list);
  }

  return (
    <main className="mx-auto max-w-5xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Branches</h1>
          <Link href="/payments" className="text-sm text-gray-500 underline">
            View all payments in one list instead
          </Link>
        </div>
      </div>

      {!branches?.length ? (
        <p className="text-gray-500">
          No branches set up yet. <Link href="/setup" className="underline">Add one in Setup</Link>.
        </p>
      ) : (
        Object.entries(
          branches.reduce<Record<string, typeof branches>>((groups, b) => {
            (groups[b.country] ??= []).push(b);
            return groups;
          }, {}),
        )
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([country, countryBranches]) => (
            <CountryGroup key={country} country={country}>
              {countryBranches.map((b) => {
                const c = counts.get(b.id) ?? { total: 0, open: 0 };
                const budget = computeBranchBudget(byBranch.get(b.id) ?? [], b.ibv);
                return (
                  <Link
                    key={b.id}
                    href={`/payments/branch/${b.id}`}
                    className="rounded-xl border border-black/10 p-4 transition-colors hover:bg-black/5"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-medium">{b.branch_name}</span>
                      <div className="flex items-center gap-2">
                        <BudgetBadge pctUsed={budget.pctUsed} />
                        <span className={`rounded px-2 py-0.5 text-xs ${STATUS_COLOR[b.status] ?? "bg-gray-100 text-gray-600"}`}>
                          {b.status}
                        </span>
                      </div>
                    </div>
                    <div className="text-sm text-gray-500">{b.branch_id}</div>
                    <div className="mt-2 text-sm text-gray-600">
                      {c.total === 0
                        ? "No payments yet"
                        : `${c.total} payment${c.total === 1 ? "" : "s"}${c.open ? `, ${c.open} open` : ""}`}
                    </div>
                  </Link>
                );
              })}
            </CountryGroup>
          ))
      )}
    </main>
  );
}
