import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole, type Role } from "@/lib/supabase/roles";
import SignInButton from "./sign-in-button";
import PaymentsTable, { type PaymentRow } from "./payments/payments-table";

const PAYMENT_SELECT =
  "id, payment_id, payee, item_description, amount, currency, local_currency, local_amount, estimated_local_amount, funding_source, individual_name, hq_funding_account, reimbursement_basis, reimbursement_amount, requires_fd_approval, fd_approved, payment_status, branches(branch_name, owning_entity, owning_entity_full_name)";

const QUEUE_COPY: Record<
  Exclude<Role, "admin">,
  { title: string; subtitle: string; empty: string }
> = {
  procurement: {
    title: "My submissions",
    subtitle: "Everything you've submitted and its live status.",
    empty: "You haven't submitted any payments yet.",
  },
  accountant: {
    title: "Pending payment",
    subtitle: "Approved and ready for you to pay.",
    empty: "Nothing waiting to be paid right now.",
  },
  finance_director: {
    title: "Pending your approval",
    subtitle: "Payments over threshold, waiting on your decision.",
    empty: "Nothing waiting on your approval right now.",
  },
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { email, role } = await getCurrentUserRole();

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
        <h1 className="text-2xl font-semibold">Procurement & Payment Tracker</h1>
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-gray-500">Sign in with your Google account.</p>
          <SignInButton next={next} />
        </div>
      </main>
    );
  }

  if (!role) {
    return (
      <main className="mx-auto w-full max-w-2xl p-8">
        <h1 className="mb-6 text-2xl font-semibold">Welcome</h1>
        <p className="text-gray-600">
          Your account doesn&apos;t have a role assigned yet. Ask an Admin to add you before you can
          use the app.
        </p>
      </main>
    );
  }

  let queue: PaymentRow[] | null = null;
  if (role !== "admin") {
    let query = supabase.from("payments").select(PAYMENT_SELECT).order("created_at", { ascending: false });
    if (role === "procurement") query = query.eq("submitted_by", email);
    if (role === "accountant") query = query.eq("payment_status", "pending_payment");
    if (role === "finance_director") query = query.eq("payment_status", "pending_fd_approval");
    const { data } = await query;
    queue = (data as PaymentRow[]) ?? [];
  }

  const copy = role !== "admin" ? QUEUE_COPY[role] : null;

  return (
    <main className="mx-auto w-full max-w-7xl p-8">
      {copy && queue ? (
        <div className="mb-10">
          <h1 className="text-xl font-semibold">{copy.title}</h1>
          <p className="mb-4 text-sm text-gray-500">{copy.subtitle}</p>
          <PaymentsTable payments={queue} emptyMessage={copy.empty} enableFilters />
        </div>
      ) : (
        <h1 className="mb-6 text-2xl font-semibold">Welcome</h1>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <HomeCard href="/payments/new" title="New payment" desc="Enter a payment for a branch" />
        <HomeCard href="/branches" title="Branches" desc="Open a branch to see just its payments" />
        <HomeCard href="/payments" title="All payments" desc="View every payment across all branches" />
        {(role === "admin" || role === "accountant" || role === "finance_director") && (
          <HomeCard href="/dashboard" title="Dashboard" desc="Every branch's total spend and % of cap used, side by side" />
        )}
        {(role === "admin" || role === "accountant" || role === "finance_director") && (
          <HomeCard href="/ledger" title="Inter-Company Ledger" desc="What's owed to each HQ account or individual, company-wide" />
        )}
        <HomeCard href="/invoice-outstanding" title="Invoice outstanding" desc="Paid payments still missing a claimable invoice or receipt" />
        {(role === "admin" || role === "procurement") && (
          <HomeCard href="/setup" title="Setup" desc="Branches and payment categories" />
        )}
        {role === "admin" && (
          <HomeCard href="/admin/users" title="User Roles" desc="Manage who can access the app" />
        )}
      </div>
    </main>
  );
}

function HomeCard({ href, title, desc }: { href: string; title: string; desc: string }) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-black/10 p-4 transition-colors hover:bg-black/5"
    >
      <div className="font-medium">{title}</div>
      <div className="text-sm text-gray-500">{desc}</div>
    </Link>
  );
}
