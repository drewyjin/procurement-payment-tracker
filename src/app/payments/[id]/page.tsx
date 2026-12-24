import { HQ_SURCHARGE_PCT } from "@/lib/policy";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { blockedFromPayingOwn } from "@/lib/self-origination";
import { basisLabel } from "@/lib/reimbursement";
import PaymentActions from "./payment-actions";
import EstimateEditor from "./estimate-editor";
import { addDocument } from "./actions";

const FUNDING_LABEL: Record<string, string> = {
  owning_entity: "Owning entity itself",
  hq_entity: "HQ entity",
  individual: "Named individual",
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  bank_transfer: "Bank transfer",
  company_card: "Company card",
  individual_account: "Individual's account (self-paid)",
};

function money(n: number, currency: string) {
  return `${currency} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default async function PaymentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect(`/?next=/payments/${id}`);

  const supabase = await createClient();
  const { data: payment } = await supabase
    .from("payments")
    .select("*, branches(branch_name, country, owning_entity, owning_entity_full_name)")
    .eq("id", id)
    .single();
  if (!payment) notFound();

  const { data: documents } = await supabase
    .from("payment_documents")
    .select("*")
    .eq("payment_id", id)
    .order("uploaded_at");

  const docs = await Promise.all(
    (documents ?? []).map(async (d) => {
      const { data } = await supabase.storage
        .from("payment-documents")
        .createSignedUrl(d.file_path, 3600);
      return { ...d, url: data?.signedUrl, name: d.file_path.split("/").pop() };
    }),
  );

  const { data: audit } = await supabase
    .from("audit_log")
    .select("*")
    .eq("payment_id", id)
    .order("created_at", { ascending: false });

  const branch = payment.branches as unknown as {
    branch_name: string;
    country: string;
    owning_entity: string;
    owning_entity_full_name: string | null;
  } | null;
  const owningEntityName = branch ? (branch.owning_entity_full_name || branch.owning_entity) : "Owning entity";

  const foreign = !!payment.local_currency && payment.currency !== payment.local_currency;
  const isFinal = ["paid", "rejected", "cancelled"].includes(payment.payment_status);
  const canApprove =
    (role === "finance_director" || role === "admin") &&
    payment.requires_fd_approval &&
    payment.fd_approved === "pending" &&
    !isFinal;
  const ownSubmission = blockedFromPayingOwn(role, email, payment);
  const canMarkPaid =
    !isFinal &&
    !ownSubmission &&
    (role === "finance_director" ||
      role === "admin" ||
      (role === "accountant" &&
        (!payment.requires_fd_approval || payment.fd_approved === "yes")));
  const needsLocalAmount = foreign && payment.local_amount == null;
  const canCancel = !!role && !isFinal;

  return (
    <main className="mx-auto max-w-3xl p-8">
      <Link href="/payments" className="text-sm underline">← All payments</Link>

      <div className="mt-4 mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{payment.payment_id}</h1>
        <StatusBadge status={payment.payment_status} />
      </div>

      <section className="mb-6 grid grid-cols-2 gap-x-8 gap-y-3 rounded-xl border border-black/10 p-5 text-sm">
        <Field label="Branch">{branch?.branch_name} ({branch?.country})</Field>
        <Field label="Payee / vendor">{payment.payee}</Field>
        <Field label="Category">{payment.category}</Field>
        <Field label="Item / description">{payment.item_description ?? "—"}</Field>
        <Field label="Invoice amount">{money(payment.amount, payment.currency)}</Field>
        {foreign && (
          <Field label={`Paid (${payment.local_currency})`}>
            {payment.local_amount != null
              ? money(payment.local_amount, payment.local_currency)
              : payment.estimated_local_amount != null
                ? `${money(payment.estimated_local_amount, payment.local_currency)} (estimated)`
                : "Pending — set at payment"}
          </Field>
        )}
        <Field label="Payment method">
          {PAYMENT_METHOD_LABEL[payment.payment_method] ?? payment.payment_method}
        </Field>
        {payment.payment_method === "company_card" && (
          <Field label="Card used">{payment.company_card ?? "—"}</Field>
        )}
        <Field label="Funding source">
          {payment.funding_source === "owning_entity" ? owningEntityName : FUNDING_LABEL[payment.funding_source]}
        </Field>
        {payment.funding_source === "individual" && (
          <Field label="Individual">{payment.individual_name ?? "—"}</Field>
        )}
        {payment.funding_source === "hq_entity" && (
          <>
            <Field label="HQ account">{payment.hq_funding_account ?? "—"}</Field>
            <Field label="Physical asset">{payment.physical_asset ? `Yes (+${HQ_SURCHARGE_PCT}%)` : "No"}</Field>
          </>
        )}
        <Field label="Reimbursement">
          {payment.reimbursement_basis === "none"
            ? "None (self-funded)"
            : needsLocalAmount
              ? `${basisLabel(payment.reimbursement_basis)} → pending (set at payment)`
              : `${basisLabel(payment.reimbursement_basis)} → ${money(payment.reimbursement_amount, foreign ? payment.local_currency : payment.currency)}`}
        </Field>
        {payment.owed_to && <Field label="Owed to">{payment.owed_to}</Field>}
        <Field label="Submitted by">{payment.submitted_by ?? "—"}</Field>
        {payment.notes && <Field label="Notes / remarks">{payment.notes}</Field>}
      </section>

      {/* Estimated conversion, editable until the real amount is known */}
      {role && foreign && needsLocalAmount && (
        <section className="mb-6 rounded-xl border border-black/10 p-5 text-sm">
          <h2 className="mb-1 font-medium">Estimated conversion</h2>
          <p className="mb-3 text-xs text-gray-500">
            For the branch budget dashboard only — doesn&apos;t affect FD approval or the amount owed,
            both of which wait for the real figure.
          </p>
          <EstimateEditor
            paymentId={payment.id}
            localCurrency={payment.local_currency}
            initialValue={payment.estimated_local_amount}
          />
        </section>
      )}

      {/* FD approval */}
      {payment.requires_fd_approval && (
        <section className="mb-6 rounded-xl border border-black/10 p-5 text-sm">
          <h2 className="mb-3 font-medium">Finance Director approval</h2>
          <Field label="Reason flagged">{payment.fd_approval_reason ?? "—"}</Field>
          <Field label="Decision">
            {payment.fd_approved === "pending"
              ? "Pending"
              : payment.fd_approved === "yes"
                ? "Approved"
                : "Rejected"}
          </Field>
          {payment.fd_approved_by && <Field label="By">{payment.fd_approved_by}</Field>}
          {payment.rejection_reason && <Field label="Reason">{payment.rejection_reason}</Field>}
        </section>
      )}

      {/* Payment execution */}
      {payment.payment_status === "paid" && (
        <section className="mb-6 rounded-xl border border-black/10 p-5 text-sm">
          <h2 className="mb-3 font-medium">Payment</h2>
          <Field label="Paid by">{payment.paid_by ?? "—"}</Field>
          <Field label="Paid on">
            {payment.payment_date ? new Date(payment.payment_date).toLocaleString() : "—"}
          </Field>
        </section>
      )}

      {/* Actions */}
      <section className="mb-6">
        <PaymentActions
          paymentId={payment.id}
          canApprove={canApprove}
          canMarkPaid={canMarkPaid}
          canCancel={canCancel}
          needsLocalAmount={needsLocalAmount}
          localCurrency={payment.local_currency}
        />
        {!canApprove && !canMarkPaid && !isFinal && (
          <p className="text-sm text-gray-500">
            {payment.requires_fd_approval && payment.fd_approved === "pending"
              ? "Waiting on the Finance Director to approve."
              : "Waiting on the Accountant to process payment."}
            {ownSubmission
              ? " You submitted this one, so someone else has to mark it paid."
              : ""}
            {role && role !== "accountant" && role !== "finance_director" && role !== "admin"
              ? " (Your role can cancel this if it was a mistake, but not approve or pay it.)"
              : ""}
          </p>
        )}
      </section>

      {/* Documents */}
      <section className="mb-6">
        <h2 className="mb-3 font-medium">Documents</h2>
        {docs.length ? (
          <ul className="mb-4 text-sm">
            {docs.map((d) => {
              const claimable = d.document_type === "Invoice" || d.document_type === "Receipt";
              return (
                <li key={d.id} className="flex items-center gap-3 border-b border-black/5 py-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${
                      claimable ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {d.document_type ?? "Document"}
                    {claimable ? " · tax-claimable" : ""}
                  </span>
                  {d.url ? (
                    <a href={d.url} target="_blank" rel="noopener noreferrer" className="underline">
                      {d.name}
                    </a>
                  ) : (
                    <span>{d.name}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-gray-500">No documents attached.</p>
        )}

        {role && (
          <form action={addDocument} className="flex flex-wrap items-center gap-2 text-sm">
            <input type="hidden" name="payment_id" value={payment.id} />
            <select
              name="document_type"
              defaultValue="Invoice"
              className="rounded border border-black/20 bg-white px-2 py-1 text-black"
            >
              <option value="Quotation">Quotation</option>
              <option value="Invoice">Invoice</option>
              <option value="Receipt">Receipt</option>
              <option value="Other">Other</option>
            </select>
            <input
              type="file"
              name="documents"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.heic"
              className="rounded border border-black/20 bg-white px-2 py-1 text-black"
            />
            <button type="submit" className="rounded bg-black px-3 py-1 text-white">
              Add document
            </button>
          </form>
        )}
      </section>

      {/* Audit log */}
      <section>
        <h2 className="mb-3 font-medium">History</h2>
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              <th className="py-1 pr-4">When</th>
              <th className="py-1 pr-4">Who</th>
              <th className="py-1 pr-4">Change</th>
            </tr>
          </thead>
          <tbody>
            {audit?.map((a) => (
              <tr key={a.id} className="border-b border-black/5">
                <td className="py-1 pr-4 whitespace-nowrap">{new Date(a.created_at).toLocaleString()}</td>
                <td className="py-1 pr-4">{a.changed_by}</td>
                <td className="py-1 pr-4">
                  {a.field_changed}: {a.new_value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div>{children}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    submitted: { label: "Submitted", cls: "bg-gray-100 text-gray-700" },
    pending_fd_approval: { label: "Pending FD approval", cls: "bg-amber-100 text-amber-800" },
    pending_payment: { label: "Pending payment", cls: "bg-blue-100 text-blue-800" },
    paid: { label: "Paid", cls: "bg-green-100 text-green-800" },
    rejected: { label: "Rejected", cls: "bg-red-100 text-red-800" },
    cancelled: { label: "Cancelled", cls: "bg-gray-100 text-gray-500" },
  };
  const s = map[status] ?? { label: status, cls: "bg-gray-100 text-gray-700" };
  return <span className={`rounded px-3 py-1 text-sm ${s.cls}`}>{s.label}</span>;
}
