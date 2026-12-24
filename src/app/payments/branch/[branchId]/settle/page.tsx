import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import SettlementForm from "./settlement-form";

export default async function SettlePage({
  params,
  searchParams,
}: {
  params: Promise<{ branchId: string }>;
  searchParams: Promise<{ payee?: string; type?: string }>;
}) {
  const { branchId } = await params;
  const { payee, type } = await searchParams;
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");

  if (role !== "accountant" && role !== "finance_director" && role !== "admin") {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-2 text-lg font-medium">You don&apos;t have access to record settlements.</p>
        <p className="text-gray-500">Signed in as {email}, role: {role ?? "none"}</p>
        <Link href={`/payments/branch/${branchId}`} className="underline">Back to branch</Link>
      </main>
    );
  }

  const payeeType = type === "individual" || type === "hq_entity" ? type : null;
  if (!payee || !payeeType) {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-2">No payee specified.</p>
        <Link href={`/payments/branch/${branchId}`} className="underline">Back to branch</Link>
      </main>
    );
  }

  const supabase = await createClient();
  const { data: branch } = await supabase
    .from("branches")
    .select("id, branch_id, branch_name, country, local_currency")
    .eq("id", branchId)
    .maybeSingle();
  if (!branch) notFound();

  let query = supabase
    .from("payments")
    .select("id, payment_id, item_description, reimbursement_amount")
    .eq("branch_id", branchId)
    .in("payment_status", ["paid", "complete"])
    .neq("reimbursement_status", "reimbursed")
    .neq("reimbursement_basis", "none")
    .order("created_at");
  query = payeeType === "individual" ? query.eq("individual_name", payee) : query.eq("hq_funding_account", payee);
  const { data: payments } = await query;

  if (!payments?.length) {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-2">Nothing outstanding for {payee} on this branch right now.</p>
        <Link href={`/payments/branch/${branchId}`} className="underline">Back to branch</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl p-8">
      <Link href={`/payments/branch/${branchId}`} className="text-sm underline">← {branch.branch_name}</Link>
      <h1 className="mt-2 mb-1 text-xl font-semibold">Record settlement — {payee}</h1>
      <p className="mb-6 text-sm text-gray-500">
        Repaying {payee} ({payeeType === "individual" ? "individual" : "HQ account"}) for {branch.branch_name}.
      </p>

      <SettlementForm
        branchId={branchId}
        paidTo={payee}
        payeeType={payeeType}
        currency={branch.local_currency ?? ""}
        payments={payments}
      />
    </main>
  );
}
