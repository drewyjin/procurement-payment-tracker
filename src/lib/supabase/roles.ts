import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "procurement" | "accountant" | "finance_director";

export async function getCurrentUserRole(): Promise<{ email: string | null; role: Role | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return { email: null, role: null };
  }

  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("email", user.email)
    .maybeSingle();

  return { email: user.email, role: (data?.role as Role) ?? null };
}
