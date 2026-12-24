import { createClient } from "@/lib/supabase/server";
import { addUserRole } from "./actions";
import UserRoleRow from "./user-role-row";

const ROLES = [
  { value: "admin", label: "Admin" },
  { value: "procurement", label: "Procurement" },
  { value: "accountant", label: "Accountant" },
  { value: "finance_director", label: "Finance Director" },
];

export default async function UserRolesPage() {
  const supabase = await createClient();
  const { data: userRoles } = await supabase
    .from("user_roles")
    .select("id, email, role")
    .order("email");

  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="mb-6 text-xl font-semibold">User Roles</h1>

      <table className="mb-8 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-black/10 text-sm text-gray-500">
            <th className="py-2">Email</th>
            <th className="py-2">Role</th>
            <th className="py-2"></th>
          </tr>
        </thead>
        <tbody>
          {userRoles?.map((row) => (
            <UserRoleRow key={row.id} id={row.id} email={row.email} role={row.role} roles={ROLES} />
          ))}
          {!userRoles?.length && (
            <tr>
              <td colSpan={3} className="py-4 text-gray-500">
                No one has a role assigned yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <h2 className="mb-3 font-medium">Add someone</h2>
      <form action={addUserRole} className="flex gap-2">
        <input
          name="email"
          type="email"
          placeholder="name@example.com"
          required
          className="flex-1 rounded border border-black/20 px-3 py-2"
        />
        <select name="role" required className="rounded border border-black/20 px-3 py-2">
          {ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded bg-black px-4 py-2 text-white">
          Add
        </button>
      </form>
    </main>
  );
}
