// Payer Breakdown view: per branch, total actually paid by each
// unique payer (owning entity itself, each HQ account, each individual), and
// what's still owed back to them.
//
// Unlike the budget tracker, this only counts payments that have actually
// been paid (payment_status paid/complete) -- it reflects real disbursed
// money and settled reimbursement facts, not projections. Estimates belong
// on the budget dashboard, not here.

import { HQ_SURCHARGE_PCT } from "@/lib/policy";

export type PayerPaymentRow = {
  payment_status: string;
  funding_source: string;
  individual_name: string | null;
  hq_funding_account: string | null;
  reimbursement_basis: "none" | "at_cost" | "cost_plus_surcharge";
  reimbursement_amount: number;
  reimbursement_status: string;
  amount: number;
  currency: string;
  local_currency: string | null;
  local_amount: number | null;
};

export type PayerRow = {
  payer: string;
  payerType: "Owning entity" | "HQ entity" | "Individual";
  totalPaid: number;
  basisLabel: string;
  statusLabel: string;
  owed: number;
};

const PAID_STATUSES = new Set(["paid", "complete"]);

const BASIS_LABEL: Record<string, string> = {
  none: "N/A (self-funded)",
  at_cost: "At cost",
  cost_plus_surcharge: `Cost + ${HQ_SURCHARGE_PCT}%`,
};

const REIMB_STATUS_LABEL: Record<string, string> = {
  not_yet: "Not yet",
  requested: "Requested",
  reimbursed: "Reimbursed",
};

export function computePayerBreakdown(payments: PayerPaymentRow[], owningEntityName: string): PayerRow[] {
  type Group = {
    payerType: PayerRow["payerType"];
    totalPaid: number;
    bases: Set<string>;
    statuses: Set<string>;
    owed: number;
  };
  const groups = new Map<string, Group>();

  for (const p of payments) {
    if (!PAID_STATUSES.has(p.payment_status)) continue;

    const foreign = !!p.local_currency && p.currency !== p.local_currency;
    const localValue = !foreign ? Number(p.amount) : p.local_amount != null ? Number(p.local_amount) : null;
    if (localValue == null) continue; // paid but missing the local figure -- skip rather than guess

    let key: string;
    let payerType: PayerRow["payerType"];
    if (p.funding_source === "owning_entity") {
      key = owningEntityName;
      payerType = "Owning entity";
    } else if (p.funding_source === "hq_entity") {
      key = p.hq_funding_account || "HQ (unspecified account)";
      payerType = "HQ entity";
    } else {
      key = p.individual_name || "Unnamed individual";
      payerType = "Individual";
    }

    const g = groups.get(key) ?? { payerType, totalPaid: 0, bases: new Set<string>(), statuses: new Set<string>(), owed: 0 };
    g.totalPaid += localValue;
    g.bases.add(p.reimbursement_basis);
    if (p.reimbursement_basis !== "none") {
      g.statuses.add(p.reimbursement_status);
      if (p.reimbursement_status !== "reimbursed") g.owed += Number(p.reimbursement_amount);
    }
    groups.set(key, g);
  }

  return [...groups.entries()]
    .map(([payer, g]) => {
      const basisArr = [...g.bases];
      const statusArr = [...g.statuses];
      return {
        payer,
        payerType: g.payerType,
        totalPaid: g.totalPaid,
        basisLabel: basisArr.length === 1 ? BASIS_LABEL[basisArr[0]] : "Mixed",
        statusLabel:
          g.payerType === "Owning entity" || statusArr.length === 0
            ? "N/A"
            : statusArr.length === 1
              ? (REIMB_STATUS_LABEL[statusArr[0]] ?? statusArr[0])
              : "Partial",
        owed: g.owed,
      };
    })
    .sort((a, b) => b.totalPaid - a.totalPaid);
}
