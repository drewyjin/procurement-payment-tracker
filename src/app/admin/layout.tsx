import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUserRole } from "@/lib/supabase/roles";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { email, role } = await getCurrentUserRole();

  if (!email) {
    redirect("/");
  }

  if (role !== "admin") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-lg font-medium">You don&apos;t have access to this page.</p>
        <p className="text-gray-500">Signed in as {email}, role: {role ?? "none assigned"}</p>
        <Link href="/" className="underline">
          Back to home
        </Link>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <nav className="flex gap-4 border-b border-black/10 p-4">
        <Link href="/" className="font-medium">
          Home
        </Link>
        <Link href="/admin/users" className="text-gray-600 hover:text-black">
          User Roles
        </Link>
      </nav>
      {children}
    </div>
  );
}
