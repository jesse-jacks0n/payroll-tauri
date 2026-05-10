import { useEffect, useState, useCallback } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { query, execute, getSetting } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Play, CheckCircle, Download, Pencil, Info, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { calcNSSF, calcSHIF, calcHousingLevy, calcPAYE } from "@/lib/payroll-calc";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EditableCell } from "./editable-cell";
import { saveFieldToSource, recalcEmployee } from "./payroll-recalc";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { computeSalaryAdvanceDeductions, saveRunAdvanceDeductions, commitRunAdvanceDeductions, overrideRunAdvanceDeduction } from "./advance-engine";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

interface PayrollRow {
  Id: number; EmployeeId: number; Employee: string; Basic: number; Overtime: number;
  HouseAllow: number; LeaveAllow: number; MedAllow: number; OtherAllow: number;
  Bonus: number; Gross: number; NSSF: number; PAYE: number; SHIF: number;
  HousingLevy: number; Advance: number; ElecWater: number; Loan: number;
  StaffUnion: number; OtherDed: number; TotalDed: number; NetSalary: number;
}

interface EmpRow {
  Id: number; BasicSalary: number; IsResident: number; NoNSSF: number;
  PersonName: string;
}

interface SettingRow { SettingKey: string; SettingValue: number; }

export function PayrollPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [rows, setRows] = useState<PayrollRow[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [runId, setRunId] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);

  type VisibleColsState = {
    Basic: boolean; Overtime: boolean; HouseAllow: boolean; LeaveAllow: boolean;
    MedAllow: boolean; OtherAllow: boolean; Bonus: boolean; Gross: boolean;
    NSSF: boolean; PAYE: boolean; SHIF: boolean; HousingLevy: boolean;
    Advance: boolean; ElecWater: boolean; StaffUnion: boolean; Loan: boolean;
    TotalDed: boolean; NetSalary: boolean;
  };

  const [visibleCols, setVisibleCols] = useState<VisibleColsState>(() => {
    const saved = localStorage.getItem("payroll_visible_cols");
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      Basic: true, Overtime: true, HouseAllow: true, LeaveAllow: true,
      MedAllow: true, OtherAllow: true, Bonus: true, Gross: true,
      NSSF: true, PAYE: true, SHIF: true, HousingLevy: true,
      Advance: true, ElecWater: true, StaffUnion: true, Loan: true,
      TotalDed: true, NetSalary: true,
    };
  });

  useEffect(() => {
    localStorage.setItem("payroll_visible_cols", JSON.stringify(visibleCols));
  }, [visibleCols]);

  const monthName = MONTHS[month - 1];

  const loadExisting = useCallback(async () => {
    const runs = await query<{ Id: number; Status: string }>(
      "SELECT Id, Status FROM PayrollRuns WHERE Year=$1 AND Month=$2", [year, month]
    );
    if (runs.length > 0) {
      const run = runs[0];
      setRunId(run.Id); setStatus(run.Status);
      const data = await query<PayrollRow>(
        `SELECT d.Id, d.EmployeeId, p.PersonName AS Employee,
          d.Basic, d.Overtime, d.HouseAllow, d.LeaveAllow, d.MedAllow,
          d.OtherAllow, d.Bonus, d.Gross, d.NSSF, d.PAYE, d.SHIF,
          d.HousingLevy, d.Advance, d.ElecWater, d.Loan, d.StaffUnion,
          d.OtherDed, d.TotalDed, d.NetSalary
        FROM PayrollDetails d
        INNER JOIN Employees e ON d.EmployeeId = e.Id
        INNER JOIN Persons p ON e.PersonId = p.Id
        WHERE d.PayrollRunId = $1 ORDER BY p.PersonName`, [run.Id]
      );
      setRows(data);
    } else {
      setRunId(null); setStatus(null); setRows([]);
    }
  }, [year, month]);

  useEffect(() => { loadExisting(); }, [loadExisting]);

  // ── Generate payroll ──
  const generatePayroll = async () => {
    setConfirmGenerate(false); setGenerating(true);
    try {
      // Check if approved
      if (status === "Approved") {
        toast.error("Payroll is approved and locked. Un-approve first.");
        setGenerating(false); return;
      }

      // Delete old run data
      if (runId) {
        await execute("DELETE FROM PayrollDetails WHERE PayrollRunId=$1", [runId]);
        await execute("DELETE FROM PayrollRuns WHERE Id=$1", [runId]);
      }

      // Create new run
      const runResult = await execute(
        "INSERT INTO PayrollRuns (Year,Month,RunDate,Status) VALUES ($1,$2,$3,'Generated')",
        [year, month, new Date().toISOString()]
      );
      const newRunId = runResult.lastInsertId;

      // Load settings for overrides (fallback to KENYAN_DEFAULTS in calc functions)
      const nssfRate = await getSetting("NSSF", "EmployeeRate", 0.06);
      const nssfCeiling = await getSetting("NSSF", "Tier1Ceiling", 18000);
      const shifRate = await getSetting("SHIF", "Rate", 0.0275);
      const housingRate = await getSetting("HousingLevy", "Rate", 0.015);
      const housingLevyEnabled = await getSetting("HousingLevy", "Enabled", 1);
      const personalRelief = await getSetting("PAYE", "PersonalRelief", 2400);

      // Load PAYE bands
      const payeSettings = await query<SettingRow>(
        "SELECT SettingKey, SettingValue FROM SystemSettings WHERE Category='PAYE' ORDER BY DisplayOrder"
      );
      const payeMap: Record<string, number> = {};
      payeSettings.forEach((s) => { payeMap[s.SettingKey] = s.SettingValue; });

      const bands = [
        { width: payeMap["Band1Width"] ?? 24000, rate: payeMap["Band1Rate"] ?? 0.10 },
        { width: payeMap["Band2Width"] ?? 8333, rate: payeMap["Band2Rate"] ?? 0.25 },
        { width: payeMap["Band3Width"] ?? 467667, rate: payeMap["Band3Rate"] ?? 0.30 },
        { width: payeMap["Band4Width"] ?? 300000, rate: payeMap["Band4Rate"] ?? 0.325 },
      ];
      const lastBandRate = payeMap["Band5Rate"] ?? 0.35;



      // Load active employees
      const emps = await query<EmpRow>(
        `SELECT e.Id, e.BasicSalary, e.IsResident, e.NoNSSF, p.PersonName
         FROM Employees e INNER JOIN Persons p ON e.PersonId=p.Id
         WHERE e.EmployeeStatus='Active'`
      );

      // Load employee categories (allowances/deductions)
      for (const emp of emps) {
        const basic = emp.BasicSalary;

        // Load allowances from EmployeeCategories
        const catRows = await query<{ Code: string; CategoryType: string; Amount: number }>(
          `SELECT pc.Code, pc.CategoryType, COALESCE(ec.Amount, pc.PresumedValue) AS Amount
           FROM PayrollCategories pc
           LEFT JOIN EmployeeCategories ec ON ec.CategoryId=pc.Id AND ec.EmployeeId=$1
           WHERE pc.Discontinued=0
             AND (ec.Id IS NOT NULL OR pc.SelectedByDefault=1)
             AND (ec.IsActive IS NULL OR ec.IsActive=1)`,
          [emp.Id]
        );

        let houseAllow = 0, leaveAllow = 0, medAllow = 0, otherAllow = 0;
        let overtime = 0, elecWater = 0, staffUnion = 0, otherDed = 0, advance = 0, loan = 0;

        for (const cat of catRows) {
          const code = cat.Code ?? "";
          const amt = cat.Amount ?? 0;
          if (amt === 0) continue;

          if (code === "NSSF" || code === "SHIF" || code === "PAYE" || code === "HOUSING_LEVY") continue;

          if (cat.CategoryType === "Allowance" || cat.CategoryType === "Earning") {
            if (code === "HOUSE_ALLOW") houseAllow += amt;
            else if (code === "LEAVE_ALLOW") leaveAllow += amt;
            else if (code === "MED_ALLOW") medAllow += amt;
            else if (code === "OVERTIME") overtime += amt;
            else otherAllow += amt;
          } else if (cat.CategoryType === "Deduction") {
            if (code === "ELEC_WATER") { if (emp.IsResident) elecWater += amt; }
            else if (code === "UNION") staffUnion += amt;
            else if (code === "ADVANCE") { /* Ignored, handled by advance-engine */ }
            else if (code === "LOAN") loan += amt;
            else otherDed += amt;
          }
        }

        // Fetch Bonuses for this month
        const periodStr = `${year}-${String(month).padStart(2, '0')}`;
        const bonusRows = await query<{ sum: number }>(
          "SELECT SUM(amount) as sum FROM bonuses WHERE employee_id=$1 AND payroll_month=$2",
          [emp.Id, periodStr]
        );
        const bonus = bonusRows[0]?.sum || 0;

        const gross = basic + overtime + houseAllow + leaveAllow + medAllow + otherAllow + bonus;

        // ── Statutory deductions using centralized calc utilities ──
        const nssf = emp.NoNSSF ? 0 : calcNSSF(gross, nssfRate, nssfCeiling);
        const shif = calcSHIF(gross, shifRate);
        const housingLevy = calcHousingLevy(gross, housingRate, housingLevyEnabled >= 1);

        // PAYE: taxable = gross - nssf (SHIF NOT deducted — matches legacy C#)
        const paye = calcPAYE(
          gross,
          nssf,
          bands,
          lastBandRate,
          personalRelief
        );

        let partialDed = nssf + paye + shif + housingLevy + elecWater + staffUnion + loan + otherDed;
        let provisionalNet = gross - partialDed;

        // Compute salary advance deductions safely based on net pay
        const advanceCalc = await computeSalaryAdvanceDeductions(emp.Id, year, month, provisionalNet);
        advance = advanceCalc.totalDeduction;

        // Save computed run deductions to tracking table
        await saveRunAdvanceDeductions(newRunId, emp.Id, advanceCalc.deductions);

        const totalDed = partialDed + advance;
        const netSalary = gross - totalDed;

        await execute(
          `INSERT INTO PayrollDetails (PayrollRunId,EmployeeId,Basic,Overtime,HouseAllow,
           LeaveAllow,MedAllow,OtherAllow,Bonus,Gross,NSSF,PAYE,SHIF,HousingLevy,
           Advance,ElecWater,Loan,StaffUnion,OtherDed,TotalDed,NetSalary)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
          [newRunId, emp.Id, basic, overtime, houseAllow, leaveAllow, medAllow,
            otherAllow, bonus, gross, nssf, paye, shif, housingLevy, advance, elecWater,
            loan, staffUnion, otherDed, totalDed, netSalary]
        );
      }

      toast.success(`Payroll generated for ${monthName} ${year} — ${emps.length} employees.`);
      await loadExisting();
    } catch (err) {
      toast.error("Error generating payroll: " + String(err));
    } finally { setGenerating(false); }
  };

  const approvePayroll = async () => {
    setConfirmApprove(false);
    if (!runId) return;
    await execute("UPDATE PayrollRuns SET Status='Approved' WHERE Id=$1", [runId]);
    await commitRunAdvanceDeductions(runId);
    toast.success("Payroll approved and locked.");
    loadExisting();
  };

  const exportCsv = async () => {
    if (rows.length === 0) return;
    const headers = ["#", "Employee", "Basic", "Overtime", "H/Allow", "L/Allow", "Med", "Other Allow", "Bonus", "Gross", "NSSF", "PAYE", "SHIF", "H/Levy", "Adv", "E&W", "Loan", "Union", "Other Ded", "Total Ded", "Net Salary"];
    const csvRows = [headers.join(",")];
    rows.forEach((r, i) => {
      csvRows.push([i + 1, `"${r.Employee}"`, r.Basic, r.Overtime, r.HouseAllow, r.LeaveAllow, r.MedAllow, r.OtherAllow, r.Bonus, r.Gross, r.NSSF, r.PAYE, r.SHIF, r.HousingLevy, r.Advance, r.ElecWater, r.Loan, r.StaffUnion, r.OtherDed, r.TotalDed, r.NetSalary].join(","));
    });
    
    try {
      const path = await save({
        filters: [{ name: "CSV File", extensions: ["csv"] }],
        defaultPath: `Payroll_${year}_${monthName}.csv`
      });

      if (!path) return;

      await writeTextFile(path, csvRows.join("\n"));
      toast.success("CSV exported successfully to " + path);
    } catch (err) {
      console.error(err);
      toast.error("Failed to export CSV");
    }
  };

  const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ── Inline edit handler ──
  const isEditable = status === "Generated";

  const handleCellSave = useCallback(async (rowIdx: number, field: string, newValue: number) => {
    const row = rows[rowIdx];
    if (!row || !runId) return;
    try {
      if (field === "Advance") {
        await overrideRunAdvanceDeduction(runId, row.EmployeeId, newValue);
      } else {
        await saveFieldToSource(row.EmployeeId, field, newValue);
      }
      const result = await recalcEmployee(row.EmployeeId, runId);
      setRows(prev => prev.map((r, i) => i === rowIdx ? { ...r, ...result } : r));
      toast.success(`Updated ${row.Employee}'s ${field.replace(/([A-Z])/g, ' $1').trim()}`);
    } catch (err) {
      toast.error("Failed to save: " + String(err));
      throw err; // re-throw so EditableCell shows error state
    }
  }, [rows, runId]);

  // Totals row
  const totals = rows.reduce((acc, r) => {
    const keys: (keyof PayrollRow)[] = ["Basic", "Overtime", "HouseAllow", "LeaveAllow", "MedAllow", "OtherAllow", "Bonus", "Gross", "NSSF", "PAYE", "SHIF", "HousingLevy", "Advance", "ElecWater", "Loan", "StaffUnion", "OtherDed", "TotalDed", "NetSalary"];
    keys.forEach((k) => { (acc as Record<string, number>)[k] = ((acc as Record<string, number>)[k] ?? 0) + (r[k] as number); });
    return acc;
  }, {} as Record<string, number>);

  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">Payroll — {monthName} {year}</h1>
              {status && (
                <Badge variant={status === "Approved" ? "default" : "secondary"} className={status === "Approved" ? "bg-emerald-500 hover:bg-emerald-600" : "bg-yellow-500/20 text-yellow-700 hover:bg-yellow-500/30"}>
                  {status}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <p className="text-sm text-muted-foreground">Generate, review, approve and export payroll.</p>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button className="inline-flex items-center justify-center rounded-full hover:bg-muted p-1 transition-colors">
                      <Info className="h-4 w-4 text-muted-foreground" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[280px]">
                    {status === "Approved" 
                      ? <p>Payroll is approved and locked. No further edits can be made.</p>
                      : status === "Generated"
                        ? <p>Payroll generated. <strong>Click any highlighted cell</strong> to edit allowances/deductions inline. Changes are saved automatically.</p>
                        : <p>No payroll generated yet for this period. Click Generate Payroll to start.</p>}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>{MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-[100px]"><SelectValue /></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 flex-wrap">
        <Button onClick={() => setConfirmGenerate(true)} disabled={generating || status === "Approved"} className="gap-2">
          <Play className="h-4 w-4" /> {generating ? "Generating..." : "Generate Payroll"}
        </Button>
        {status === "Generated" && (
          <Button variant="outline" onClick={() => setConfirmApprove(true)} className="gap-2 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10">
            <CheckCircle className="h-4 w-4" /> Approve
          </Button>
        )}
        {rows.length > 0 && (
          <Button variant="outline" onClick={exportCsv} className="gap-2">
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        )}
        {rows.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2 ml-auto">
                <Settings2 className="h-4 w-4" /> Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 max-h-[300px] overflow-y-auto">
              {Object.keys(visibleCols).map(col => (
                <DropdownMenuCheckboxItem 
                  key={col} 
                  checked={visibleCols[col as keyof typeof visibleCols]}
                  onCheckedChange={v => setVisibleCols(p => ({ ...p, [col]: v }))}
                >
                  {col.replace(/([A-Z])/g, ' $1').trim()}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Payroll grid */}
      {rows.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 text-xs">
                    <TableHead className="w-8">#</TableHead>
                    <TableHead>Employee</TableHead>
                    {visibleCols.Basic && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}Basic</TableHead>}
                    {visibleCols.Overtime && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}Overtime</TableHead>}
                    {visibleCols.HouseAllow && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}H/Allow</TableHead>}
                    {visibleCols.LeaveAllow && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}L/Allow</TableHead>}
                    {visibleCols.MedAllow && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}Med</TableHead>}
                    {visibleCols.OtherAllow && <TableHead className="text-right">Other</TableHead>}
                    {visibleCols.Bonus && <TableHead className="text-right text-emerald-600">Bonus</TableHead>}
                    {visibleCols.Gross && <TableHead className="text-right font-semibold">Gross</TableHead>}
                    {visibleCols.NSSF && <TableHead className="text-right">NSSF</TableHead>}
                    {visibleCols.PAYE && <TableHead className="text-right">PAYE</TableHead>}
                    {visibleCols.SHIF && <TableHead className="text-right">SHIF</TableHead>}
                    {visibleCols.HousingLevy && <TableHead className="text-right">H/Levy</TableHead>}
                    {visibleCols.Advance && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}Advance</TableHead>}
                    {visibleCols.ElecWater && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}E&W</TableHead>}
                    {visibleCols.StaffUnion && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}Union</TableHead>}
                    {visibleCols.Loan && <TableHead className="text-right">{isEditable && <Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" />}Loan</TableHead>}
                    {visibleCols.TotalDed && <TableHead className="text-right font-semibold">T.Deds</TableHead>}
                    {visibleCols.NetSalary && <TableHead className="text-right font-semibold">Net Salary</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow key={r.Id} className="text-xs hover:bg-muted/30">
                      <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="font-medium whitespace-nowrap">{r.Employee}</TableCell>
                      {visibleCols.Basic && <EditableCell value={r.Basic} disabled={!isEditable} onSave={(v) => handleCellSave(i, "Basic", v)} />}
                      {visibleCols.Overtime && <EditableCell value={r.Overtime} disabled={!isEditable} onSave={(v) => handleCellSave(i, "Overtime", v)} />}
                      {visibleCols.HouseAllow && <EditableCell value={r.HouseAllow} disabled={!isEditable} onSave={(v) => handleCellSave(i, "HouseAllow", v)} />}
                      {visibleCols.LeaveAllow && <EditableCell value={r.LeaveAllow} disabled={!isEditable} onSave={(v) => handleCellSave(i, "LeaveAllow", v)} />}
                      {visibleCols.MedAllow && <EditableCell value={r.MedAllow} disabled={!isEditable} onSave={(v) => handleCellSave(i, "MedAllow", v)} />}
                      {visibleCols.OtherAllow && <TableCell className="text-right font-mono">{fmt(r.OtherAllow)}</TableCell>}
                      {visibleCols.Bonus && <TableCell className="text-right font-mono text-emerald-600">{fmt(r.Bonus)}</TableCell>}
                      {visibleCols.Gross && <TableCell className="text-right font-mono font-semibold">{fmt(r.Gross)}</TableCell>}
                      {visibleCols.NSSF && <TableCell className="text-right font-mono">{fmt(r.NSSF)}</TableCell>}
                      {visibleCols.PAYE && <TableCell className="text-right font-mono">{fmt(r.PAYE)}</TableCell>}
                      {visibleCols.SHIF && <TableCell className="text-right font-mono">{fmt(r.SHIF)}</TableCell>}
                      {visibleCols.HousingLevy && <TableCell className="text-right font-mono">{fmt(r.HousingLevy)}</TableCell>}
                      {visibleCols.Advance && <EditableCell value={r.Advance} disabled={!isEditable} onSave={(v) => handleCellSave(i, "Advance", v)} />}
                      {visibleCols.ElecWater && <EditableCell value={r.ElecWater} disabled={!isEditable} onSave={(v) => handleCellSave(i, "ElecWater", v)} />}
                      {visibleCols.StaffUnion && <EditableCell value={r.StaffUnion} disabled={!isEditable} onSave={(v) => handleCellSave(i, "StaffUnion", v)} />}
                      {visibleCols.Loan && <EditableCell value={r.Loan} disabled={!isEditable} onSave={(v) => handleCellSave(i, "Loan", v)} />}
                      {visibleCols.TotalDed && <TableCell className="text-right font-mono font-semibold">{fmt(r.TotalDed)}</TableCell>}
                      {visibleCols.NetSalary && <TableCell className="text-right font-mono font-bold">{fmt(r.NetSalary)}</TableCell>}
                    </TableRow>
                  ))}
                  {/* Totals */}
                  <TableRow className="bg-muted/60 font-bold text-xs border-t-2">
                    <TableCell></TableCell>
                    <TableCell>TOTALS</TableCell>
                    {visibleCols.Basic && <TableCell className="text-right font-mono">{fmt(totals.Basic ?? 0)}</TableCell>}
                    {visibleCols.Overtime && <TableCell className="text-right font-mono">{fmt(totals.Overtime ?? 0)}</TableCell>}
                    {visibleCols.HouseAllow && <TableCell className="text-right font-mono">{fmt(totals.HouseAllow ?? 0)}</TableCell>}
                    {visibleCols.LeaveAllow && <TableCell className="text-right font-mono">{fmt(totals.LeaveAllow ?? 0)}</TableCell>}
                    {visibleCols.MedAllow && <TableCell className="text-right font-mono">{fmt(totals.MedAllow ?? 0)}</TableCell>}
                    {visibleCols.OtherAllow && <TableCell className="text-right font-mono">{fmt(totals.OtherAllow ?? 0)}</TableCell>}
                    {visibleCols.Bonus && <TableCell className="text-right font-mono text-emerald-600">{fmt(totals.Bonus ?? 0)}</TableCell>}
                    {visibleCols.Gross && <TableCell className="text-right font-mono">{fmt(totals.Gross ?? 0)}</TableCell>}
                    {visibleCols.NSSF && <TableCell className="text-right font-mono">{fmt(totals.NSSF ?? 0)}</TableCell>}
                    {visibleCols.PAYE && <TableCell className="text-right font-mono">{fmt(totals.PAYE ?? 0)}</TableCell>}
                    {visibleCols.SHIF && <TableCell className="text-right font-mono">{fmt(totals.SHIF ?? 0)}</TableCell>}
                    {visibleCols.HousingLevy && <TableCell className="text-right font-mono">{fmt(totals.HousingLevy ?? 0)}</TableCell>}
                    {visibleCols.Advance && <TableCell className="text-right font-mono">{fmt(totals.Advance ?? 0)}</TableCell>}
                    {visibleCols.ElecWater && <TableCell className="text-right font-mono">{fmt(totals.ElecWater ?? 0)}</TableCell>}
                    {visibleCols.StaffUnion && <TableCell className="text-right font-mono">{fmt(totals.StaffUnion ?? 0)}</TableCell>}
                    {visibleCols.Loan && <TableCell className="text-right font-mono">{fmt(totals.Loan ?? 0)}</TableCell>}
                    {visibleCols.TotalDed && <TableCell className="text-right font-mono">{fmt(totals.TotalDed ?? 0)}</TableCell>}
                    {visibleCols.NetSalary && <TableCell className="text-right font-mono">{fmt(totals.NetSalary ?? 0)}</TableCell>}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            <div className="border-t px-4 py-3 text-sm text-muted-foreground flex gap-4">
              <span>{rows.length} employee{rows.length !== 1 ? "s" : ""}</span>
              <span>•</span>
              <span>Status: <Badge variant="secondary" className="ml-1 text-xs">{status}</Badge></span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirm Generate */}
      <AlertDialog open={confirmGenerate} onOpenChange={setConfirmGenerate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Generate Payroll</AlertDialogTitle>
            <AlertDialogDescription>Generate payroll for {monthName} {year}? This will recalculate all employee salaries.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={generatePayroll}>Generate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Approve */}
      <AlertDialog open={confirmApprove} onOpenChange={setConfirmApprove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve Payroll</AlertDialogTitle>
            <AlertDialogDescription>Approve and lock payroll for {monthName} {year}? It cannot be regenerated after approval.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={approvePayroll} className="bg-emerald-600 hover:bg-emerald-700">Approve</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
