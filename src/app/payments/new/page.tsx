import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { invoiceCurrencies } from "@/lib/currencies";
import PaymentForm from "./payment-form";

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const { branch: initialBranchId } = await searchParams;
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");
  if (!role) {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p>Your account has no role assigned yet. Ask an Admin to add you.</p>
        <Link href="/" className="underline">Back to home</Link>
      </main>
    );
  }

  const supabase = await createClient();
  const [{ data: branches }, { data: categories }, { data: thresholds }, { data: hqAccounts }, { data: companyCards }] = await Promise.all([
    supabase.from("branches").select("id, branch_id, branch_name, country, owning_entity, local_currency").order("branch_id"),
    supabase.from("payment_categories").select("name, surchargeable_default").order("name"),
    supabase.from("fd_thresholds").select("country, currency, threshold_amount"),
    supabase.from("hq_funding_accounts").select("account_id").eq("status", "Active").order("account_id"),
    supabase.from("company_cards").select("card_label, holder_name").eq("status", "Active").order("card_label"),
  ]);

  const currencies = invoiceCurrencies((thresholds ?? []).map((t) => t.currency));

  if (!branches?.length) {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-2">No branches set up yet.</p>
        <Link href="/setup" className="underline">Add a branch first</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold">New payment</h1>
        <Link href="/payments" className="text-sm underline">All payments</Link>
      </div>
      <PaymentForm
        branches={branches}
        categories={categories ?? []}
        thresholds={thresholds ?? []}
        currencies={currencies}
        hqAccounts={(hqAccounts ?? []).map((a) => a.account_id)}
        companyCards={companyCards ?? []}
        initialBranchId={initialBranchId}
      />
    </main>
  );
}
