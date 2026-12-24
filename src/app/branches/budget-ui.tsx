import { capColor, type BranchBudget } from "@/lib/budget";
import { CONTINGENCY_PCT, OVERSHOOT_BUFFER_PCT, SETUP_CAP_PCT } from "@/lib/policy";

const COLOR_CLS: Record<string, string> = {
  green: "bg-green-100 text-green-800",
  orange: "bg-orange-100 text-orange-800",
  red: "bg-red-100 text-red-800",
  gray: "bg-gray-100 text-gray-500",
};

function money(n: number, currency: string) {
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function BudgetBadge({ pctUsed }: { pctUsed: number | null }) {
  if (pctUsed == null) return null;
  return (
    <span className={`rounded px-2 py-0.5 text-xs ${COLOR_CLS[capColor(pctUsed)]}`}>
      {Math.round(pctUsed)}% of cap
    </span>
  );
}

export function budgetSummary(budget: BranchBudget): string {
  if (budget.ibv == null) return "No IBV set yet";
  return `${Math.round(budget.pctUsed ?? 0)}% of cap used`;
}

export function BudgetPanel({ budget, currency }: { budget: BranchBudget; currency: string }) {
  if (budget.ibv == null) {
    return (
      <p className="text-gray-500">
        No Initial Branch Valuation (IBV) set for this branch yet — the {SETUP_CAP_PCT}% setup cost cap can&apos;t be
        tracked until one is. Set it in Setup.
      </p>
    );
  }

  const color = capColor(budget.pctUsed);

  return (
    <div>
      <div className="mb-4 flex items-center justify-end">
        <span className={`rounded px-2 py-1 text-xs font-medium ${COLOR_CLS[color]}`}>
          {budget.pctUsed != null ? `${Math.round(budget.pctUsed)}% used` : "—"}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full ${color === "red" ? "bg-red-500" : color === "orange" ? "bg-orange-500" : "bg-green-500"}`}
          style={{ width: `${Math.min(100, Math.max(0, budget.pctUsed ?? 0))}%` }}
        />
      </div>

      <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
        <Stat label="IBV" value={money(budget.ibv, currency)} />
        <Stat label={`Setup cost cap (${SETUP_CAP_PCT}%)`} value={money(budget.setupCostCap!, currency)} />
        <Stat label={`Contingency (${CONTINGENCY_PCT}%)`} value={money(budget.contingencyReserve!, currency)} />
        <Stat label={`Overshoot buffer (${OVERSHOOT_BUFFER_PCT}%)`} value={money(budget.overshootBuffer!, currency)} />
        <Stat label="Cumulative setup spend" value={money(budget.cumulativeSpend, currency)} />
        <Stat label="— of which HQ surcharge" value={money(budget.hqSurcharge, currency)} />
        <Stat
          label="Remaining budget"
          value={money(budget.remaining!, currency)}
          negative={budget.remaining != null && budget.remaining < 0}
        />
      </div>

      {budget.usesEstimate && (
        <p className="mt-4 rounded bg-blue-50 p-2 text-xs text-blue-900">
          Includes an estimated currency conversion for one or more payments not yet paid — the real
          figure will replace it once the Accountant records the actual amount.
        </p>
      )}
      {budget.missingCount > 0 && (
        <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-900">
          {budget.missingCount} payment{budget.missingCount === 1 ? "" : "s"} awaiting a currency figure —
          not yet counted in this total. Add an estimate on the payment to include it.
        </p>
      )}

      {budget.hqFundedByAccount.length > 0 && (
        <div className="mt-4 border-t border-black/10 pt-3">
          <p className="mb-2 text-xs font-medium text-gray-600">HQ funded to date (at cost, per account)</p>
          <div className="flex flex-wrap gap-2">
            {budget.hqFundedByAccount.map((a) => (
              <span key={a.account} className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-700">
                {a.account}: {money(a.atCost, currency)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`font-medium ${negative ? "text-red-700" : ""}`}>{value}</div>
    </div>
  );
}
