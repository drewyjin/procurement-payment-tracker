import { HQ_SURCHARGE_FACTOR, HQ_SURCHARGE_PCT } from "@/lib/policy";

export type FundingSource = "owning_entity" | "hq_entity" | "individual";

export type ReimbursementResult = {
  basis: "none" | "at_cost" | "cost_plus_surcharge";
  amount: number;
};

// The surcharge applies only to HQ-fronted physical assets. Individuals are always at cost. Owning entity = no reimbursement.
export function computeReimbursement(
  fundingSource: FundingSource,
  amount: number,
  physicalAsset: boolean,
): ReimbursementResult {
  if (fundingSource === "owning_entity") return { basis: "none", amount: 0 };
  if (fundingSource === "individual") return { basis: "at_cost", amount };
  // hq_entity
  if (physicalAsset) return { basis: "cost_plus_surcharge", amount: amount * HQ_SURCHARGE_FACTOR };
  return { basis: "at_cost", amount };
}

export function basisLabel(basis: ReimbursementResult["basis"]): string {
  if (basis === "none") return "None (self-funded)";
  if (basis === "at_cost") return "At cost";
  return `Cost + ${HQ_SURCHARGE_PCT}%`;
}

// A payment is "foreign" when its invoice currency differs from the branch's
// local currency — meaning the real local cost is only known once it's paid.
export function isForeign(currency: string, localCurrency: string | null | undefined): boolean {
  return !!localCurrency && currency !== localCurrency;
}
