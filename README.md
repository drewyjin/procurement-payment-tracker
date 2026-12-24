# Procurement & Payment Tracker

A web app that takes a branch payment from request, through approval, to paid and
reimbursed. It is built for a business with several branches, where head office
often pays first and the branch repays it later.

This is a portfolio version. The company, branch and account names, percentages,
approval limits and exchange rates in it are made-up examples.

![Dashboard comparing four branches against their setup cost cap](docs/screenshots/dashboard.png)

## What it does

- **Payment requests** with a required document (quotation, invoice or receipt).
- **Approvals.** Payments at or above a per-country limit go to the Finance
  Director. An Accountant's own submissions always do, and Accountants can't
  mark their own submissions as paid.
- **Foreign-currency payments.** The real local amount is recorded when the bank
  settles it. Until then an estimate can be used, for budgeting only.
- **Reimbursements.** Works out what each branch owes head office or an
  individual, and records the repayment.
- **Branch budgets.** Spend against a setup cost cap, for one branch or all of
  them side by side.
- **Reports.** Inter-company ledger, missing invoices, and Excel export in any
  currency that has a rate set.
- **Emails** when a payment needs someone, with a repeat reminder every 3 days.
- **Audit log** of each payment's changes.

## Screens

**A payment waiting for the Finance Director**

![Payment page with approve, reject and pay buttons](docs/screenshots/approval.png)

**One branch and its payments**

![Branch page with budget, payer breakdown and payment list](docs/screenshots/branch.png)

**Who owes whom across branches**

![Inter-company ledger](docs/screenshots/ledger.png)

## Roles

| Role | Can do |
| --- | --- |
| Procurement | Submit payments, manage branches and categories |
| Accountant | Submit payments, mark approved ones paid, record repayments |
| Finance Director | Approve, reject and pay |
| Admin | Everything, including user roles, approval limits and exchange rates |

Signing in is not enough to see anything: the database refuses anyone without a
role (row-level security, migration `0021`). The approval and payment
rules are enforced in the database too, not only on screen (migration `0022`), so
calling the API directly can't skip an approval.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS, and Supabase (Postgres, Google
sign-in, file storage). Optional: Gmail for email, Google Drive for filing.

## Running it

1. Create a Supabase project and turn on Google sign-in.
2. In `supabase/migrations/0001_setup_tables.sql`, change `admin@example.com` to
   your own Google email. Then run every file in that folder, in number order.
3. Copy `.env.example` to `.env.local` and fill in the Supabase values.
4. Run:

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

### With made-up data on your own computer

With Docker running, `npx supabase start` builds a local database from the
migrations and fills it with the demo data in `supabase/seed.sql` (the data shown
above). It prints the values for `.env.local`. Signing in still needs a Google
client added to `supabase/config.jsonc`. The demo documents are names only, so
their links don't open.

The example percentages live in `src/lib/policy.ts`.
