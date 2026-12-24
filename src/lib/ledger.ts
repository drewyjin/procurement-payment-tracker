// Inter-Company Ledger view: the cross-branch roll-up of what's owed
// to each HQ account or individual.
// Same real-money-only scope as the Payer Breakdown it's
// built from -- only actually-paid payments count, never estimates -- but
// collected across every branch instead of one at a time.
//
// Owed amounts are already in each branch's own local currency by the time
// a payment is Paid, so no cross-currency conversion is needed here: each
// Owing Pair is grouped by (owning entity, payee, currency), which in
// practice means one row per branch's own currency unless two branches
// genuinely share the same owning entity.

export type LedgerPaymentRow = {
  id: string;
  payment_id: string;
  payment_status: string;
  funding_source: string;
  individual_name: string | null;
  hq_funding_account: string | null;
  reimbursement_basis: "none" | "at_cost" | "cost_plus_surcharge";
  reimbursement_amount: number;
  reimbursement_status: string;
  branch_id: string;
  branch_name: string;
  owning_entity_name: string;
  currency: string;
};

export type LedgerRow = {
  owningEntity: string;
  payee: string;
  payeeType: "HQ entity" | "Individual";
  currency: string;
  totalOwed: number;
  branchIds: string[];
  payments: { id: string; payment_id: string; branch_name: string; amount: number }[];
};

const PAID_STATUSES = new Set(["paid", "complete"]);

export function computeLedger(rows: LedgerPaymentRow[]): LedgerRow[] {
  const groups = new Map<string, LedgerRow>();

  for (const p of rows) {
    if (!PAID_STATUSES.has(p.payment_status)) continue;
    if (p.reimbursement_basis === "none") continue;
    if (p.reimbursement_status === "reimbursed") continue;

    const payeeType: LedgerRow["payeeType"] = p.funding_source === "hq_entity" ? "HQ entity" : "Individual";
    const payee =
      p.funding_source === "hq_entity"
        ? p.hq_funding_account || "HQ (unspecified account)"
        : p.individual_name || "Unnamed individual";
    const key = `${p.owning_entity_name}||${payee}||${p.currency}`;

    const g = groups.get(key) ?? {
      owningEntity: p.owning_entity_name,
      payee,
      payeeType,
      currency: p.currency,
      totalOwed: 0,
      branchIds: [],
      payments: [],
    };
    g.totalOwed += Number(p.reimbursement_amount);
    if (!g.branchIds.includes(p.branch_id)) g.branchIds.push(p.branch_id);
    g.payments.push({
      id: p.id,
      payment_id: p.payment_id,
      branch_name: p.branch_name,
      amount: Number(p.reimbursement_amount),
    });
    groups.set(key, g);
  }

  return [...groups.values()].sort((a, b) => b.totalOwed - a.totalOwed);
}
