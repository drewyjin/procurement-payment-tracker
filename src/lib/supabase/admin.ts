import { createClient } from "@supabase/supabase-js";

// Bypasses RLS entirely -- only for trusted, server-only code that has no
// signed-in user to check RLS against (currently just the cron reminder
// route). Never expose this key or this client to the browser, and never
// use it for anything a real user's own permissions should be gating.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}
