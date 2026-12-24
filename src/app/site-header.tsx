import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import SignOutButton from "./sign-out-button";
import BranchesNavMenu from "./branches-nav-menu";

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  procurement: "Procurement",
  accountant: "Accountant",
  finance_director: "Finance Director",
};

export default async function SiteHeader() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Signed out: show nothing (the home page handles the sign-in screen).
  if (!user) return null;

  const { role } = await getCurrentUserRole();

  let branchNavItems: { id: string; branchName: string; country: string }[] = [];
  if (role) {
    const { data } = await supabase
      .from("branches")
      .select("id, branch_name, country")
      .order("country")
      .order("branch_name");
    branchNavItems = (data ?? []).map((b) => ({ id: b.id, branchName: b.branch_name, country: b.country }));
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 px-6 py-3">
      <nav className="flex items-center gap-4 text-sm">
        <Link href="/" className="font-semibold">
          Procurement Tracker
        </Link>
        {role && <BranchesNavMenu branches={branchNavItems} />}
        {role && (
          <Link href="/payments" className="text-gray-600 hover:text-black">
            All payments
          </Link>
        )}
        {(role === "admin" || role === "accountant" || role === "finance_director") && (
          <Link href="/dashboard" className="text-gray-600 hover:text-black">
            Dashboard
          </Link>
        )}
        {(role === "admin" || role === "accountant" || role === "finance_director") && (
          <Link href="/ledger" className="text-gray-600 hover:text-black">
            Ledger
          </Link>
        )}
        {role && (
          <Link href="/invoice-outstanding" className="text-gray-600 hover:text-black">
            Invoice outstanding
          </Link>
        )}
        {(role === "admin" || role === "procurement") && (
          <Link href="/setup" className="text-gray-600 hover:text-black">
            Setup
          </Link>
        )}
        {role === "admin" && (
          <Link href="/admin/users" className="text-gray-600 hover:text-black">
            User Roles
          </Link>
        )}
      </nav>

      <div className="flex items-center gap-3 text-sm">
        <span className="text-gray-600">
          {user.email}
          {role ? (
            <span className="ml-1 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
              {ROLE_LABEL[role] ?? role}
            </span>
          ) : (
            <span className="ml-1 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
              no role
            </span>
          )}
        </span>
        <SignOutButton />
      </div>
    </header>
  );
}
