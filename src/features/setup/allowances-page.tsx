import { useState, useEffect, useCallback } from "react";
import { query } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { EditableCell } from "@/features/payroll/editable-cell";
import { saveFieldToSource, recalcEmployee } from "@/features/payroll/payroll-recalc";
import { Search, Pencil, Wallet, Users, Home, Clock } from "lucide-react";
import { Input } from "@/components/ui/input";

interface EmployeeAllowanceRow {
  EmployeeId: number;
  PersonName: string;
  HouseAllow: number;
  LeaveAllow: number;
  MedAllow: number;
  Overtime: number;
}

export function AllowancesPage() {
  const [rows, setRows] = useState<EmployeeAllowanceRow[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const loadData = useCallback(async () => {
    try {
      const data = await query<EmployeeAllowanceRow>(`
        SELECT e.Id as EmployeeId, p.PersonName, 
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'HOUSE_ALLOW' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as HouseAllow,
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'LEAVE_ALLOW' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as LeaveAllow,
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'MED_ALLOW' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as MedAllow,
               COALESCE((SELECT Amount FROM EmployeeCategories ec JOIN PayrollCategories pc ON ec.CategoryId = pc.Id WHERE ec.EmployeeId = e.Id AND pc.Code = 'OVERTIME' AND ec.IsActive = 1 AND pc.Discontinued = 0), 0) as Overtime
        FROM Employees e
        INNER JOIN Persons p ON e.PersonId = p.Id
        WHERE e.EmployeeStatus = 'Active'
        ORDER BY p.PersonName
      `);
      setRows(data);
    } catch (err) {
      toast.error("Failed to load allowances data: " + String(err));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCellSave = async (employeeId: number, field: string, newValue: number) => {
    try {
      // 1. Save to source of truth (EmployeeCategories)
      await saveFieldToSource(employeeId, field, newValue);
      
      // 2. Try to automatically update current month's payroll if one is "Generated"
      const now = new Date();
      const runs = await query<{ Id: number }>(
        "SELECT Id FROM PayrollRuns WHERE Year=$1 AND Month=$2 AND Status='Generated'",
        [now.getFullYear(), now.getMonth() + 1]
      );
      if (runs.length > 0) {
        await recalcEmployee(employeeId, runs[0].Id);
      }
      
      // 3. Update local UI state
      setRows(prev => prev.map(r => r.EmployeeId === employeeId ? { ...r, [field]: newValue } : r));
      toast.success("Allowance updated successfully");
    } catch (err) {
      toast.error("Failed to update allowance: " + String(err));
      throw err;
    }
  };

  const filteredRows = rows.filter(r => 
    r.PersonName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  
  // Statistics
  const totalHouse = filteredRows.reduce((sum, r) => sum + r.HouseAllow, 0);
  const totalLeave = filteredRows.reduce((sum, r) => sum + r.LeaveAllow, 0);
  const totalMed = filteredRows.reduce((sum, r) => sum + r.MedAllow, 0);
  const totalOvertime = filteredRows.reduce((sum, r) => sum + r.Overtime, 0);
  const grandTotal = totalHouse + totalLeave + totalMed + totalOvertime;
  
  const empsWithOvertime = filteredRows.filter(r => r.Overtime > 0).length;

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Allowances</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage employee allowances for payroll. Changes automatically reflect in any currently generated unapproved payroll.</p>
      </div>

      {/* Statistics Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Allowances</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{fmt(grandTotal)}</div>
            <p className="text-xs text-muted-foreground">Monthly total across filtered employees</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total House Allow</CardTitle>
            <Home className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{fmt(totalHouse)}</div>
            <p className="text-xs text-muted-foreground">Largest allowance category</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">With Overtime</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{empsWithOvertime} <span className="text-lg font-normal text-muted-foreground">/ {filteredRows.length}</span></div>
            <p className="text-xs text-muted-foreground">Employees logging overtime</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Other (Leave + Med)</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{fmt(totalLeave + totalMed)}</div>
            <p className="text-xs text-muted-foreground">Combined leave & medical benefits</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <div>
              <CardTitle>Employee Allowances</CardTitle>
              <CardDescription>Click any highlighted cell to edit the monthly allowance amount.</CardDescription>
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
                  <TableHead>Employee Name</TableHead>
                  <TableHead className="text-right"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> House Allow</TableHead>
                  <TableHead className="text-right"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> Leave Allow</TableHead>
                  <TableHead className="text-right"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> Med Allow</TableHead>
                  <TableHead className="text-right"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> Overtime</TableHead>
                  <TableHead className="text-right font-semibold">Total Allow</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length > 0 ? (
                  filteredRows.map((r, i) => (
                    <TableRow key={r.EmployeeId} className="hover:bg-muted/30">
                      <TableCell className="text-center text-muted-foreground text-xs">{i + 1}</TableCell>
                      <TableCell className="font-medium text-sm">{r.PersonName}</TableCell>
                      <EditableCell value={r.HouseAllow} onSave={(v) => handleCellSave(r.EmployeeId, "HouseAllow", v)} />
                      <EditableCell value={r.LeaveAllow} onSave={(v) => handleCellSave(r.EmployeeId, "LeaveAllow", v)} />
                      <EditableCell value={r.MedAllow} onSave={(v) => handleCellSave(r.EmployeeId, "MedAllow", v)} />
                      <EditableCell value={r.Overtime} onSave={(v) => handleCellSave(r.EmployeeId, "Overtime", v)} />
                      <TableCell className="text-right font-mono font-semibold">
                        {fmt(r.HouseAllow + r.LeaveAllow + r.MedAllow + r.Overtime)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                      No employees found.
                    </TableCell>
                  </TableRow>
                )}
                {filteredRows.length > 0 && (
                  <TableRow className="bg-muted/60 font-bold border-t-2 text-sm">
                    <TableCell colSpan={2} className="text-right">TOTAL</TableCell>
                    <TableCell className="text-right font-mono">{fmt(totalHouse)}</TableCell>
                    <TableCell className="text-right font-mono">{fmt(totalLeave)}</TableCell>
                    <TableCell className="text-right font-mono">{fmt(totalMed)}</TableCell>
                    <TableCell className="text-right font-mono">{fmt(totalOvertime)}</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600 dark:text-emerald-400">{fmt(grandTotal)}</TableCell>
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
