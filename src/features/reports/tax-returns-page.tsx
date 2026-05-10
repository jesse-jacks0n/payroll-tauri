import { useState, useCallback, useEffect } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { query } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { FileDown, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { calcTaxBeforeRelief } from "@/lib/payroll-calc";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

interface TaxRow {
  PayslipMonth: string;
  EmpName: string;
  StaffNo: string;
  NationalID: string;
  Gender: string;
  KRAPIN: string;
  Compound: string;
  GrossSalary: number;
  NSSFAmount: number;
  TaxableIncome: number;
  TotalTax: number;
  TotalRelief: number;
  NetTax: number;
}

const fmt = (val: number) => val.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function TaxReturnsPage() {
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const [month, setMonth] = useState(currentMonth);
  const [year, setYear] = useState(currentYear);
  const [rows, setRows] = useState<TaxRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Select month and year to view tax returns.");

  const loadData = useCallback(async () => {
    setLoading(true);
    setRows([]);
    try {
      const monthName = MONTHS[month - 1];
      const payslipMonth = `${monthName} ${year}`;

      const runRows = await query<{ Id: number }>(
        "SELECT Id FROM PayrollRuns WHERE Year=$1 AND Month=$2",
        [year, month]
      );

      if (runRows.length === 0) {
        setStatusMsg(`No payroll generated for ${payslipMonth}.`);
        setLoading(false);
        return;
      }
      const runId = runRows[0].Id;

      // Load PAYE settings
      const settingsRows = await query<{ SettingKey: string; SettingValue: number }>(
        "SELECT SettingKey, SettingValue FROM SystemSettings WHERE Category='PAYE'"
      );
      const payeMap: Record<string, number> = {};
      for (const r of settingsRows) payeMap[r.SettingKey] = r.SettingValue;
      const personalRelief = payeMap["PersonalRelief"] ?? 2400;

      const details = await query<any>(
        `SELECT p.PersonName, e.StaffNo, p.NationalId, p.Gender, e.PinNo,
                d.Gross, d.NSSF, d.SHIF, d.HousingLevy, d.PAYE, e.IsResident
         FROM PayrollDetails d
         INNER JOIN Employees e ON d.EmployeeId = e.Id
         INNER JOIN Persons p ON e.PersonId = p.Id
         WHERE d.PayrollRunId = $1
         ORDER BY p.PersonName`,
        [runId]
      );

      const taxRows: TaxRow[] = [];
      const bands = [
        { width: payeMap["Band1Width"] ?? 24000, rate: payeMap["Band1Rate"] ?? 0.10 },
        { width: payeMap["Band2Width"] ?? 8333, rate: payeMap["Band2Rate"] ?? 0.25 },
        { width: payeMap["Band3Width"] ?? 467667, rate: payeMap["Band3Rate"] ?? 0.30 },
        { width: payeMap["Band4Width"] ?? 300000, rate: payeMap["Band4Rate"] ?? 0.325 },
      ];
      const lastBandRate = payeMap["Band5Rate"] ?? 0.35;

      for (const r of details) {
        const gross = Number(r.Gross) || 0;
        const nssf = Number(r.NSSF) || 0;
        const isCompound = r.IsResident === 1;

        // Taxable = Gross - NSSF only (SHIF NOT deducted — matches legacy C#)
        const taxableIncome = Math.max(0, gross - nssf);

        const totalTax = calcTaxBeforeRelief(taxableIncome, bands, lastBandRate);

        const appliedRelief = Math.min(personalRelief, totalTax);
        const netTax = Math.max(0, Math.round((totalTax - appliedRelief) * 100) / 100);

        taxRows.push({
          PayslipMonth: payslipMonth,
          EmpName: r.PersonName,
          StaffNo: r.StaffNo || "—",
          NationalID: r.NationalId || "—",
          Gender: r.Gender || "—",
          KRAPIN: r.PinNo || "—",
          Compound: isCompound ? "Yes" : "No",
          GrossSalary: gross,
          NSSFAmount: nssf,
          TaxableIncome: taxableIncome,
          TotalTax: totalTax,
          TotalRelief: appliedRelief,
          NetTax: netTax
        });
      }

      setRows(taxRows);
      setStatusMsg(`${taxRows.length} employee(s) found.`);
    } catch (err) {
      toast.error("Error loading tax returns: " + String(err));
      setStatusMsg("Failed to load tax returns.");
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = rows.reduce(
    (acc, curr) => {
      acc.GrossSalary += curr.GrossSalary;
      acc.NSSFAmount += curr.NSSFAmount;
      acc.TaxableIncome += curr.TaxableIncome;
      acc.TotalTax += curr.TotalTax;
      acc.TotalRelief += curr.TotalRelief;
      acc.NetTax += curr.NetTax;
      return acc;
    },
    { GrossSalary: 0, NSSFAmount: 0, TaxableIncome: 0, TotalTax: 0, TotalRelief: 0, NetTax: 0 }
  );

  const handleExportCSV = async () => {
    if (rows.length === 0) return;
    const headers = [
      "#", "Payslip Month", "Emp Name", "Staff No", "National ID", "Gender", "KRA PIN",
      "Gross Salary", "NSSF Amount", "Taxable Income", "Total Tax", "Total Relief", "Net Tax"
    ];
    const csvRows = [headers.join(",")];
    rows.forEach((r, i) => {
      csvRows.push(
        [
          i + 1,
          `"${r.PayslipMonth}"`,
          `"${r.EmpName}"`,
          `"${r.StaffNo}"`,
          `"${r.NationalID}"`,
          `"${r.Gender}"`,
          `"${r.KRAPIN}"`,
          r.GrossSalary.toFixed(2),
          r.NSSFAmount.toFixed(2),
          r.TaxableIncome.toFixed(2),
          r.TotalTax.toFixed(2),
          r.TotalRelief.toFixed(2),
          r.NetTax.toFixed(2),
        ].join(",")
      );
    });
    
    // Add totals row
    csvRows.push([
      "", "", "TOTALS", "", "", "", "",
      totals.GrossSalary.toFixed(2),
      totals.NSSFAmount.toFixed(2),
      totals.TaxableIncome.toFixed(2),
      totals.TotalTax.toFixed(2),
      totals.TotalRelief.toFixed(2),
      totals.NetTax.toFixed(2)
    ].join(","));

    try {
      const path = await save({
        filters: [{ name: "CSV File", extensions: ["csv"] }],
        defaultPath: `tax-returns-${MONTHS[month - 1]}-${year}.csv`
      });

      if (!path) return;

      await writeTextFile(path, csvRows.join("\n"));
      toast.success("CSV Exported successfully to " + path);
    } catch (err) {
      console.error(err);
      toast.error("Failed to export CSV");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Tax Returns (PAYE)</h1>
            <p className="text-sm text-muted-foreground">View and export statutory tax returns for a specific month.</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 border p-4  bg-card shadow-sm">
        <div className="flex items-center gap-3">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-36 font-medium">
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-28 font-medium">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={loadData} disabled={loading} className="gap-2 px-6">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
        <div className="flex-1" />
        <Button onClick={handleExportCSV} variant="secondary" className="gap-2" disabled={rows.length === 0}>
          <FileDown className="h-4 w-4" />
          Export CSV
        </Button>
      </div>

      <Card className=" shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 text-xs">
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Payslip Month</TableHead>
                  <TableHead>Emp Name</TableHead>
                  <TableHead>Staff No</TableHead>
                  <TableHead>National ID</TableHead>
                  <TableHead>KRA PIN</TableHead>
                  <TableHead className="text-right">Gross Salary</TableHead>
                  <TableHead className="text-right">NSSF Amount</TableHead>
                  <TableHead className="text-right">Taxable Income</TableHead>
                  <TableHead className="text-right">Total Tax</TableHead>
                  <TableHead className="text-right">Total Relief</TableHead>
                  <TableHead className="text-right font-semibold">Net Tax</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-12 text-muted-foreground">
                      <p className="text-sm font-medium">{statusMsg}</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  <>
                    {rows.map((r, i) => (
                      <TableRow key={i} className="text-xs hover:bg-muted/30">
                        <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                        <TableCell className="whitespace-nowrap">{r.PayslipMonth}</TableCell>
                        <TableCell className="font-medium whitespace-nowrap">{r.EmpName}</TableCell>
                        <TableCell className="font-mono text-muted-foreground">{r.StaffNo}</TableCell>
                        <TableCell className="font-mono text-muted-foreground">{r.NationalID}</TableCell>
                        <TableCell className="font-mono">{r.KRAPIN}</TableCell>
                        <TableCell className="text-right font-mono">{fmt(r.GrossSalary)}</TableCell>
                        <TableCell className="text-right font-mono">{fmt(r.NSSFAmount)}</TableCell>
                        <TableCell className="text-right font-mono">{fmt(r.TaxableIncome)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.TotalTax)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.TotalRelief)}</TableCell>
                        <TableCell className="text-right font-mono font-bold">{fmt(r.NetTax)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/60 font-bold text-xs border-t-2">
                      <TableCell colSpan={6} className="text-right">TOTALS:</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.GrossSalary)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.NSSFAmount)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.TaxableIncome)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.TotalTax)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.TotalRelief)}</TableCell>
                      <TableCell className="text-right font-mono text-primary">{fmt(totals.NetTax)}</TableCell>
                    </TableRow>
                  </>
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t px-4 py-3 text-sm text-muted-foreground bg-muted/10">
            {statusMsg}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
