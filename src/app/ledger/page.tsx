import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { computeLedger, type LedgerPaymentRow } from "@/lib/ledger";

function money(n: number, currency: string) {
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default async function LedgerPage() {
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");

  if (role !== "accountant" && role !== "finance_director" && role !== "admin") {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-2 text-lg font-medium">You don&apos;t have access to the Inter-Company Ledger.</p>
        <p className="text-gray-500">Signed in as {email}, role: {role ?? "none"}</p>
        <Link href="/" className="underline">Back to home</Link>
      </main>
    );
  }

  const supabase = await createClient();
  const { data: payments } = await supabase
    .from("payments")
    .select(
      "id, payment_id, payment_status, funding_source, individual_name, hq_funding_account, reimbursement_basis, reimbursement_amount, reimbursement_status, branches(id, branch_name, owning_entity, owning_entity_full_name, local_currency)",
    );

  const rows: LedgerPaymentRow[] = (payments ?? []).flatMap((p) => {
    const branch = p.branches as unknown as {
      id: string;
      branch_name: string;
      owning_entity: string;
      owning_entity_full_name: string | null;
      local_currency: string | null;
    } | null;
    if (!branch || !branch.local_currency) return [];
    return [
      {
        id: p.id,
        payment_id: p.payment_id,
        payment_status: p.payment_status,
        funding_source: p.funding_source,
        individual_name: p.individual_name,
        hq_funding_account: p.hq_funding_account,
        reimbursement_basis: p.reimbursement_basis,
        reimbursement_amount: p.reimbursement_amount,
        reimbursement_status: p.reimbursement_status,
        branch_id: branch.id,
        branch_name: branch.branch_name,
        owning_entity_name: branch.owning_entity_full_name || branch.owning_entity,
        currency: branch.local_currency,
      },
    ];
  });

  const ledger = computeLedger(rows);

  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="mb-1 text-xl font-semibold">Inter-Company Ledger</h1>
      <p className="mb-6 text-sm text-gray-500">
        What every entity currently owes each HQ account or individual, across all branches — live,
        computed from payments and settlements, never hand-maintained.
      </p>

      {!ledger.length ? (
        <p className="text-gray-500">Nothing outstanding anywhere right now.</p>
      ) : (
        <div className="grid gap-3">
          {ledger.map((r) => {
            const singleBranch = r.branchIds.length === 1 ? r.branchIds[0] : null;
            const branchNames = [...new Set(r.payments.map((p) => p.branch_name))];
            return (
              <div key={`${r.owningEntity}|${r.payee}|${r.currency}`} className="rounded-xl border border-black/10 p-4 text-sm">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <span className="font-medium">{r.owningEntity}</span>
                    <span className="text-gray-500"> owes </span>
                    <span className="font-medium">{r.payee}</span>
                    <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{r.payeeType}</span>
                  </div>
                  <span className="text-lg font-semibold">{money(r.totalOwed, r.currency)}</span>
                </div>
                <div className="mb-2 text-xs text-gray-500">
                  {branchNames.join(", ")}
                  {singleBranch && (
                    <>
                      {" · "}
                      <Link
                        href={`/payments/branch/${singleBranch}/settle?payee=${encodeURIComponent(r.payee)}&type=${r.payeeType === "HQ entity" ? "hq_entity" : "individual"}`}
                        className="underline"
                      >
                        Record settlement
                      </Link>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {r.payments.map((p) => (
                    <Link
                      key={p.id}
                      href={`/payments/${p.id}`}
                      className="rounded bg-gray-100 px-2 py-0.5 text-xs underline"
                    >
                      {p.payment_id}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
