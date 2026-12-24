import type { WheelEvent } from "react";

// Number inputs silently change value on mouse-wheel scroll in most browsers
// -- easy to trigger just scrolling the page past a focused money field, and
// easy to miss since nothing visually flags it happened. Blur on wheel so
// scrolling always just scrolls the page instead of editing the value.
export function blurOnWheel(e: WheelEvent<HTMLInputElement>) {
  e.currentTarget.blur();
}
