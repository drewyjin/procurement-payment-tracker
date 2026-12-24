"use client";

import { createClient } from "@/lib/supabase/client";

export default function SignInButton({ next }: { next?: string }) {
  const supabase = createClient();

  const handleSignIn = async () => {
    const callback = new URL("/auth/callback", window.location.origin);
    if (next) callback.searchParams.set("next", next);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callback.toString(),
      },
    });
  };

  return (
    <button
      onClick={handleSignIn}
      className="rounded-full bg-black px-5 py-3 text-white hover:bg-zinc-800"
    >
      Sign in with Google
    </button>
  );
}
