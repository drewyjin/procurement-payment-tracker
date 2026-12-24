import { SETUP_CAP_PCT } from "@/lib/policy";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { computeBranchBudget, type BudgetPaymentRow } from "@/lib/budget";
import { computePayerBreakdown, type PayerPaymentRow } from "@/lib/payer-breakdown";
import { BudgetPanel, budgetSummary } from "../../../branches/budget-ui";
import { PayerBreakdownTable, payerBreakdownSummary } from "../../../branches/payer-breakdown-ui";
import PaymentsTable, { type PaymentRow } from "../../payments-table";
import PaymentsTotal from "../../payments-total";
import CollapsibleSection from "../../../collapsible-section";

export default async function BranchPaymentsPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");

  const supabase = await createClient();
  const [{ data: branch }, { data: payments }, { data: settlements }, { data: rateRows }] = await Promise.all([
    supabase
      .from("branches")
      .select("id, branch_id, branch_name, country, status, ibv, local_currency, owning_entity, owning_entity_full_name")
      .eq("id", branchId)
      .maybeSingle(),
    supabase
      .from("payments")
      .select(
        "id, payment_id, payee, item_description, amount, currency, local_currency, local_amount, estimated_local_amount, funding_source, individual_name, hq_funding_account, reimbursement_basis, reimbursement_amount, reimbursement_status, requires_fd_approval, fd_approved, payment_status, branches(branch_name, owning_entity, owning_entity_full_name)",
      )
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false }),
    supabase
      .from("settlements")
      .select(
        "id, settlement_no, date, paid_to, payee_type, amount, currency, proof_file_path, settlement_payments(payments(id, payment_id))",
      )
      .eq("branch_id", branchId)
      .order("date", { ascending: false }),
    supabase.from("exchange_rates").select("currency, rate_per_myr").order("currency"),
  ]);

  if (!branch) notFound();

  const budget = computeBranchBudget((payments as unknown as BudgetPaymentRow[]) ?? [], branch.ibv);
  const owningEntityName = branch.owning_entity_full_name || branch.owning_entity;
  const payerBreakdown = computePayerBreakdown((payments as unknown as PayerPaymentRow[]) ?? [], owningEntityName);
  const canSettle = role === "accountant" || role === "finance_director" || role === "admin";

  const settlementsWithLinks = await Promise.all(
    (settlements ?? []).map(async (s) => {
      if (!s.proof_file_path) return { ...s, proofUrl: null };
      const { data } = await supabase.storage.from("payment-documents").createSignedUrl(s.proof_file_path, 3600);
      return { ...s, proofUrl: data?.signedUrl ?? null };
    }),
  );

  return (
    <main className="mx-auto max-w-7xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Link href="/branches" className="text-sm text-gray-500 underline">
            ← All branches
          </Link>
          <h1 className="mt-1 text-xl font-semibold">{branch.branch_name}</h1>
          <p className="text-sm text-gray-500">
            {branch.branch_id} — {branch.country}
          </p>
        </div>
        {role && (
          <Link
            href={`/payments/new?branch=${branch.id}`}
            className="rounded bg-black px-4 py-2 text-sm text-white"
          >
            + New payment
          </Link>
        )}
      </div>

      <CollapsibleSection title={`Setup cost vs. ${SETUP_CAP_PCT}% cap`} summary={budgetSummary(budget)}>
        <BudgetPanel budget={budget} currency={branch.local_currency ?? ""} />
      </CollapsibleSection>

      <CollapsibleSection
        title="Payer breakdown"
        summary={payerBreakdownSummary(payerBreakdown, branch.local_currency ?? "")}
      >
        <PayerBreakdownTable
          rows={payerBreakdown}
          currency={branch.local_currency ?? ""}
          branchId={branch.id}
          canSettle={canSettle}
        />
      </CollapsibleSection>

      {settlementsWithLinks.length > 0 && (
        <CollapsibleSection
          title="Settlements recorded"
          summary={`${settlementsWithLinks.length} settlement${settlementsWithLinks.length === 1 ? "" : "s"}`}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 text-gray-500">
                <th className="py-2 pr-4">Settlement</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Paid to</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Payments cleared</th>
                <th className="py-2 pr-4">Proof</th>
              </tr>
            </thead>
            <tbody>
              {settlementsWithLinks.map((s) => {
                const cleared = (
                  s.settlement_payments as unknown as { payments: { id: string; payment_id: string } | null }[]
                )
                  .map((sp) => sp.payments)
                  .filter((p): p is { id: string; payment_id: string } => p != null);
                return (
                  <tr key={s.id} className="border-b border-black/5">
                    <td className="py-2 pr-4 font-medium">{s.settlement_no}</td>
                    <td className="py-2 pr-4">{s.date}</td>
                    <td className="py-2 pr-4">{s.paid_to}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {s.currency} {Number(s.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {cleared.map((p) => (
                          <Link
                            key={p.id}
                            href={`/payments/${p.id}`}
                            className="rounded bg-gray-100 px-2 py-0.5 text-xs underline"
                          >
                            {p.payment_id}
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td className="py-2 pr-4">
                      {s.proofUrl ? (
                        <a href={s.proofUrl} target="_blank" rel="noopener noreferrer" className="underline">
                          View
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CollapsibleSection>
      )}

      <PaymentsTotal payments={payments ?? []} rateRows={rateRows ?? []} branchId={branch.id} />
      <PaymentsTable
        payments={(payments as PaymentRow[]) ?? []}
        showBranchColumn={false}
        emptyMessage="No payments entered for this branch yet."
        enableFilters
      />
    </main>
  );
}
