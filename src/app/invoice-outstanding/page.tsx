import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import InvoiceOutstandingTable, { type OutstandingRow } from "./invoice-outstanding-table";

function daysSince(dateStr: string) {
  const then = new Date(dateStr).getTime();
  const now = Date.now();
  return Math.max(0, Math.floor((now - then) / (1000 * 60 * 60 * 24)));
}

export default async function InvoiceOutstandingPage() {
  const { email } = await getCurrentUserRole();
  if (!email) redirect("/");

  const supabase = await createClient();
  const { data: payments } = await supabase
    .from("payments")
    .select(
      "id, payment_id, payee, item_description, amount, currency, payment_date, branches(branch_name), payment_documents(document_type)",
    )
    .in("payment_status", ["paid", "complete"])
    .order("payment_date", { ascending: true });

  const outstanding: OutstandingRow[] = (payments ?? [])
    .filter((p) => {
      const docs = (p.payment_documents ?? []) as { document_type: string | null }[];
      return !docs.some((d) => d.document_type === "Invoice" || d.document_type === "Receipt");
    })
    .map((p) => {
      const branch = p.branches as unknown as { branch_name: string } | null;
      return {
        id: p.id,
        payment_id: p.payment_id,
        payee: p.payee,
        item_description: p.item_description,
        amount: p.amount,
        currency: p.currency,
        payment_date: p.payment_date,
        branchName: branch?.branch_name ?? "—",
        days: p.payment_date ? daysSince(p.payment_date) : null,
      };
    });

  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="mb-1 text-xl font-semibold">Invoice outstanding</h1>
      <p className="mb-6 text-sm text-gray-500">
        Paid payments that still only have a Quotation on file (or no document at all) — still
        chasing the real, tax-claimable Invoice or Receipt.
      </p>

      {!outstanding.length ? (
        <p className="text-gray-500">Nothing outstanding — every paid payment has a claimable document attached.</p>
      ) : (
        <InvoiceOutstandingTable rows={outstanding} />
      )}
    </main>
  );
}
