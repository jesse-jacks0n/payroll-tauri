import { useState, useEffect, useCallback } from "react";
import { query, execute } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Search, Trash2 } from "lucide-react";
import { recalcEmployee } from "@/features/payroll/payroll-recalc";

interface EmployeeOption {
  Id: number;
  PersonName: string;
}

interface BonusRecord {
  id: number;
  employee_id: number;
  employee_name: string;
  amount: number;
  payroll_month: string;
  reason: string;
  created_at: string;
}

export function BonusPaymentsPage() {
  const [bonuses, setBonuses] = useState<BonusRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [approvedMonths, setApprovedMonths] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  
  // Form State
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [payrollMonth, setPayrollMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [reason, setReason] = useState("");

  const loadData = useCallback(async () => {
    try {
      const emps = await query<EmployeeOption>(`
        SELECT e.Id, p.PersonName 
        FROM Employees e 
        JOIN Persons p ON e.PersonId = p.Id 
        WHERE e.EmployeeStatus = 'Active' 
        ORDER BY p.PersonName
      `);
      setEmployees(emps);

      const data = await query<BonusRecord>(`
        SELECT b.*, p.PersonName as employee_name 
        FROM bonuses b
        JOIN Employees e ON b.employee_id = e.Id
        JOIN Persons p ON e.PersonId = p.Id
        ORDER BY b.payroll_month DESC, p.PersonName ASC
      `);
      setBonuses(data);

      const approved = await query<{ Year: number; Month: number }>(`
        SELECT Year, Month FROM PayrollRuns WHERE Status='Approved'
      `);
      setApprovedMonths(approved.map(a => `${a.Year}-${String(a.Month).padStart(2, '0')}`));
    } catch (err) {
      toast.error("Failed to load bonuses: " + String(err));
    }
  }, []);

  useEffect(() => {
    execute(`
      CREATE TABLE IF NOT EXISTS bonuses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        payroll_month TEXT NOT NULL,
        reason TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (employee_id) REFERENCES Employees(Id)
      )
    `).then(() => loadData()).catch(() => loadData());
  }, [loadData]);

  const handleSubmit = async () => {
    if (selectedEmpIds.length === 0) return toast.error("Please select at least one employee.");
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) return toast.error("Invalid amount.");
    if (!payrollMonth.match(/^\d{4}-\d{2}$/)) return toast.error("Invalid payroll month format.");
    if (approvedMonths.includes(payrollMonth)) return toast.error("Cannot add bonus to an approved payroll month.");

    try {
      // Find if there's a generated run for this month to auto-recalc
      const [yearStr, monthStr] = payrollMonth.split("-");
      const runs = await query<{ Id: number }>(
        "SELECT Id FROM PayrollRuns WHERE Year=$1 AND Month=$2 AND Status='Generated'",
        [Number(yearStr), Number(monthStr)]
      );
      const activeRunId = runs.length > 0 ? runs[0].Id : null;

      // Insert for each selected employee
      for (const empId of selectedEmpIds) {
        await execute(`
          INSERT INTO bonuses (employee_id, amount, payroll_month, reason) 
          VALUES ($1, $2, $3, $4)
        `, [Number(empId), numAmount, payrollMonth, reason]);

        if (activeRunId) {
          await recalcEmployee(Number(empId), activeRunId);
        }
      }

      toast.success(`Bonus recorded for ${selectedEmpIds.length} employee(s).`);
      setIsDialogOpen(false);
      
      // Reset form
      setSelectedEmpIds([]); setAmount(""); setReason("");
      loadData();
    } catch (err) {
      toast.error("Failed to add bonus: " + String(err));
    }
  };

  const handleDelete = async (id: number, employeeId: number, monthStr: string) => {
    if (approvedMonths.includes(monthStr)) return toast.error("Cannot delete bonus from an approved payroll month.");
    if (!confirm("Remove this bonus?")) return;
    try {
      await execute("DELETE FROM bonuses WHERE id = $1", [id]);
      
      // Check if we need to auto-recalc
      const [year, month] = monthStr.split("-");
      const runs = await query<{ Id: number }>(
        "SELECT Id FROM PayrollRuns WHERE Year=$1 AND Month=$2 AND Status='Generated'",
        [Number(year), Number(month)]
      );
      if (runs.length > 0) {
        await recalcEmployee(employeeId, runs[0].Id);
      }

      toast.success("Bonus removed.");
      loadData();
    } catch (err) {
      toast.error(String(err));
    }
  };

  const filtered = bonuses.filter(b => 
    b.employee_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    b.payroll_month.includes(searchTerm)
  );

  const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const totalBonus = filtered.reduce((s, b) => s + b.amount, 0);

  // Simple multi-select toggle
  const toggleEmployee = (id: string) => {
    setSelectedEmpIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const selectAll = () => {
    if (selectedEmpIds.length === employees.length) {
      setSelectedEmpIds([]);
    } else {
      setSelectedEmpIds(employees.map(e => String(e.Id)));
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bonus Payments</h1>
          <p className="text-sm text-muted-foreground mt-1">Record one-off bonus payments for specific payroll months.</p>
        </div>
        <Button onClick={() => setIsDialogOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Add Bonus
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <CardTitle>Bonus History</CardTitle>
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search employee or YYYY-MM..."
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
                  <TableHead>Payroll Month</TableHead>
                  <TableHead>Employee Name</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length > 0 ? (
                  filtered.map((b) => (
                    <TableRow key={b.id} className="text-sm hover:bg-muted/30">
                      <TableCell className="font-mono text-muted-foreground">{b.payroll_month}</TableCell>
                      <TableCell className="font-medium">{b.employee_name}</TableCell>
                      <TableCell className="text-muted-foreground">{b.reason || "—"}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">{fmt(b.amount)}</TableCell>
                      <TableCell className="text-right">
                        {!approvedMonths.includes(b.payroll_month) && (
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:bg-red-50" onClick={() => handleDelete(b.id, b.employee_id, b.payroll_month)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                      No bonus payments found.
                    </TableCell>
                  </TableRow>
                )}
                {filtered.length > 0 && (
                  <TableRow className="bg-muted/60 font-bold border-t-2 text-sm">
                    <TableCell colSpan={3} className="text-right">TOTAL</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600 dark:text-emerald-400">{fmt(totalBonus)}</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add Bonus Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Bonus Payment</DialogTitle>
            <DialogDescription>
              Record a bonus for one or multiple employees. It will automatically be added to their gross pay for the selected month.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Payroll Month</Label>
                <Input type="month" value={payrollMonth} onChange={e => setPayrollMonth(e.target.value)} />
                {approvedMonths.includes(payrollMonth) && (
                  <p className="text-xs text-red-500 font-medium">This month is approved and locked.</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label>Bonus Amount</Label>
                <Input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
              </div>
            </div>

            <div className="grid gap-2">
              <Label>Reason (Optional)</Label>
              <Input placeholder="e.g. End of year performance" value={reason} onChange={e => setReason(e.target.value)} />
            </div>

            <div className="grid gap-2 border rounded-md p-3">
              <div className="flex justify-between items-center mb-2">
                <Label>Select Employee(s)</Label>
                <Button variant="outline" size="sm" className="h-6 text-xs" onClick={selectAll}>
                  {selectedEmpIds.length === employees.length ? "Deselect All" : "Select All"}
                </Button>
              </div>
              <div className="max-h-48 overflow-y-auto border rounded divide-y">
                {employees.map(e => (
                  <label key={e.Id} className="flex items-center gap-2 p-2 hover:bg-muted/50 cursor-pointer text-sm">
                    <input 
                      type="checkbox" 
                      checked={selectedEmpIds.includes(String(e.Id))} 
                      onChange={() => toggleEmployee(String(e.Id))}
                      className="rounded border-gray-300"
                    />
                    {e.PersonName}
                  </label>
                ))}
              </div>
              <div className="text-xs text-muted-foreground text-right mt-1">
                {selectedEmpIds.length} selected
              </div>
            </div>

          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={approvedMonths.includes(payrollMonth)}>Save Bonus</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
