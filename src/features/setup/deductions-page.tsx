import { useState, useEffect, useCallback } from "react";
import { query } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { EditableCell } from "@/features/payroll/editable-cell";
import { saveFieldToSource, recalcEmployee } from "@/features/payroll/payroll-recalc";
import { Search, Pencil, ShieldAlert, FileText, Landmark, HandCoins } from "lucide-react";
import { Input } from "@/components/ui/input";

interface EmployeeDeductionRow {
  EmployeeId: number;
  PersonName: string;
  NSSF: number;
  PAYE: number;
  SHIF: number;
  HousingLevy: number;
  Advance: number;
  Loan: number;
  ElecWater: number;
  StaffUnion: number;
}

export function DeductionsPage() {
  const [rows, setRows] = useState<EmployeeDeductionRow[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const loadData = useCallback(async () => {
    try {
      const data = await query<EmployeeDeductionRow>(`
        WITH LatestRun AS (
          SELECT Id FROM PayrollRuns ORDER BY Year DESC, Month DESC LIMIT 1
        )
        SELECT e.Id as EmployeeId, p.PersonName, 
               COALESCE(pd.NSSF, 0) as NSSF,
               COALESCE(pd.PAYE, 0) as PAYE,
               COALESCE(pd.SHIF, 0) as SHIF,
               COALESCE(pd.HousingLevy, 0) as HousingLevy,
               COALESCE(pd.Advance, 0) as Advance,
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'LOAN' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as Loan,
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'ELEC_WATER' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as ElecWater,
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'UNION' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as StaffUnion
        FROM Employees e
        INNER JOIN Persons p ON e.PersonId = p.Id
        LEFT JOIN LatestRun lr ON 1=1
        LEFT JOIN PayrollDetails pd ON pd.EmployeeId = e.Id AND pd.PayrollRunId = lr.Id
        WHERE e.EmployeeStatus = 'Active'
        ORDER BY p.PersonName
      `);
      setRows(data);
    } catch (err) {
      toast.error("Failed to load deductions data: " + String(err));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCellSave = async (employeeId: number, field: string, newValue: number) => {
    try {
      await saveFieldToSource(employeeId, field, newValue);
      
      const now = new Date();
      const runs = await query<{ Id: number }>(
        "SELECT Id FROM PayrollRuns WHERE Year=$1 AND Month=$2 AND Status='Generated'",
        [now.getFullYear(), now.getMonth() + 1]
      );
      if (runs.length > 0) {
        await recalcEmployee(employeeId, runs[0].Id);
      }
      
      setRows(prev => prev.map(r => r.EmployeeId === employeeId ? { ...r, [field]: newValue } : r));
      toast.success("Deduction updated successfully");
    } catch (err) {
      toast.error("Failed to update deduction: " + String(err));
      throw err;
    }
  };

  const filteredRows = rows.filter(r => 
    r.PersonName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  
  // Statistics
  const totalStatutory = filteredRows.reduce((sum, r) => sum + r.NSSF + r.PAYE + r.SHIF + r.HousingLevy, 0);
  const totalCustom = filteredRows.reduce((sum, r) => sum + r.ElecWater + r.StaffUnion, 0);
  const totalLoansAdvances = filteredRows.reduce((sum, r) => sum + r.Loan + r.Advance, 0);
  const grandTotal = totalStatutory + totalCustom + totalLoansAdvances;

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Deductions</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage editable employee deductions. Statutory deductions reflect the latest payroll run and are auto-calculated.</p>
      </div>

      {/* Statistics Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Deductions</CardTitle>
            <ShieldAlert className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{fmt(grandTotal)}</div>
            <p className="text-xs text-muted-foreground">Monthly total across all categories</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Statutory (Auto)</CardTitle>
            <Landmark className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600 dark:text-red-400">{fmt(totalStatutory)}</div>
            <p className="text-xs text-muted-foreground">PAYE, NSSF, SHIF, Housing Levy</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Loans & Advances</CardTitle>
            <HandCoins className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">{fmt(totalLoansAdvances)}</div>
            <p className="text-xs text-muted-foreground">Managed in dedicated modules</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Custom (Editable)</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{fmt(totalCustom)}</div>
            <p className="text-xs text-muted-foreground">Electricity, Water, Union, etc.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <div>
              <CardTitle>Employee Deductions</CardTitle>
              <CardDescription>Review statutory deductions and inline-edit custom deductions.</CardDescription>
            </div>
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search employees..."
                className="pl-9 bg-muted/50"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 text-xs">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="min-w-[150px]">Employee Name</TableHead>
                  <TableHead className="text-right text-muted-foreground">PAYE</TableHead>
                  <TableHead className="text-right text-muted-foreground">NSSF</TableHead>
                  <TableHead className="text-right text-muted-foreground">SHIF</TableHead>
                  <TableHead className="text-right text-muted-foreground">H/Levy</TableHead>
                  <TableHead className="text-right text-muted-foreground" title="Managed in Advances module">Advance</TableHead>
                  <TableHead className="text-right text-muted-foreground" title="Managed in Loans module">Loan</TableHead>
                  <TableHead className="text-right bg-primary/5"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> Elec & Water</TableHead>
                  <TableHead className="text-right bg-primary/5"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> Staff Union</TableHead>
                  <TableHead className="text-right font-semibold">Total Ded.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length > 0 ? (
                  filteredRows.map((r, i) => (
                    <TableRow key={r.EmployeeId} className="hover:bg-muted/30">
                      <TableCell className="text-center text-muted-foreground text-xs">{i + 1}</TableCell>
                      <TableCell className="font-medium text-sm whitespace-nowrap">{r.PersonName}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.PAYE)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.NSSF)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.SHIF)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.HousingLevy)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.Advance)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">{fmt(r.Loan)}</TableCell>
                      <EditableCell value={r.ElecWater} onSave={(v) => handleCellSave(r.EmployeeId, "ElecWater", v)} className="bg-primary/5" />
                      <EditableCell value={r.StaffUnion} onSave={(v) => handleCellSave(r.EmployeeId, "StaffUnion", v)} className="bg-primary/5" />
                      <TableCell className="text-right font-mono font-semibold">
                        {fmt(r.PAYE + r.NSSF + r.SHIF + r.HousingLevy + r.Advance + r.Loan + r.ElecWater + r.StaffUnion)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={11} className="h-24 text-center text-muted-foreground">
                      No employees found.
                    </TableCell>
                  </TableRow>
                )}
                {filteredRows.length > 0 && (
                  <TableRow className="bg-muted/60 font-bold border-t-2 text-sm">
                    <TableCell colSpan={2} className="text-right">TOTAL</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{fmt(filteredRows.reduce((s,r)=>s+r.PAYE,0))}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{fmt(filteredRows.reduce((s,r)=>s+r.NSSF,0))}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{fmt(filteredRows.reduce((s,r)=>s+r.SHIF,0))}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{fmt(filteredRows.reduce((s,r)=>s+r.HousingLevy,0))}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{fmt(filteredRows.reduce((s,r)=>s+r.Advance,0))}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{fmt(filteredRows.reduce((s,r)=>s+r.Loan,0))}</TableCell>
                    <TableCell className="text-right font-mono">{fmt(filteredRows.reduce((s,r)=>s+r.ElecWater,0))}</TableCell>
                    <TableCell className="text-right font-mono">{fmt(filteredRows.reduce((s,r)=>s+r.StaffUnion,0))}</TableCell>
                    <TableCell className="text-right font-mono text-red-600 dark:text-red-400">{fmt(grandTotal)}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
