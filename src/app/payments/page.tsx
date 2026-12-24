import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import PaymentsTable, { type PaymentRow } from "./payments-table";
import PaymentsTotal from "./payments-total";

export default async function PaymentsPage() {
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");

  const supabase = await createClient();
  const [{ data: payments }, { data: rateRows }] = await Promise.all([
    supabase
      .from("payments")
      .select(
        "id, payment_id, payee, item_description, amount, currency, local_currency, local_amount, estimated_local_amount, funding_source, individual_name, hq_funding_account, reimbursement_basis, reimbursement_amount, requires_fd_approval, fd_approved, payment_status, branches(branch_name, owning_entity, owning_entity_full_name)",
      )
      .order("created_at", { ascending: false }),
    supabase.from("exchange_rates").select("currency, rate_per_myr").order("currency"),
  ]);

  return (
    <main className="mx-auto max-w-7xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">All payments</h1>
          <Link href="/branches" className="text-sm text-gray-500 underline">
            View by branch instead
          </Link>
        </div>
        {role && (
          <Link href="/payments/new" className="rounded bg-black px-4 py-2 text-sm text-white">
            + New payment
          </Link>
        )}
      </div>

      <PaymentsTotal payments={payments ?? []} rateRows={rateRows ?? []} />
      <PaymentsTable payments={(payments as PaymentRow[]) ?? []} enableFilters />
    </main>
  );
}
