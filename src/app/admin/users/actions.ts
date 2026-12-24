"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole, type Role } from "@/lib/supabase/roles";

async function requireAdmin() {
  const { role } = await getCurrentUserRole();
  if (role !== "admin") {
    throw new Error("Only Admins can do this.");
  }
}

export async function addUserRole(formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "") as Role;

  if (!email || !role) return;

  const supabase = await createClient();
  const { error } = await supabase.from("user_roles").insert({ email, role });
  if (error) throw new Error(error.message);

  revalidatePath("/admin/users");
}

export async function updateUserRole(id: string, role: Role) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("user_roles").update({ role }).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin/users");
}

export async function deleteUserRole(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("user_roles").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin/users");
}
