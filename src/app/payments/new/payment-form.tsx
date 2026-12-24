"use client";

import { useMemo, useState } from "react";
import { createPayment } from "./actions";
import { HQ_SURCHARGE_PCT } from "@/lib/policy";
import { computeReimbursement, basisLabel, isForeign, type FundingSource } from "@/lib/reimbursement";
import NumberInput from "@/app/number-input";

type Branch = {
  id: string;
  branch_id: string;
  branch_name: string;
  country: string;
  owning_entity: string;
  local_currency: string | null;
};
type Category = { name: string; surchargeable_default: boolean };
type Threshold = { country: string; currency: string; threshold_amount: number };
type CompanyCard = { card_label: string; holder_name: string | null };

const field = "w-full rounded border border-black/20 bg-white px-3 py-2 text-black";
const label = "mb-1 block text-sm text-gray-600";

export default function PaymentForm({
  branches,
  categories,
  thresholds,
  currencies,
  hqAccounts,
  companyCards,
  initialBranchId,
}: {
  branches: Branch[];
  categories: Category[];
  thresholds: Threshold[];
  currencies: string[];
  hqAccounts: string[];
  companyCards: CompanyCard[];
  initialBranchId?: string;
}) {
  const [branchId, setBranchId] = useState(
    (initialBranchId && branches.some((b) => b.id === initialBranchId) ? initialBranchId : branches[0]?.id) ?? "",
  );
  const [funding, setFunding] = useState<FundingSource>("hq_entity");
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [categoryName, setCategoryName] = useState(categories[0]?.name ?? "");
  const [physical, setPhysical] = useState(categories[0]?.surchargeable_default ?? false);
  const [amount, setAmount] = useState(0);
  const [currency, setCurrency] = useState(currencies[0] ?? "");
  const [estimatedLocal, setEstimatedLocal] = useState("");

  const norm = (s?: string) => (s ?? "").trim().toLowerCase();
  const branch = branches.find((b) => b.id === branchId);
  const threshold = thresholds.find((t) => norm(t.country) === norm(branch?.country));
  const foreign = isForeign(currency, branch?.local_currency);

  // When category changes, adopt its default physical-asset answer.
  const onCategoryChange = (name: string) => {
    setCategoryName(name);
    const cat = categories.find((c) => c.name === name);
    if (cat) setPhysical(cat.surchargeable_default);
  };

  const reimb = useMemo(
    () => computeReimbursement(funding, amount, physical),
    [funding, amount, physical],
  );
  // FD threshold can only be judged in the branch's own currency. Foreign
  // payments are settled at the bank's rate at payment time, so we can't check
  // it here — that's deferred to the payment step.
  const overThreshold = !foreign && threshold ? amount >= Number(threshold.threshold_amount) : false;

  return (
    <form action={createPayment} className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
      <div className="grid gap-3">
        <div>
          <label className={label}>Branch</label>
          <select name="branch_id" value={branchId} onChange={(e) => setBranchId(e.target.value)} className={field}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.branch_id} — {b.branch_name} ({b.country})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={label}>Payee / vendor</label>
          <input name="payee" required placeholder="e.g. Example Renovation Ltd" className={field} />
        </div>

        <div>
          <label className={label}>Payment category</label>
          <select name="category" value={categoryName} onChange={(e) => onCategoryChange(e.target.value)} className={field}>
            {categories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={label}>Item / description</label>
          <input name="item_description" placeholder="e.g. Contractor first progress payment" className={field} />
        </div>

        <div className="grid grid-cols-[1fr_110px] gap-2">
          <div>
            <label className={label}>Amount</label>
            <NumberInput
              name="amount"
              step="0.01"
              required
              value={amount || ""}
              onChange={(e) => setAmount(Number(e.target.value))}
              className={field}
            />
          </div>
          <div>
            <label className={label}>Currency</label>
            <select
              name="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={field}
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {foreign && (
          <div>
            <label className={label}>
              Estimated {branch?.local_currency} amount <span className="text-gray-400">(optional, rough guess)</span>
            </label>
            <NumberInput
              name="estimated_local_amount"
              step="0.01"
              value={estimatedLocal}
              onChange={(e) => setEstimatedLocal(e.target.value)}
              placeholder={`e.g. rough ${branch?.local_currency} amount`}
              className={field}
            />
            <p className="mt-1 text-xs text-gray-500">
              Not the real amount — just enough to show up in the branch budget dashboard until the
              Accountant enters the actual figure at payment time.
            </p>
          </div>
        )}

        <div>
          <label className={label}>Funding source</label>
          <select
            name="funding_source"
            value={funding}
            onChange={(e) => {
              const value = e.target.value as FundingSource;
              setFunding(value);
              // A Named Individual pays personally (cash, e-wallet, their own
              // account) -- neither Bank Transfer nor Company Card is true,
              // so default to the option that actually describes it.
              if (value === "individual") setPaymentMethod("individual_account");
              else if (paymentMethod === "individual_account") setPaymentMethod("bank_transfer");
            }}
            className={field}
          >
            <option value="hq_entity">HQ Entity</option>
            <option value="individual">Named individual</option>
            <option value="owning_entity">Owning entity itself</option>
          </select>
        </div>

        {funding === "individual" && (
          <div>
            <label className={label}>Individual&apos;s name</label>
            <input name="individual_name" required placeholder="e.g. Sam Lee" className={field} />
          </div>
        )}

        {funding === "hq_entity" && (
          <>
            <div>
              <label className={label}>Which HQ account paid?</label>
              {hqAccounts.length ? (
                <select name="hq_funding_account" defaultValue={hqAccounts[0]} className={field}>
                  {hqAccounts.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  No HQ funding accounts set up yet — add one in Setup first.
                </p>
              )}
            </div>
            <label className="flex items-center gap-2 rounded border border-black/15 bg-white px-3 py-2 text-black">
              <input
                type="checkbox"
                name="physical_asset"
                checked={physical}
                onChange={(e) => setPhysical(e.target.checked)}
              />
              <span className="text-sm">
                Physical asset for the branch — applies the {HQ_SURCHARGE_PCT}% surcharge
              </span>
            </label>
          </>
        )}

        <div>
          <label className={label}>Payment method</label>
          <select
            name="payment_method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className={field}
          >
            <option value="bank_transfer">Bank transfer (Accountant executes)</option>
            <option value="company_card">Company card (self-executed)</option>
            <option value="individual_account">Individual&apos;s account (self-paid)</option>
          </select>
        </div>

        {paymentMethod === "company_card" && (
          <div>
            <label className={label}>Which card was used?</label>
            {companyCards.length ? (
              <select name="company_card" defaultValue={companyCards[0].card_label} className={field}>
                {companyCards.map((c) => (
                  <option key={c.card_label} value={c.card_label}>
                    {c.card_label}
                    {c.holder_name ? ` — ${c.holder_name}` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                No company cards set up yet — add one in Setup first.
              </p>
            )}
          </div>
        )}

        <div>
          <label className={label}>
            Notes / remarks
            {paymentMethod === "individual_account" && (
              <span className="text-red-600"> — required: reimbursement details</span>
            )}
          </label>
          <textarea
            name="notes"
            rows={2}
            required={paymentMethod === "individual_account"}
            placeholder={
              paymentMethod === "individual_account"
                ? "The individual's bank account (or e-wallet) details, so the Accountant knows where to send the reimbursement"
                : "e.g. vendor's bank account details if not on the receipt"
            }
            className={field}
          />
        </div>

        <div>
          <label className={label}>Document type</label>
          <select name="document_type" defaultValue="Quotation" className={field}>
            <option value="Quotation">Quotation (not tax-claimable)</option>
            <option value="Invoice">Invoice (tax-claimable)</option>
            <option value="Receipt">Receipt (tax-claimable)</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label className={label}>Documents</label>
          <input
            name="documents"
            type="file"
            multiple
            required
            accept=".pdf,.jpg,.jpeg,.png,.heic"
            className={field}
          />
          <p className="mt-1 text-xs text-gray-500">
            At least one document is required before a payment can be submitted.
          </p>
        </div>

        <button type="submit" className="mt-2 rounded bg-black px-4 py-2 text-white">
          Submit payment
        </button>
      </div>

      {/* Live computed panel */}
      <div className="h-fit rounded-xl bg-gray-50 p-4 text-sm">
        <p className="mb-3 font-medium text-gray-700">Computed automatically</p>
        <Row k="Owning entity">{branch?.owning_entity ?? "—"}</Row>
        <Row k="Reimbursement required">{funding === "owning_entity" ? "No" : "Yes"}</Row>
        <Row k="Basis">{basisLabel(reimb.basis)}</Row>
        <Row k="Amount owed">
          {foreign
            ? "—"
            : reimb.amount > 0
              ? `${(Math.round(reimb.amount * 100) / 100).toLocaleString()}`
              : "—"}
        </Row>

        {foreign && (
          <div className="mt-3 rounded bg-blue-50 p-2 text-xs text-blue-900">
            Foreign-currency payment ({currency} vs branch {branch?.local_currency}). The actual{" "}
            {branch?.local_currency} amount, reimbursement, and FD check are all set when the
            Accountant records the payment at the bank&apos;s rate.
          </div>
        )}

        <div className="mt-3 flex items-center justify-between border-t border-black/10 pt-3">
          <span className="text-gray-600">FD approval</span>
          <span
            className={`rounded px-2 py-1 text-xs ${
              foreign
                ? "bg-gray-100 text-gray-600"
                : overThreshold
                  ? "bg-amber-100 text-amber-800"
                  : "bg-green-100 text-green-800"
            }`}
          >
            {foreign
              ? "Set at payment"
              : overThreshold && threshold
                ? `Required — ${threshold.currency} ${Number(threshold.threshold_amount).toLocaleString()} or more`
                : "Not required"}
          </span>
        </div>
      </div>
    </form>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-black/5 py-2">
      <span className="text-gray-600">{k}</span>
      <span className="font-medium">{children}</span>
    </div>
  );
}
