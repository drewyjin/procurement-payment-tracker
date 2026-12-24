"use client";

import type { InputHTMLAttributes } from "react";
import { blurOnWheel } from "@/lib/no-scroll";

// Drop-in replacement for <input type="number">. A Client Component so it
// can be used from Server Components too -- the wheel-blur fix lives here
// once, rather than being repeated (and potentially forgotten) at every call
// site.
export default function NumberInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="number" {...props} onWheel={blurOnWheel} />;
}
