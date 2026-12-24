// The business percentages behind the app, in one place. These are example
// values -- change them here and the calculations and labels all follow.

// Added on top of cost when HQ fronts the money for a physical asset.
export const HQ_SURCHARGE_PCT = 15;

// How a branch's Initial Branch Valuation (IBV) is split.
export const SETUP_CAP_PCT = 60;
export const CONTINGENCY_PCT = 15;
export const OVERSHOOT_BUFFER_PCT = 25;

// "% of cap used" levels at which a branch turns orange, then red.
export const CAP_WARNING_PCT = 75;
export const CAP_ALERT_PCT = 90;

export const HQ_SURCHARGE_FACTOR = 1 + HQ_SURCHARGE_PCT / 100;
