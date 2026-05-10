import { useState, useCallback, useEffect, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { query } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileSpreadsheet, Printer, RefreshCw, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface SlipRow {
  EmployeeId: number; PersonName: string; StaffNo: string; NationalId: string;
  PinNo: string; NssfNo: string; ShifNo: string; BankAccNo: string;
  BankName: string; DepartmentName: string; PositionName: string;
  Basic: number; Overtime: number; HouseAllow: number; LeaveAllow: number;
  MedAllow: number; OtherAllow: number; Bonus: number; Gross: number;
  NSSF: number; PAYE: number; SHIF: number; HousingLevy: number;
  Advance: number; ElecWater: number; Loan: number; StaffUnion: number;
  OtherDed: number; TotalDed: number; NetSalary: number;
}

function PayslipView({ slip, companyName, companyAddress, monthName, year }: { slip: SlipRow, companyName: string, companyAddress: string, monthName: string, year: number }) {
  const earnings = ([
    ["Basic Salary", slip.Basic], ["House Allowance", slip.HouseAllow],
    ["Leave Allowance", slip.LeaveAllow], ["Medical Allowance", slip.MedAllow],
    ["Other Allowances", slip.OtherAllow], ["Overtime", slip.Overtime], ["Bonus", slip.Bonus],
  ] as [string, number][]).filter(([, v]) => v > 0);

  const deductions = ([
    ["PAYE", slip.PAYE], ["NSSF", slip.NSSF], ["SHIF", slip.SHIF],
    ["Housing Levy", slip.HousingLevy], ["Advance", slip.Advance],
    ["Electricity & Water", slip.ElecWater], ["Loan Repayment", slip.Loan],
    ["Staff Union", slip.StaffUnion], ["Other Deductions", slip.OtherDed],
  ] as [string, number][]).filter(([, v]) => v > 0);

  const maxRows = Math.max(earnings.length, deductions.length);
  const ep = [...earnings, ...Array(maxRows - earnings.length).fill(["", 0])];
  const dp = [...deductions, ...Array(maxRows - deductions.length).fill(["", 0])];

  return (
    <Card 
      className="overflow-hidden max-w-3xl mx-auto border border-border shadow-none rounded-none text-foreground bg-background print:border-none print:shadow-none"
      style={{ overflow: undefined }}
    >
      <CardContent className="p-0">
        {/* Header */}
        <div className="flex justify-between items-start px-8 py-5 border-b-2 border-foreground">
          <div>
            <h2 className="text-base font-bold uppercase tracking-widest">{companyName || 'Company Name'}</h2>
            <p className="text-[10px] text-muted-foreground mt-0.5">{companyAddress || 'address'}</p>
          </div>
          <div className="text-right">
            <p className="text-[9px] uppercase tracking-widest text-muted-foreground">Pay Advice</p>
            <p className="text-sm font-bold mt-0.5">{monthName} {year}</p>
          </div>
        </div>

        {/* Employee Details */}
        <table className="w-full border-b border-border text-[10.5px]">
          <tbody>
            {([
              [["Employee Name", slip.PersonName], ["Staff No.", slip.StaffNo || "—"]],
              [["Department", slip.DepartmentName || "—"], ["Position", slip.PositionName || "—"]],
              [["KRA PIN", slip.PinNo || "—"], ["NSSF No.", slip.NssfNo || "—"]],
              [["Bank", slip.BankName || "—"], ["Account No.", slip.BankAccNo || "—"]],
            ] as [[string, string], [string, string]][]).map(([left, right], i) => (
              <tr key={i}>
                <td className="px-6 py-1.5 text-muted-foreground w-[14%] whitespace-nowrap">{left[0]}</td>
                <td className="px-2 py-1.5 font-semibold w-[36%]">{left[1]}</td>
                <td className="px-6 py-1.5 text-muted-foreground w-[14%] whitespace-nowrap">{right[0]}</td>
                <td className="px-2 py-1.5 font-semibold w-[36%]">{right[1]}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Earnings & Deductions */}
        <div className="grid grid-cols-2 divide-x divide-border">
          {/* Earnings */}
          <div>
            <div className="px-6 py-1.5 border-b border-border text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
              Earnings
            </div>
            <table className="w-full">
              <tbody>
                {ep.map(([label, value], i) => (
                  <tr key={i} className="border-b border-border/40">
                    <td className="px-6 py-1.5 text-[10.5px]">{label as string}</td>
                    <td className="px-6 py-1.5 text-right font-mono text-[10.5px] font-semibold">
                      {label ? fmt(value as number) : ''}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-border bg-muted/30 print:bg-transparent">
                  <td className="px-6 py-2 text-[11px] font-bold">Gross Pay</td>
                  <td className="px-6 py-2 text-right font-mono text-[11px] font-bold">{fmt(slip.Gross)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Deductions */}
          <div>
            <div className="px-6 py-1.5 border-b border-border text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
              Deductions
            </div>
            <table className="w-full">
              <tbody>
                {dp.map(([label, value], i) => (
                  <tr key={i} className="border-b border-border/40">
                    <td className="px-6 py-1.5 text-[10.5px]">{label as string}</td>
                    <td className="px-6 py-2 text-right font-mono text-[10.5px] font-semibold">
                      {label ? fmt(value as number) : ''}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-border bg-muted/30 print:bg-transparent">
                  <td className="px-6 py-2 text-[11px] font-bold">Total Deductions</td>
                  <td className="px-6 py-2 text-right font-mono text-[11px] font-bold">{fmt(slip.TotalDed)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Net Pay */}
        <div className="flex justify-between items-center px-6 py-3 border-t-2 border-foreground border-b border-border">
          <span className="text-[11px] font-bold uppercase tracking-widest">Net Pay — KES</span>
          <span className="font-mono text-2xl font-bold tracking-tight">{fmt(slip.NetSalary)}</span>
        </div>

        {/* Signatures */}
        <div className="grid grid-cols-2 gap-16 px-8 pt-6 pb-4">
          <div>
            <div className="border-t border-foreground pt-1.5">
              <p className="text-[9px] text-muted-foreground">Authorised Signatory &amp; Date</p>
            </div>
          </div>
          <div>
            <div className="border-t border-foreground pt-1.5">
              <p className="text-[9px] text-muted-foreground">Employee Acknowledgement &amp; Date</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center pb-4 border-t border-border/40 pt-2 mx-8">
          <p className="text-[8.5px] text-muted-foreground italic tracking-wide">
            CONFIDENTIAL &middot; Computer generated — no signature required &middot; Discrepancies must be reported within 7 days of receipt
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function PayslipsPage() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [rows, setRows] = useState<SlipRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Select period to view payslips.");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");

  const [exportMode, setExportMode] = useState<"print" | "excel" | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const monthName = MONTHS[month - 1];

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Payslips_${year}_${monthName}`,
    pageStyle: `
      @page { size: A4; margin: 10mm; }
      .payslip-page { break-after: page; }
      .payslip-page:last-child { break-after: auto; }
    `,
  });

  const loadData = useCallback(async () => {
    setLoading(true); setRows([]); setCurrentIdx(0);
    try {
      const runs = await query<{ Id: number }>("SELECT Id FROM PayrollRuns WHERE Year=$1 AND Month=$2", [year, month]);
      if (runs.length === 0) { setStatusMsg(`No payroll for ${monthName} ${year}.`); setLoading(false); return; }
      const data = await query<SlipRow>(
        `SELECT d.EmployeeId, p.PersonName, e.StaffNo, p.NationalId, e.PinNo, e.NssfNo, e.ShifNo,
                e.BankAccNo, COALESCE(b.Name,'') AS BankName,
                COALESCE(dept.Name,'') AS DepartmentName, COALESCE(pos.Name,'') AS PositionName,
                d.Basic, d.Overtime, d.HouseAllow, d.LeaveAllow, d.MedAllow, d.OtherAllow,
                d.Bonus, d.Gross, d.NSSF, d.PAYE, d.SHIF, d.HousingLevy,
                d.Advance, d.ElecWater, d.Loan, d.StaffUnion, d.OtherDed, d.TotalDed, d.NetSalary
         FROM PayrollDetails d
         INNER JOIN Employees e ON d.EmployeeId = e.Id
         INNER JOIN Persons p ON e.PersonId = p.Id
         LEFT JOIN BankNames b ON e.BankNameId = b.Id
         LEFT JOIN Departments dept ON e.DepartmentId = dept.Id
         LEFT JOIN Positions pos ON e.PositionId = pos.Id
         WHERE d.PayrollRunId = $1 ORDER BY p.PersonName`, [runs[0].Id]);

      const settings = await query<{ SettingKey: string, Description: string }>(
        "SELECT SettingKey, Description FROM SystemSettings WHERE Category='CompanyInfo'"
      );
      let cName = "";
      let cAddress = "";
      for (const s of settings) {
        if (s.SettingKey === 'Name') cName = s.Description;
        if (s.SettingKey === 'Address') cAddress = s.Description;
      }
      setCompanyName(cName);
      setCompanyAddress(cAddress);

      setRows(data);
      setSelectedIds(new Set(data.map(d => d.EmployeeId)));
      setStatusMsg(`${data.length} payslip(s) loaded.`);
    } catch (err) { toast.error("Error: " + String(err)); setStatusMsg("Failed."); }
    finally { setLoading(false); }
  }, [month, year, monthName]);

  useEffect(() => { loadData(); }, [loadData]);

  const executePrint = () => {
    if (selectedIds.size === 0) {
      toast.error("No employees selected");
      return;
    }
    setExportMode(null);
    setTimeout(() => handlePrint(), 300);
  };

  const executeExcel = async () => {
    if (selectedIds.size === 0) {
      toast.error("No employees selected");
      return;
    }
    const selectedRows = rows.filter(r => selectedIds.has(r.EmployeeId));

    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head><meta charset="utf-8"><style>td{mso-number-format:'\\@';font-family:Calibri;font-size:11px}
.num{mso-number-format:'\\#\\,\\#\\#0\\.00';text-align:right}.hdr{background:#1a365d;color:white;font-weight:bold;font-size:12px}
.section{background:#2d3748;color:white;font-weight:bold}.total{background:#edf2f7;font-weight:bold;border-top:2px solid #1a365d}
.net{background:#1a365d;color:white;font-weight:bold;font-size:14px}.label{color:#718096;font-size:10px}</style></head><body>`;
    selectedRows.forEach((r, idx) => {
      const earnings: [string, number][] = [["Basic Salary", r.Basic], ["House Allowance", r.HouseAllow], ["Leave Allowance", r.LeaveAllow],
      ["Medical Allowance", r.MedAllow], ["Other Allowances", r.OtherAllow], ["Overtime", r.Overtime], ["Bonus", r.Bonus]];
      const deductions: [string, number][] = [["NSSF", r.NSSF], ["PAYE", r.PAYE], ["SHIF", r.SHIF], ["Housing Levy", r.HousingLevy],
      ["Advance", r.Advance], ["Electricity & Water", r.ElecWater], ["Loan", r.Loan], ["Staff Union", r.StaffUnion], ["Other Deductions", r.OtherDed]];
      html += `<table border="1" cellpadding="4" cellspacing="0" style="border-collapse:collapse;margin-bottom:20px;width:600px">
<tr><td colspan="4" class="hdr" style="font-size:16px;text-align:center">PAYSLIP — ${monthName} ${year}</td></tr>
<tr><td class="label">Employee</td><td style="font-weight:bold">${r.PersonName}</td><td class="label">Staff No</td><td>${r.StaffNo || '—'}</td></tr>
<tr><td class="label">Department</td><td>${r.DepartmentName || '—'}</td><td class="label">Position</td><td>${r.PositionName || '—'}</td></tr>
<tr><td class="label">KRA PIN</td><td>${r.PinNo || '—'}</td><td class="label">NSSF No</td><td>${r.NssfNo || '—'}</td></tr>
<tr><td class="label">Bank</td><td>${r.BankName || '—'}</td><td class="label">Account</td><td>${r.BankAccNo || '—'}</td></tr>
<tr><td colspan="2" class="section">EARNINGS</td><td colspan="2" class="section">DEDUCTIONS</td></tr>`;
      const maxRows = Math.max(earnings.length, deductions.length);
      for (let i = 0; i < maxRows; i++) {
        const e = earnings[i]; const d = deductions[i];
        html += `<tr><td>${e ? e[0] : ''}</td><td class="num">${e && e[1] ? e[1].toFixed(2) : ''}</td>
<td>${d ? d[0] : ''}</td><td class="num">${d && d[1] ? d[1].toFixed(2) : ''}</td></tr>`;
      }
      html += `<tr class="total"><td>Gross Pay</td><td class="num">${r.Gross.toFixed(2)}</td>
<td>Total Deductions</td><td class="num">${r.TotalDed.toFixed(2)}</td></tr>
<tr class="net"><td colspan="2" style="text-align:right">NET PAY</td><td colspan="2" class="num" style="font-size:14px;color:white">KES ${r.NetSalary.toFixed(2)}</td></tr>
</table>`;
      if (idx < selectedRows.length - 1) html += `<br style="page-break-after:always">`;
    });
    html += "</body></html>";

    setExportMode(null);
    try {
      const path = await save({
        filters: [{ name: "Excel File", extensions: ["xls"] }],
        defaultPath: `Payslips_\${year}_\${monthName}.xls`
      });
      if (!path) return;
      await writeTextFile(path, html);
      toast.success("Excel file exported successfully to " + path);
    } catch (err) {
      console.error(err);
      toast.error("Failed to export Excel file");
    }
  };

  const toggleAll = () => {
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map(r => r.EmployeeId)));
    }
  };

  const toggleOne = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const slip = rows[currentIdx];
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);
  const selectedSlipsForPrint = rows.filter(r => selectedIds.has(r.EmployeeId));

  return (
    <>
      <div className="space-y-6 print:hidden">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Payslips</h1>
              <p className="text-sm text-muted-foreground">View, print and export individual employee payslips.</p>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4 flex-wrap border p-4 bg-card shadow-sm rounded-lg">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-36 font-medium"><SelectValue /></SelectTrigger>
            <SelectContent>{MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-28 font-medium"><SelectValue /></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
          <Button onClick={loadData} disabled={loading} className="gap-2">
            <RefreshCw className={`h-4 w-4 \${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <div className="flex-1" />
          <Button onClick={() => setExportMode("print")} variant="secondary" className="gap-2" disabled={rows.length === 0}>
            <Printer className="h-4 w-4" /> Print...
          </Button>
          <Button onClick={() => setExportMode("excel")} variant="secondary" className="gap-2" disabled={rows.length === 0}>
            <FileSpreadsheet className="h-4 w-4" /> Export Excel...
          </Button>
        </div>

        {/* Employee navigation */}
        {rows.length > 0 && (
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon" disabled={currentIdx === 0} onClick={() => setCurrentIdx(currentIdx - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Select value={String(currentIdx)} onValueChange={(v) => setCurrentIdx(Number(v))}>
              <SelectTrigger className="w-64 font-medium"><SelectValue /></SelectTrigger>
              <SelectContent>{rows.map((r, i) => <SelectItem key={i} value={String(i)}>{r.PersonName}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" size="icon" disabled={currentIdx >= rows.length - 1} onClick={() => setCurrentIdx(currentIdx + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="text-sm text-muted-foreground">{currentIdx + 1} of {rows.length}</span>
            <div className="flex-1" />
            <Button variant="outline" size="sm" className="gap-2" onClick={() => {
              setSelectedIds(new Set([slip.EmployeeId]));
              setExportMode("print");
            }}>
              <Printer className="h-3.5 w-3.5" /> Print Current
            </Button>
          </div>
        )}

        {/* Payslip preview */}
        {slip ? (
          <PayslipView slip={slip} companyName={companyName} companyAddress={companyAddress} monthName={monthName} year={year} />
        ) : (
          <Card className="shadow-sm">
            <CardContent className="py-16 text-center text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">{statusMsg}</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Hidden print area */}
      <div style={{ display: "none" }}>
        <div ref={printRef}>
          {selectedSlipsForPrint.map((s) => (
            <div key={s.EmployeeId} className="payslip-page">
              <PayslipView slip={s} companyName={companyName} companyAddress={companyAddress} monthName={monthName} year={year} />
            </div>
          ))}
        </div>
      </div>

      {/* Selection Dialog */}
      <Dialog open={exportMode !== null} onOpenChange={(open) => !open && setExportMode(null)}>
        <DialogContent className="max-w-md print:hidden">
          <DialogHeader>
            <DialogTitle>{exportMode === "print" ? "Print" : "Export"} Payslips</DialogTitle>
            <DialogDescription>Select the employees to include.</DialogDescription>
          </DialogHeader>
          <div className="py-2 border-y my-2 flex items-center justify-between bg-muted/30 px-3">
            <div className="flex items-center space-x-2">
              <Checkbox id="select-all" checked={selectedIds.size === rows.length && rows.length > 0} onCheckedChange={toggleAll} />
              <label htmlFor="select-all" className="text-sm font-semibold cursor-pointer">
                Select All ({selectedIds.size} of {rows.length})
              </label>
            </div>
          </div>
          <ScrollArea className="h-64 px-1">
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.EmployeeId} className="flex items-center space-x-3 rounded hover:bg-muted p-2">
                  <Checkbox
                    id={`emp-\${r.EmployeeId}`}
                    checked={selectedIds.has(r.EmployeeId)}
                    onCheckedChange={() => toggleOne(r.EmployeeId)}
                  />
                  <label htmlFor={`emp-\${r.EmployeeId}`} className="text-sm flex-1 cursor-pointer">
                    {r.PersonName} <span className="text-muted-foreground text-xs ml-2">({r.StaffNo})</span>
                  </label>
                </div>
              ))}
            </div>
          </ScrollArea>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setExportMode(null)}>Cancel</Button>
            {exportMode === "print" ? (
              <Button onClick={executePrint} disabled={selectedIds.size === 0} className="gap-2">
                <Printer className="h-4 w-4" /> Print Selected
              </Button>
            ) : (
              <Button onClick={executeExcel} disabled={selectedIds.size === 0} className="gap-2">
                <FileSpreadsheet className="h-4 w-4" /> Export Selected
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
