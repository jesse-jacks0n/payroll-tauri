import { useState, useCallback, useEffect } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { query } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { FileDown, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

interface NssfRow {
  PayslipMonth: string;
  EmpName: string;
  NationalID: string;
  NssfNo: string;
  GrossSalary: number;
  EETier1: number;
  EETier2: number;
  EETotal: number;
  ERTier1: number;
  ERTier2: number;
  ERTotal: number;
  TotalContribution: number;
}

const fmt = (val: number) => val.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function NSSFReturnsPage() {
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const [month, setMonth] = useState(currentMonth);
  const [year, setYear] = useState(currentYear);
  const [rows, setRows] = useState<NssfRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Select month and year to view NSSF returns.");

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

      // Load NSSF Settings
      const settingRows = await query<{ SettingKey: string; SettingValue: number }>("SELECT SettingKey, SettingValue FROM SystemSettings WHERE Category='NSSF'");
      const nssfMap: Record<string, number> = {};
      for (const r of settingRows) nssfMap[r.SettingKey] = r.SettingValue;

      const tier1Cap = nssfMap["Tier1Ceiling"] ?? 7000;
      const tier2Cap = nssfMap["Tier2Ceiling"] ?? 36000;
      const empRate = nssfMap["EmployeeRate"] ?? 0.06;
      const emplyrRate = nssfMap["EmployerRate"] ?? 0.06;

      const details = await query<any>(
        `SELECT p.PersonName, p.NationalId, e.NssfNo, d.Gross, d.NSSF
         FROM PayrollDetails d
         INNER JOIN Employees e ON d.EmployeeId = e.Id
         INNER JOIN Persons p ON e.PersonId = p.Id
         WHERE d.PayrollRunId = $1 AND (e.NoNSSF IS NULL OR e.NoNSSF = 0)
         ORDER BY p.PersonName`,
        [runId]
      );

      const nssfRows: NssfRow[] = details.map((r) => {
        const gross = Number(r.Gross) || 0;

        const eeTier1 = Math.round(Math.min(gross, tier1Cap) * empRate * 100) / 100;
        const eeTier2 = gross > tier1Cap ? Math.round((Math.min(gross, tier2Cap) - tier1Cap) * empRate * 100) / 100 : 0;
        const eeTotal = eeTier1 + eeTier2;

        const erTier1 = Math.round(Math.min(gross, tier1Cap) * emplyrRate * 100) / 100;
        const erTier2 = gross > tier1Cap ? Math.round((Math.min(gross, tier2Cap) - tier1Cap) * emplyrRate * 100) / 100 : 0;
        const erTotal = erTier1 + erTier2;

        return {
          PayslipMonth: payslipMonth,
          EmpName: r.PersonName,
          NationalID: r.NationalId || "—",
          NssfNo: r.NssfNo || "—",
          GrossSalary: gross,
          EETier1: eeTier1,
          EETier2: eeTier2,
          EETotal: eeTotal,
          ERTier1: erTier1,
          ERTier2: erTier2,
          ERTotal: erTotal,
          TotalContribution: eeTotal + erTotal
        };
      });

      setRows(nssfRows);
      setStatusMsg(`${nssfRows.length} employee(s) found.`);
    } catch (err) {
      toast.error("Error loading NSSF returns: " + String(err));
      setStatusMsg("Failed to load NSSF returns.");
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
      acc.EETier1 += curr.EETier1;
      acc.EETier2 += curr.EETier2;
      acc.EETotal += curr.EETotal;
      acc.ERTier1 += curr.ERTier1;
      acc.ERTier2 += curr.ERTier2;
      acc.ERTotal += curr.ERTotal;
      acc.TotalContribution += curr.TotalContribution;
      return acc;
    },
    { GrossSalary: 0, EETier1: 0, EETier2: 0, EETotal: 0, ERTier1: 0, ERTier2: 0, ERTotal: 0, TotalContribution: 0 }
  );

  const handleExportCSV = async () => {
    if (rows.length === 0) return;
    const headers = [
      "#", "Payslip Month", "Employee Name", "National ID", "NSSF No", 
      "Gross Salary", "EE Tier I", "EE Tier II", "Total Employee",
      "ER Tier I", "ER Tier II", "Total Employer", "Total Contribution"
    ];
    const csvRows = [headers.join(",")];
    rows.forEach((r, i) => {
      csvRows.push(
        [
          i + 1,
          `"${r.PayslipMonth}"`,
          `"${r.EmpName}"`,
          `"${r.NationalID}"`,
          `"${r.NssfNo}"`,
          r.GrossSalary.toFixed(2),
          r.EETier1.toFixed(2),
          r.EETier2.toFixed(2),
          r.EETotal.toFixed(2),
          r.ERTier1.toFixed(2),
          r.ERTier2.toFixed(2),
          r.ERTotal.toFixed(2),
          r.TotalContribution.toFixed(2),
        ].join(",")
      );
    });
    
    csvRows.push([
      "", "", "TOTALS", "", "",
      totals.GrossSalary.toFixed(2),
      totals.EETier1.toFixed(2),
      totals.EETier2.toFixed(2),
      totals.EETotal.toFixed(2),
      totals.ERTier1.toFixed(2),
      totals.ERTier2.toFixed(2),
      totals.ERTotal.toFixed(2),
      totals.TotalContribution.toFixed(2)
    ].join(","));

    try {
      const path = await save({
        filters: [{ name: "CSV File", extensions: ["csv"] }],
        defaultPath: `nssf-returns-${MONTHS[month - 1]}-${year}.csv`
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
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">NSSF Returns</h1>
            <p className="text-sm text-muted-foreground">View Tier I and Tier II statutory NSSF returns for a specific month.</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 border p-4 bg-card shadow-sm">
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

      <Card className="shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 text-xs">
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Payslip Month</TableHead>
                  <TableHead>Employee Name</TableHead>
                  <TableHead>National ID</TableHead>
                  <TableHead>NSSF No</TableHead>
                  <TableHead className="text-right">Gross Salary</TableHead>
                  <TableHead className="text-right">EE Tier I</TableHead>
                  <TableHead className="text-right">EE Tier II</TableHead>
                  <TableHead className="text-right font-semibold">Total EE</TableHead>
                  <TableHead className="text-right">ER Tier I</TableHead>
                  <TableHead className="text-right">ER Tier II</TableHead>
                  <TableHead className="text-right font-semibold">Total ER</TableHead>
                  <TableHead className="text-right font-bold">Contribution</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-12 text-muted-foreground">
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
                        <TableCell className="font-mono text-muted-foreground">{r.NationalID}</TableCell>
                        <TableCell className="font-mono">{r.NssfNo}</TableCell>
                        <TableCell className="text-right font-mono">{fmt(r.GrossSalary)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.EETier1)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.EETier2)}</TableCell>
                        <TableCell className="text-right font-mono font-medium">{fmt(r.EETotal)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.ERTier1)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.ERTier2)}</TableCell>
                        <TableCell className="text-right font-mono font-medium">{fmt(r.ERTotal)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-primary">{fmt(r.TotalContribution)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/60 font-bold text-xs border-t-2">
                      <TableCell colSpan={5} className="text-right">TOTALS:</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.GrossSalary)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.EETier1)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.EETier2)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.EETotal)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.ERTier1)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.ERTier2)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(totals.ERTotal)}</TableCell>
                      <TableCell className="text-right font-mono text-primary">{fmt(totals.TotalContribution)}</TableCell>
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
