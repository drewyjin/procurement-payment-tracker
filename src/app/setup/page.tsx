import { SETUP_CAP_PCT } from "@/lib/policy";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { addBranch, addCategory, addThreshold, addHqAccount, addCompanyCard, addExchangeRate } from "./actions";
import BranchRow from "./branch-row";
import CategoryRow from "./category-row";
import ThresholdRow from "./threshold-row";
import HqAccountRow from "./hq-account-row";
import CompanyCardRow from "./company-card-row";
import ExchangeRateRow from "./exchange-rate-row";
import NumberInput from "../number-input";
import SafeForm from "./safe-form";

const inputCls = "rounded border border-black/20 bg-white px-3 py-2 text-black";

export default async function SetupPage() {
  const { email, role } = await getCurrentUserRole();
  if (!email) redirect("/");

  // Only Procurement and Admin manage setup.
  if (role !== "admin" && role !== "procurement") {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-2 text-lg font-medium">You don&apos;t have access to Setup.</p>
        <p className="text-gray-500">Signed in as {email}, role: {role ?? "none"}</p>
        <Link href="/" className="underline">Back to home</Link>
      </main>
    );
  }

  const isAdmin = role === "admin";
  const supabase = await createClient();

  const [{ data: branches }, { data: categories }, { data: thresholds }, { data: allThresholdCountries }, { data: hqAccounts }, { data: companyCards }, { data: exchangeRates }] =
    await Promise.all([
      supabase.from("branches").select("*").order("branch_id"),
      supabase.from("payment_categories").select("*").order("name"),
      isAdmin
        ? supabase.from("fd_thresholds").select("*").order("country")
        : Promise.resolve({ data: null }),
      // Countries come from FD Thresholds (Admin-managed) so a branch can
      // never be set to a country with no approval threshold configured,
      // and Local Currency always follows Country rather than being typed
      // separately (see currencyForCountry in ./actions.ts).
      supabase.from("fd_thresholds").select("country").order("country"),
      supabase.from("hq_funding_accounts").select("*").order("account_id"),
      supabase.from("company_cards").select("*").order("card_label"),
      isAdmin
        ? supabase.from("exchange_rates").select("*").order("currency")
        : Promise.resolve({ data: null }),
    ]);

  const countries = [...new Set((allThresholdCountries ?? []).map((t) => t.country))];
  const hqEntities = [
    ...new Set(
      [...(branches ?? []).map((b) => b.hq_entity), ...(hqAccounts ?? []).map((a) => a.hq_entity)].filter(
        (v): v is string => !!v,
      ),
    ),
  ];

  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="mb-8 text-xl font-semibold">Setup</h1>

      {/* Branches & Entities */}
      <section className="mb-12">
        <h2 className="mb-3 font-medium">Branches &amp; Entities</h2>
        <table className="mb-4 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              <th className="py-2 pr-4">Branch ID</th>
              <th className="py-2 pr-4">Branch Name</th>
              <th className="py-2 pr-4">Country</th>
              <th className="py-2 pr-4">Owning Entity</th>
              <th className="py-2 pr-4">HQ Entity</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Local Currency</th>
              <th className="py-2 pr-4">IBV</th>
              <th className="py-2 pr-4">Official Branch Code</th>
              {isAdmin && <th className="py-2 pr-4">Drive Folder Link</th>}
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {branches?.map((b) => (
              <BranchRow
                key={b.id}
                id={b.id}
                branch_id={b.branch_id}
                branch_name={b.branch_name}
                country={b.country}
                owning_entity={b.owning_entity}
                status={b.status}
                official_branch_code={b.official_branch_code}
                local_currency={b.local_currency}
                ibv={b.ibv}
                hq_entity={b.hq_entity}
                drive_folder_link={b.drive_folder_link}
                isAdmin={isAdmin}
                countries={countries}
                hqEntities={hqEntities}
              />
            ))}
            {!branches?.length && (
              <tr>
                <td colSpan={isAdmin ? 11 : 10} className="py-4 text-gray-500">No branches added yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mb-4 text-xs text-gray-500">
          IBV = Initial Branch Valuation, in the branch&apos;s local currency. Sets the {SETUP_CAP_PCT}% setup cost cap tracked on the branch&apos;s page.
          Local Currency isn&apos;t entered separately — it&apos;s always whatever currency is set on that country&apos;s FD Approval Threshold.
        </p>

        <SafeForm action={addBranch} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <input name="branch_id" placeholder="Branch ID (e.g. TH-RIVERSIDE)" required className={inputCls} />
          <input name="branch_name" placeholder="Branch Name" required className={inputCls} />
          <select name="country" required defaultValue="" className={inputCls}>
            <option value="" disabled>
              Country
            </option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input name="owning_entity" placeholder="Owning Entity (e.g. NWT1)" required className={inputCls} />
          <input name="owning_entity_full_name" placeholder="Owning Entity Full Name" className={inputCls} />
          <input name="hq_entity" list="hq-entities" placeholder="HQ Entity" className={inputCls} />
          <NumberInput name="ibv" step="0.01" placeholder="IBV (Initial Branch Valuation)" className={inputCls} />
          <input name="official_branch_code" placeholder="Official Branch Code (if known)" className={inputCls} />
          <select name="status" defaultValue="Opening" className={inputCls}>
            <option value="Active">Active</option>
            <option value="Opening">Opening</option>
            <option value="Closed">Closed</option>
          </select>
          <button type="submit" className="rounded bg-black px-4 py-2 text-white">Add Branch</button>
        </SafeForm>
        <datalist id="hq-entities">
          {hqEntities.map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
        {!countries.length && (
          <p className="mt-2 text-xs text-amber-700">
            No countries available yet — ask an Admin to add at least one FD Approval Threshold
            first (Setup, further down the page for Admins) before a branch can be added.
          </p>
        )}
      </section>

      {/* Payment Categories */}
      <section className="mb-12">
        <h2 className="mb-3 font-medium">Payment Categories</h2>
        <ul className="mb-4">
          {categories?.map((c) => (
            <CategoryRow key={c.id} id={c.id} name={c.name} />
          ))}
        </ul>
        <SafeForm action={addCategory} className="flex gap-2">
          <input name="name" placeholder="New category" required className={`flex-1 ${inputCls}`} />
          <button type="submit" className="rounded bg-black px-4 py-2 text-white">Add</button>
        </SafeForm>
      </section>

      {/* HQ Funding Accounts */}
      <section className="mb-12">
        <h2 className="mb-3 font-medium">HQ Funding Accounts</h2>
        <table className="mb-4 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              <th className="py-2 pr-4">Account ID</th>
              <th className="py-2 pr-4">HQ Entity</th>
              <th className="py-2 pr-4">Description</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {hqAccounts?.map((a) => (
              <HqAccountRow
                key={a.id}
                id={a.id}
                account_id={a.account_id}
                hq_entity={a.hq_entity}
                description={a.description}
                status={a.status}
                hqEntities={hqEntities}
              />
            ))}
            {!hqAccounts?.length && (
              <tr>
                <td colSpan={5} className="py-4 text-gray-500">No HQ funding accounts added yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        <SafeForm action={addHqAccount} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <input name="account_id" placeholder="Account ID (e.g. HQ-001)" required className={inputCls} />
          <input name="hq_entity" list="hq-entities" placeholder="HQ Entity" className={inputCls} />
          <input name="description" placeholder="e.g. Example Bank — Current Account" className={inputCls} />
          <button type="submit" className="rounded bg-black px-4 py-2 text-white">Add</button>
        </SafeForm>
      </section>

      {/* Company Cards */}
      <section className="mb-12">
        <h2 className="mb-3 font-medium">Company Cards</h2>
        <table className="mb-4 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 text-gray-500">
              <th className="py-2 pr-4">Card Label</th>
              <th className="py-2 pr-4">Holder</th>
              <th className="py-2 pr-4">HQ Entity</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {companyCards?.map((c) => (
              <CompanyCardRow
                key={c.id}
                id={c.id}
                card_label={c.card_label}
                holder_name={c.holder_name}
                hq_entity={c.hq_entity}
                status={c.status}
                hqEntities={hqEntities}
              />
            ))}
            {!companyCards?.length && (
              <tr>
                <td colSpan={5} className="py-4 text-gray-500">No company cards added yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mb-4 text-xs text-gray-500">
          Which funding account settles a card can change over time — that&apos;s still picked per
          payment as the HQ Funding Account. This list just records who holds which card, and which
          entity issued it.
        </p>
        <SafeForm action={addCompanyCard} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <input name="card_label" placeholder="Card Label (e.g. ending 1234)" required className={inputCls} />
          <input name="holder_name" placeholder="Holder Name (e.g. Alex Tan)" className={inputCls} />
          <select name="hq_entity" defaultValue="" className={inputCls}>
            <option value="">HQ Entity (optional)</option>
            {hqEntities.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded bg-black px-4 py-2 text-white">Add</button>
        </SafeForm>
        {!hqEntities.length && (
          <p className="mt-2 text-xs text-amber-700">
            No HQ Entities available yet — add one via a Branch or HQ Funding Account first if you
            want to tag cards by entity.
          </p>
        )}
      </section>

      {/* FD Approval Thresholds — Admin only */}
      {isAdmin && (
        <section>
          <h2 className="mb-3 font-medium">FD Approval Thresholds</h2>
          <table className="mb-4 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 text-gray-500">
                <th className="py-2 pr-4">Country</th>
                <th className="py-2 pr-4">Currency</th>
                <th className="py-2 pr-4">Amount above which FD approval is required</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {thresholds?.map((t) => (
                <ThresholdRow
                  key={t.id}
                  id={t.id}
                  country={t.country}
                  currency={t.currency}
                  threshold_amount={t.threshold_amount}
                />
              ))}
            </tbody>
          </table>
          <SafeForm action={addThreshold} className="flex gap-2">
            <input name="country" placeholder="Country" required className={inputCls} />
            <input name="currency" placeholder="Currency (e.g. SGD)" required className={`w-32 ${inputCls}`} />
            <NumberInput name="threshold_amount" placeholder="Amount" required className={`w-32 ${inputCls}`} />
            <button type="submit" className="rounded bg-black px-4 py-2 text-white">Add</button>
          </SafeForm>
        </section>
      )}

      {/* Exchange Rates — Admin only */}
      {isAdmin && (
        <section className="mt-12">
          <h2 className="mb-3 font-medium">Exchange Rates</h2>
          <p className="mb-3 text-xs text-gray-500">
            Manually maintained — look up a current rate and type it in whenever you want to update it.
            Stored as &quot;units of that currency per 1 MYR&quot; (MYR is the anchor). Used for the reporting-currency
            totals on Excel exports and the All Payments page.
          </p>
          <table className="mb-4 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 text-gray-500">
                <th className="py-2 pr-4">Currency</th>
                <th className="py-2 pr-4">Units per 1 MYR</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {exchangeRates?.map((r) => (
                <ExchangeRateRow key={r.id} id={r.id} currency={r.currency} rate_per_myr={r.rate_per_myr} />
              ))}
              {!exchangeRates?.length && (
                <tr>
                  <td colSpan={3} className="py-4 text-gray-500">No exchange rates added yet.</td>
                </tr>
              )}
            </tbody>
          </table>
          <SafeForm action={addExchangeRate} className="flex gap-2">
            <input name="currency" placeholder="Currency (e.g. SGD)" required className={`w-32 ${inputCls}`} />
            <NumberInput name="rate_per_myr" step="0.0001" placeholder="Units per 1 MYR" required className={`w-32 ${inputCls}`} />
            <button type="submit" className="rounded bg-black px-4 py-2 text-white">Add</button>
          </SafeForm>
        </section>
      )}
    </main>
  );
}
