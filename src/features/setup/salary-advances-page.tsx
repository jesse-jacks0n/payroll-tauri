import { useState, useEffect, useCallback } from "react";
import { query, execute } from "@/lib/db";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Search } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

interface EmployeeOption {
  Id: number;
  PersonName: string;
}

interface SalaryAdvance {
  id: number;
  employee_id: number;
  employee_name: string;
  issued_amount: number;
  remaining_balance: number;
  monthly_deduction: number | null;
  recovery_type: "one_time" | "installment";
  start_month: string;
  status: "active" | "completed" | "cancelled";
  issued_date: string;
  payment_method: string;
  reference: string;
  notes: string;
}

export function SalaryAdvancesPage() {
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  
  // Form State
  const [empId, setEmpId] = useState("");
  const [amount, setAmount] = useState("");
  const [recoveryType, setRecoveryType] = useState<"one_time" | "installment">("installment");
  const [monthlyDeduction, setMonthlyDeduction] = useState("");
  const [startMonth, setStartMonth] = useState("");
  const [issuedDate, setIssuedDate] = useState(new Date().toISOString().split("T")[0]);
  const [paymentMethod, setPaymentMethod] = useState("bank");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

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

      const advs = await query<SalaryAdvance>(`
        SELECT s.*, p.PersonName as employee_name 
        FROM salary_advances s
        JOIN Employees e ON s.employee_id = e.Id
        JOIN Persons p ON e.PersonId = p.Id
        ORDER BY s.created_at DESC
      `);
      setAdvances(advs);
    } catch (err) {
      toast.error("Failed to load data: " + String(err));
    }
  }, []);

  useEffect(() => {
    // Attempt to create table if it doesn't exist to ensure smooth running
    execute(`
      CREATE TABLE IF NOT EXISTS salary_advances (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id       INTEGER NOT NULL,
        issued_amount     REAL NOT NULL,
        remaining_balance REAL NOT NULL,
        monthly_deduction REAL,
        recovery_type     TEXT NOT NULL,
        start_month       TEXT NOT NULL,
        status            TEXT NOT NULL DEFAULT 'active',
        issued_date       TEXT NOT NULL,
        payment_method    TEXT,
        reference         TEXT,
        notes             TEXT,
        created_at        TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (employee_id) REFERENCES Employees(Id)
      )
    `).then(() => loadData()).catch(() => loadData());
  }, [loadData]);

  const handleSubmit = async () => {
    if (!empId) return toast.error("Please select an employee.");
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) return toast.error("Invalid amount.");
    
    let numDeduction = null;
    if (recoveryType === "installment") {
      numDeduction = parseFloat(monthlyDeduction);
      if (isNaN(numDeduction) || numDeduction <= 0) return toast.error("Invalid monthly deduction.");
      if (numDeduction > numAmount) return toast.error("Monthly deduction cannot exceed total amount.");
    }

    if (!startMonth.match(/^\d{4}-\d{2}$/)) return toast.error("Invalid start month format (YYYY-MM).");
    if (!issuedDate) return toast.error("Issued date is required.");

    try {
      await execute(`
        INSERT INTO salary_advances (
          employee_id, issued_amount, remaining_balance, monthly_deduction,
          recovery_type, start_month, status, issued_date, payment_method, reference, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9, $10)
      `, [
        Number(empId), numAmount, numAmount, numDeduction,
        recoveryType, startMonth, issuedDate, paymentMethod, reference, notes
      ]);
      toast.success("Salary advance issued successfully!");
      setIsDialogOpen(false);
      
      // Reset form
      setEmpId(""); setAmount(""); setMonthlyDeduction(""); setReference(""); setNotes("");
      loadData();
    } catch (err) {
      toast.error("Failed to issue advance: " + String(err));
    }
  };

  const handleCancel = async (id: number) => {
    if (!confirm("Are you sure you want to cancel this advance? This will stop future deductions.")) return;
    try {
      await execute("UPDATE salary_advances SET status = 'cancelled', updated_at = datetime('now') WHERE id = $1", [id]);
      toast.success("Advance cancelled.");
      loadData();
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleComplete = async (id: number) => {
    if (!confirm("Mark this advance as manually settled/completed?")) return;
    try {
      await execute("UPDATE salary_advances SET status = 'completed', remaining_balance = 0, updated_at = datetime('now') WHERE id = $1", [id]);
      toast.success("Advance marked as completed.");
      loadData();
    } catch (err) {
      toast.error(String(err));
    }
  };

  const filtered = advances.filter(a => {
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    if (searchTerm && !a.employee_name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  const fmt = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Salary Advances</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage, issue, and track employee salary advances.</p>
        </div>
        <Button onClick={() => setIsDialogOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Issue Advance
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <div className="flex items-center gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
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
                  <TableHead>Employee</TableHead>
                  <TableHead>Issued Month</TableHead>
                  <TableHead className="text-right">Issued Amount</TableHead>
                  <TableHead className="text-right">Remaining Bal.</TableHead>
                  <TableHead className="text-right">Monthly Ded.</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length > 0 ? (
                  filtered.map((a) => (
                    <TableRow key={a.id} className="text-sm hover:bg-muted/30">
                      <TableCell className="font-medium">{a.employee_name}</TableCell>
                      <TableCell>{a.start_month}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(a.issued_amount)}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{fmt(a.remaining_balance)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {a.recovery_type === "one_time" ? "One-time" : fmt(a.monthly_deduction ?? 0)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={
                          a.status === 'active' ? "default" :
                          a.status === 'completed' ? "secondary" : "destructive"
                        } className={
                          a.status === 'active' ? "bg-emerald-500 hover:bg-emerald-600" :
                          a.status === 'completed' ? "bg-muted text-muted-foreground" : "bg-red-500/10 text-red-600"
                        }>
                          {a.status.charAt(0).toUpperCase() + a.status.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        {a.status === "active" && (
                          <>
                            <Button variant="outline" size="sm" onClick={() => handleComplete(a.id)}>Settle</Button>
                            <Button variant="outline" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => handleCancel(a.id)}>Cancel</Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                      No salary advances found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Issue Advance Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Issue Salary Advance</DialogTitle>
            <DialogDescription>
              Record a new advance. It will automatically deduct from payroll starting the specified month.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Employee</Label>
              <Select value={empId} onValueChange={setEmpId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map(e => <SelectItem key={e.Id} value={String(e.Id)}>{e.PersonName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Amount</Label>
                <Input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label>Issued Date</Label>
                <Input type="date" value={issuedDate} onChange={e => setIssuedDate(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Recovery Type</Label>
                <Select value={recoveryType} onValueChange={(v: "one_time"|"installment") => setRecoveryType(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="one_time">One-time</SelectItem>
                    <SelectItem value="installment">Installment</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Start Month</Label>
                <Input type="month" value={startMonth} onChange={e => setStartMonth(e.target.value)} />
              </div>
            </div>

            {recoveryType === "installment" && (
              <div className="grid gap-2 animate-in fade-in slide-in-from-top-2">
                <Label>Monthly Deduction</Label>
                <Input type="number" min="0" step="0.01" value={monthlyDeduction} onChange={e => setMonthlyDeduction(e.target.value)} />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Payment Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="mpesa">M-Pesa</SelectItem>
                    <SelectItem value="bank">Bank Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Reference</Label>
                <Input placeholder="Txn ID" value={reference} onChange={e => setReference(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-2">
              <Label>Notes (Optional)</Label>
              <Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit}>Issue Advance</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
