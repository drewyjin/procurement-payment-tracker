// Branch budget tracker: spend against a setup cost cap, which is a fixed share
// of the branch's Initial Branch Valuation (IBV).
//
// Cumulative Setup Spend counts what the owning entity ultimately bears: the
// Reimbursement Amount Owed where reimbursement applies, otherwise the
// amount paid outright. Settlements never appear here -- this
// module only ever sees payments, which is what already keeps the two
// ledgers apart.
//
// For a foreign-currency payment not yet paid, the real local-currency
// amount doesn't exist yet. If the submitter has entered a rough
// `estimated_local_amount`, it's used here (and only here) so the dashboard
// reflects real spend rather than silently excluding it -- flagged as an
// estimate throughout. It never substitutes for the real amount anywhere
// else (FD threshold, reimbursement owed).

import {
  CAP_ALERT_PCT,
  CAP_WARNING_PCT,
  CONTINGENCY_PCT,
  HQ_SURCHARGE_FACTOR,
  OVERSHOOT_BUFFER_PCT,
  SETUP_CAP_PCT,
} from "@/lib/policy";

export type BudgetPaymentRow = {
  payment_status: string;
  funding_source: string;
  reimbursement_basis: "none" | "at_cost" | "cost_plus_surcharge";
  reimbursement_amount: number;
  amount: number;
  currency: string;
  local_currency: string | null;
  local_amount: number | null;
  estimated_local_amount: number | null;
  hq_funding_account: string | null;
};

export type BranchBudget = {
  ibv: number | null;
  setupCostCap: number | null;
  contingencyReserve: number | null;
  overshootBuffer: number | null;
  cumulativeSpend: number;
  hqSurcharge: number;
  usesEstimate: boolean;
  missingCount: number;
  remaining: number | null;
  pctUsed: number | null;
  hqFundedByAccount: { account: string; atCost: number }[];
};

const EXCLUDED_STATUSES = new Set(["rejected", "cancelled"]);

export function computeBranchBudget(payments: BudgetPaymentRow[], ibv: number | null): BranchBudget {
  let cumulativeSpend = 0;
  let hqSurcharge = 0;
  let usesEstimate = false;
  let missingCount = 0;
  const hqAtCost = new Map<string, number>();

  for (const p of payments) {
    if (EXCLUDED_STATUSES.has(p.payment_status)) continue;

    const foreign = !!p.local_currency && p.currency !== p.local_currency;

    // The real local-currency figure, if it's known yet.
    let localValue: number | null = !foreign ? Number(p.amount) : p.local_amount != null ? Number(p.local_amount) : null;
    let estimated = false;
    if (localValue == null && p.estimated_local_amount != null) {
      localValue = Number(p.estimated_local_amount);
      estimated = true;
    }

    if (localValue == null) {
      missingCount += 1;
      continue;
    }
    if (estimated) usesEstimate = true;

    let borne: number;
    if (p.reimbursement_basis === "none") {
      borne = localValue;
    } else if (p.reimbursement_basis === "cost_plus_surcharge") {
      borne = estimated ? localValue * HQ_SURCHARGE_FACTOR : Number(p.reimbursement_amount);
      const cost = estimated ? localValue : borne / HQ_SURCHARGE_FACTOR;
      hqSurcharge += borne - cost;
      if (p.funding_source === "hq_entity" && p.hq_funding_account) {
        hqAtCost.set(p.hq_funding_account, (hqAtCost.get(p.hq_funding_account) ?? 0) + cost);
      }
    } else {
      // at_cost
      borne = estimated ? localValue : Number(p.reimbursement_amount);
      if (p.funding_source === "hq_entity" && p.hq_funding_account) {
        hqAtCost.set(p.hq_funding_account, (hqAtCost.get(p.hq_funding_account) ?? 0) + borne);
      }
    }

    cumulativeSpend += borne;
  }

  const setupCostCap = ibv != null ? (ibv * SETUP_CAP_PCT) / 100 : null;
  const contingencyReserve = ibv != null ? (ibv * CONTINGENCY_PCT) / 100 : null;
  const overshootBuffer = ibv != null ? (ibv * OVERSHOOT_BUFFER_PCT) / 100 : null;
  const remaining = setupCostCap != null ? setupCostCap - cumulativeSpend : null;
  const pctUsed = setupCostCap ? (cumulativeSpend / setupCostCap) * 100 : null;

  return {
    ibv,
    setupCostCap,
    contingencyReserve,
    overshootBuffer,
    cumulativeSpend,
    hqSurcharge,
    usesEstimate,
    missingCount,
    remaining,
    pctUsed,
    hqFundedByAccount: [...hqAtCost.entries()].map(([account, atCost]) => ({ account, atCost })),
  };
}

export function capColor(pctUsed: number | null): "green" | "orange" | "red" | "gray" {
  if (pctUsed == null) return "gray";
  if (pctUsed >= CAP_ALERT_PCT) return "red";
  if (pctUsed >= CAP_WARNING_PCT) return "orange";
  return "green";
}
