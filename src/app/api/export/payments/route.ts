import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserRole } from "@/lib/supabase/roles";
import { basisLabel } from "@/lib/reimbursement";
import { convertAmount, ratesToMap } from "@/lib/exchange";

// On-demand snapshot only -- deliberately no auto-synced second copy of the
// data. Every export is generated fresh from live data
// at the moment it's clicked, so there's never a second "real" source of
// truth sitting somewhere getting stale.

const STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted",
  pending_fd_approval: "Pending FD approval",
  pending_payment: "Pending payment",
  paid: "Paid",
  complete: "Complete",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const FD_LABEL: Record<string, string> = {
  pending: "Pending",
  yes: "Approved",
  no: "Rejected",
};

function fundedBy(p: {
  funding_source: string;
  individual_name: string | null;
  hq_funding_account: string | null;
  branches: { owning_entity: string; owning_entity_full_name: string | null } | null;
}) {
  if (p.funding_source === "owning_entity") {
    return p.branches?.owning_entity_full_name || p.branches?.owning_entity || "Owning entity";
  }
  if (p.funding_source === "hq_entity") return p.hq_funding_account ? `HQ (${p.hq_funding_account})` : "HQ";
  return p.individual_name ?? "Individual";
}

export async function GET(request: Request) {
  const { email } = await getCurrentUserRole();
  if (!email) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const branchId = params.get("branch");
  const reportingCurrency = (params.get("currency") ?? "MYR").toUpperCase();

  const supabase = await createClient();
  let query = supabase
    .from("payments")
    .select(
      "payment_id, payee, category, item_description, amount, currency, local_currency, local_amount, funding_source, individual_name, hq_funding_account, payment_method, company_card, physical_asset, reimbursement_basis, reimbursement_amount, owed_to, reimbursement_status, requires_fd_approval, fd_approved, fd_approved_by, payment_status, paid_by, payment_date, notes, submitted_by, created_at, branches(branch_name, country, owning_entity, owning_entity_full_name)",
    )
    .order("created_at", { ascending: false });
  if (branchId) query = query.eq("branch_id", branchId);

  const [{ data: payments, error }, { data: rateRows }] = await Promise.all([
    query,
    supabase.from("exchange_rates").select("currency, rate_per_myr"),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rates = ratesToMap(rateRows ?? []);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Payments");

  sheet.columns = [
    { header: "Payment ID", key: "payment_id", width: 18 },
    { header: "Branch", key: "branch", width: 20 },
    { header: "Country", key: "country", width: 14 },
    { header: "Payee", key: "payee", width: 24 },
    { header: "Category", key: "category", width: 22 },
    { header: "Item / Description", key: "item_description", width: 30 },
    { header: "Amount", key: "amount", width: 14 },
    { header: "Currency", key: "currency", width: 10 },
    { header: "Local Amount", key: "local_amount", width: 14 },
    { header: "Local Currency", key: "local_currency", width: 12 },
    { header: `Amount (${reportingCurrency})`, key: "reporting_amount", width: 16 },
    { header: "Funded By", key: "funded_by", width: 22 },
    { header: "Payment Method", key: "payment_method", width: 20 },
    { header: "Company Card", key: "company_card", width: 14 },
    { header: "Physical Asset", key: "physical_asset", width: 12 },
    { header: "Reimbursement Basis", key: "reimb_basis", width: 18 },
    { header: "Reimbursement Amount", key: "reimb_amount", width: 18 },
    { header: "Owed To", key: "owed_to", width: 18 },
    { header: "Reimbursement Status", key: "reimb_status", width: 16 },
    { header: "FD Approval Required", key: "fd_required", width: 16 },
    { header: "FD Status", key: "fd_status", width: 12 },
    { header: "FD Approved By", key: "fd_approved_by", width: 22 },
    { header: "Payment Status", key: "payment_status", width: 16 },
    { header: "Paid By", key: "paid_by", width: 22 },
    { header: "Payment Date", key: "payment_date", width: 14 },
    { header: "Notes / Remarks", key: "notes", width: 30 },
    { header: "Submitted By", key: "submitted_by", width: 22 },
    { header: "Submitted On", key: "created_at", width: 14 },
  ];
  sheet.getRow(1).font = { bold: true };

  let reportingTotal = 0;
  let unconvertedCount = 0;

  for (const p of payments ?? []) {
    const branch = Array.isArray(p.branches) ? p.branches[0] : p.branches;
    // Convert from the real bank-settled local amount when known; otherwise
    // the invoice amount (same-currency payments, or foreign ones not yet paid).
    const sourceAmount = p.local_amount != null ? Number(p.local_amount) : Number(p.amount);
    const sourceCurrency = p.local_amount != null ? (p.local_currency ?? p.currency) : p.currency;
    const reportingAmount = convertAmount(sourceAmount, sourceCurrency, reportingCurrency, rates);
    if (reportingAmount == null) unconvertedCount++;
    else reportingTotal += reportingAmount;

    sheet.addRow({
      payment_id: p.payment_id,
      branch: branch?.branch_name ?? "—",
      country: branch?.country ?? "—",
      payee: p.payee,
      category: p.category,
      item_description: p.item_description ?? "",
      amount: Number(p.amount),
      currency: p.currency,
      local_amount: p.local_amount != null ? Number(p.local_amount) : "",
      local_currency: p.local_currency ?? "",
      reporting_amount: reportingAmount ?? "No rate set",
      funded_by: fundedBy({ ...p, branches: branch }),
      payment_method: p.payment_method,
      company_card: p.company_card ?? "",
      physical_asset: p.physical_asset == null ? "" : p.physical_asset ? "Yes" : "No",
      reimb_basis: basisLabel(p.reimbursement_basis),
      reimb_amount: Number(p.reimbursement_amount),
      owed_to: p.owed_to ?? "",
      reimb_status: p.reimbursement_status,
      fd_required: p.requires_fd_approval ? "Yes" : "No",
      fd_status: p.requires_fd_approval ? (FD_LABEL[p.fd_approved] ?? p.fd_approved) : "",
      fd_approved_by: p.fd_approved_by ?? "",
      payment_status: STATUS_LABEL[p.payment_status] ?? p.payment_status,
      paid_by: p.paid_by ?? "",
      payment_date: p.payment_date ? new Date(p.payment_date).toLocaleDateString() : "",
      notes: p.notes ?? "",
      submitted_by: p.submitted_by ?? "",
      created_at: new Date(p.created_at).toLocaleDateString(),
    });
  }

  if (payments?.length) {
    sheet.addRow({});
    const totalRow = sheet.addRow({
      item_description: `Total (${reportingCurrency})`,
      reporting_amount: reportingTotal,
    });
    totalRow.font = { bold: true };
    if (unconvertedCount > 0) {
      sheet.addRow({
        item_description: `${unconvertedCount} payment(s) excluded — no exchange rate set for their currency`,
      }).font = { italic: true, color: { argb: "FF888888" } };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const filename = `payments-export-${new Date().toISOString().slice(0, 10)}.xlsx`;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
