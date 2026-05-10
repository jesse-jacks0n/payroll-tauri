import { useState, useEffect, useCallback } from "react";
import { query } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { EditableCell } from "@/features/payroll/editable-cell";
import { saveFieldToSource, recalcEmployee } from "@/features/payroll/payroll-recalc";
import { Search, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";

interface EmployeeLoanRow {
  EmployeeId: number;
  PersonName: string;
  Amount: number;
}

export function LoansPage() {
  const [rows, setRows] = useState<EmployeeLoanRow[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const loadData = useCallback(async () => {
    try {
      const data = await query<EmployeeLoanRow>(`
        SELECT e.Id as EmployeeId, p.PersonName, 
               COALESCE((
                   SELECT ec.Amount 
                   FROM EmployeeCategories ec 
                   JOIN PayrollCategories pc ON ec.CategoryId = pc.Id 
                   WHERE ec.EmployeeId = e.Id 
                     AND pc.Code = 'LOAN' 
                     AND ec.IsActive = 1 
                     AND pc.Discontinued = 0
               ), 0) as Amount
        FROM Employees e
        INNER JOIN Persons p ON e.PersonId = p.Id
        WHERE e.EmployeeStatus = 'Active'
        ORDER BY p.PersonName
      `);
      setRows(data);
    } catch (err) {
      toast.error("Failed to load loans data: " + String(err));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCellSave = async (employeeId: number, newValue: number) => {
    try {
      // 1. Save to source of truth (EmployeeCategories)
      await saveFieldToSource(employeeId, "Loan", newValue);
      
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
      setRows(prev => prev.map(r => r.EmployeeId === employeeId ? { ...r, Amount: newValue } : r));
      toast.success("Loan amount saved successfully");
    } catch (err) {
      toast.error("Failed to save loan amount: " + String(err));
      throw err;
    }
  };

  const filteredRows = rows.filter(r => 
    r.PersonName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const totalLoan = filteredRows.reduce((sum, r) => sum + r.Amount, 0);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Loans</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage employee loan deductions for payroll. Changes automatically reflect in any currently generated unapproved payroll.</p>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <div>
              <CardTitle>Employee Loans</CardTitle>
              <CardDescription>Click any highlighted cell to edit the monthly deduction amount.</CardDescription>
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
                  <TableHead className="text-right w-48"><Pencil className="inline h-2.5 w-2.5 mr-1 text-primary/50" /> Monthly Deduction</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length > 0 ? (
                  filteredRows.map((r, i) => (
                    <TableRow key={r.EmployeeId} className="hover:bg-muted/30">
                      <TableCell className="text-center text-muted-foreground text-xs">{i + 1}</TableCell>
                      <TableCell className="font-medium text-sm">{r.PersonName}</TableCell>
                      <EditableCell 
                        value={r.Amount} 
                        onSave={(v) => handleCellSave(r.EmployeeId, v)} 
                        className="font-semibold"
                      />
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                      No employees found.
                    </TableCell>
                  </TableRow>
                )}
                {filteredRows.length > 0 && (
                  <TableRow className="bg-muted/60 font-bold border-t-2 text-sm">
                    <TableCell colSpan={2} className="text-right">TOTAL LOANS</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600 dark:text-emerald-400">{fmt(totalLoan)}</TableCell>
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
