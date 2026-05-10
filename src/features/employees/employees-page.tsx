import { useEffect, useState, useCallback, useRef } from "react";
import { query, execute } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Search, Pencil, Trash2, Briefcase, Wallet, Upload, Download } from "lucide-react";
import { toast } from "sonner";
import Papa from "papaparse";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { EmployeeAllowancesSidebar } from "./employee-allowances-sidebar";

interface Employee {
  Id: number; PersonId: number; PersonName: string; StaffNo: string | null;
  DeptName: string | null; PosName: string | null; BankName: string | null;
  DateEmployed: string | null; BasicSalary: number; EmployeeStatus: string;
  EmploymentType: string; NssfNo: string | null; PinNo: string | null;
  BankAccNo: string | null; ShifNo: string | null; NhifNo: string | null;
  IsResident: number; NoNSSF: number; BriefNotes: string | null;
  TerminationDate: string | null; DepartmentId: number | null;
  PositionId: number | null; BankNameId: number | null;
  ReportsTo: number | null; GroupId: number | null;
}

interface LookupItem { Id: number; Name: string; }
interface PersonOption { Id: number; PersonName: string; NationalId: string | null; }
interface ReportsToOption { Id: number; PersonName: string; }

interface EmpForm {
  PersonId: string; DateEmployed: string; StaffNo: string;
  DepartmentId: string; PositionId: string; NssfNo: string; PinNo: string;
  BankAccNo: string; BankNameId: string; ShifNo: string; NhifNo: string;
  ReportsTo: string; BriefNotes: string; EmployeeStatus: string;
  BasicSalary: string; IsResident: boolean; NoNSSF: boolean;
  EmploymentType: string; Terminated: boolean; TerminationDate: string;
  GroupId: string;
}

const emptyForm: EmpForm = {
  PersonId: "", DateEmployed: new Date().toISOString().split("T")[0], StaffNo: "",
  DepartmentId: "none", PositionId: "none", NssfNo: "", PinNo: "", BankAccNo: "",
  BankNameId: "none", ShifNo: "", NhifNo: "", ReportsTo: "none", BriefNotes: "",
  EmployeeStatus: "Active", BasicSalary: "", IsResident: false, NoNSSF: false,
  EmploymentType: "Permanent", Terminated: false, TerminationDate: "", GroupId: "none",
};

export function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EmpForm>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [sidebarEmployee, setSidebarEmployee] = useState<Employee | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lookups
  const [persons, setPersons] = useState<PersonOption[]>([]);
  const [departments, setDepartments] = useState<LookupItem[]>([]);
  const [positions, setPositions] = useState<LookupItem[]>([]);
  const [banks, setBanks] = useState<LookupItem[]>([]);
  const [reportsToList, setReportsToList] = useState<ReportsToOption[]>([]);
  const [groups, setGroups] = useState<LookupItem[]>([]);
  const [personInfo, setPersonInfo] = useState("");

  const loadData = useCallback(async () => {
    const sql = `SELECT e.*, p.PersonName,
        d.Name AS DeptName, pos.Name AS PosName, b.Name AS BankName
      FROM Employees e
      INNER JOIN Persons p ON e.PersonId = p.Id
      LEFT JOIN Departments d ON e.DepartmentId = d.Id
      LEFT JOIN Positions pos ON e.PositionId = pos.Id
      LEFT JOIN BankNames b ON e.BankNameId = b.Id
      ORDER BY p.PersonName`;
    setEmployees(await query<Employee>(sql));
  }, []);

  const loadLookups = async () => {
    setPersons(await query<PersonOption>("SELECT Id, PersonName, NationalId FROM Persons WHERE Discontinued=0 ORDER BY PersonName"));
    setDepartments(await query<LookupItem>("SELECT Id, Name FROM Departments ORDER BY Name"));
    setPositions(await query<LookupItem>("SELECT Id, Name FROM Positions ORDER BY Name"));
    setBanks(await query<LookupItem>("SELECT Id, Name FROM BankNames ORDER BY Name"));
    setReportsToList(await query<ReportsToOption>(
      "SELECT e.Id, p.PersonName FROM Employees e INNER JOIN Persons p ON e.PersonId=p.Id WHERE e.EmployeeStatus='Active' ORDER BY p.PersonName"
    ));
    setGroups(await query<LookupItem>("SELECT Id, Name FROM PayrollGroups WHERE Active=1 ORDER BY Priority, Name"));
  };

  useEffect(() => { loadData(); }, [loadData]);

  const filtered = employees.filter((e) => {
    const q = search.toLowerCase();
    return `${e.PersonName} ${e.StaffNo ?? ""} ${e.DeptName ?? ""}`.toLowerCase().includes(q);
  });

  const loadPersonInfo = async (personId: string) => {
    if (!personId) { setPersonInfo(""); return; }
    const rows = await query<{ PersonName: string; Gender: string; PhoneNo: string; NationalId: string; Email: string }>(
      "SELECT PersonName, Gender, PhoneNo, NationalId, Email FROM Persons WHERE Id=$1", [Number(personId)]
    );
    if (rows.length > 0) {
      const r = rows[0];
      setPersonInfo(`${r.PersonName}  |  ${r.Gender || ""}  |  Phone: ${r.PhoneNo || "—"}  |  ID: ${r.NationalId || "—"}  |  ${r.Email || ""}`);
    }
  };

  const downloadCsvTemplate = async () => {
    try {
      // Fetch dynamic categories
      const categories = await query<{ Name: string }>(
        "SELECT Name FROM PayrollCategories WHERE Discontinued = 0 ORDER BY CategoryType, Name"
      );

      const headers = [
        "PersonName", "Gender", "PhoneNo", "NationalId", "Email", "Location", 
        "PostalAddress", "MaritalStatus", "DateEmployed", "StaffNo", "BasicSalary", 
        "EmployeeStatus", "EmploymentType", "PinNo", "NssfNo", "ShifNo", "NhifNo", 
        "BankAccNo", "IsResident", "NoNSSF"
      ];
      
      const sampleRow = [
        "John Doe", "Male", "0712345678", "12345678", "john@example.com", "Nairobi",
        "P.O Box 123", "Single", new Date().toISOString().split("T")[0], "EMP001", "30000",
        "Active", "Permanent", "A123456789Z", "123456", "SHIF123", "NHIF123",
        "0123456789", "1", "0"
      ];

      // Append dynamic categories to headers and sample row
      categories.forEach(cat => {
        headers.push(cat.Name);
        sampleRow.push("0");
      });

      const csvContent = [headers.join(","), sampleRow.join(",")].join("\n");
      
      const filePath = await save({
        filters: [{ name: 'CSV', extensions: ['csv'] }],
        defaultPath: 'Employee_Import_Template.csv',
      });

      if (filePath) {
        await writeTextFile(filePath, csvContent);
        toast.success("Template saved successfully.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to save template.");
    }
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        let successCount = 0;
        let errorCount = 0;
        const errLogs: string[] = [];

        try {
          const allCategories = await query<{ Id: number, Name: string }>(
            "SELECT Id, Name FROM PayrollCategories WHERE Discontinued = 0"
          );

          for (const row of results.data) {
            try {
              const name = row.PersonName?.trim();
              if (!name) throw new Error("PersonName is required");
              const gender = row.Gender?.trim() || "Other";
              const basicSalary = parseFloat(row.BasicSalary?.trim() || "0") || 0;

              const natId = row.NationalId?.trim();
              
              // 1. Check for duplicate person
              let personId: number | null = null;
              if (natId) {
                const rows = await query<{ Id: number }>("SELECT Id FROM Persons WHERE NationalId=$1", [natId]);
                if (rows.length > 0) personId = rows[0].Id;
              }
              if (!personId) {
                const rows = await query<{ Id: number }>("SELECT Id FROM Persons WHERE PersonName=$1 AND (NationalId IS NULL OR NationalId='')", [name]);
                if (rows.length > 0) personId = rows[0].Id;
              }

              // 2. Create person if not found
              if (!personId) {
                const res = await execute(
                  `INSERT INTO Persons (PersonName, Gender, PhoneNo, NationalId, Email, Location, PostalAddress, MaritalStatus, RegistrationDate, Discontinued) 
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, date('now'), 0)`,
                  [
                    name, gender, row.PhoneNo?.trim() || null, natId || null, 
                    row.Email?.trim() || null, row.Location?.trim() || null, 
                    row.PostalAddress?.trim() || null, row.MaritalStatus?.trim() || null
                  ]
                );
                personId = res.lastInsertId;
              }

              if (!personId) throw new Error("Failed to create Person record");

              // 3. Check if Employee already exists for this Person
              let employeeId: number | null = null;
              const existingEmp = await query<{ Id: number }>("SELECT Id FROM Employees WHERE PersonId=$1", [personId]);
              if (existingEmp.length > 0) {
                employeeId = existingEmp[0].Id;
                // We'll skip employee creation but still update allowances
              } else {
                // 4. Create Employee record
                const isRes = (row.IsResident?.trim().toLowerCase() === 'true' || row.IsResident === '1') ? 1 : 0;
                const noNssf = (row.NoNSSF?.trim().toLowerCase() === 'true' || row.NoNSSF === '1') ? 1 : 0;

                const resEmp = await execute(
                  `INSERT INTO Employees (PersonId, DateEmployed, StaffNo, BasicSalary, EmployeeStatus, EmploymentType, PinNo, NssfNo, ShifNo, NhifNo, BankAccNo, IsResident, NoNSSF) 
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
                  [
                    personId, 
                    row.DateEmployed?.trim() || new Date().toISOString().split("T")[0],
                    row.StaffNo?.trim() || null,
                    basicSalary,
                    row.EmployeeStatus?.trim() || "Active",
                    row.EmploymentType?.trim() || "Permanent",
                    row.PinNo?.trim() || null,
                    row.NssfNo?.trim() || null,
                    row.ShifNo?.trim() || null,
                    row.NhifNo?.trim() || null,
                    row.BankAccNo?.trim() || null,
                    isRes,
                    noNssf
                  ]
                );
                employeeId = resEmp.lastInsertId;
              }

              if (!employeeId) throw new Error("Failed to resolve Employee record");

              // 5. Handle dynamic allowances
              for (const cat of allCategories) {
                const valStr = row[cat.Name];
                if (valStr && valStr.trim() !== '') {
                  const val = parseFloat(valStr.trim());
                  if (val > 0) {
                    // Check if already assigned
                    const assigned = await query<{ Id: number }>(
                      "SELECT Id FROM EmployeeCategories WHERE EmployeeId=$1 AND CategoryId=$2",
                      [employeeId, cat.Id]
                    );
                    if (assigned.length === 0) {
                      await execute(
                        `INSERT INTO EmployeeCategories (EmployeeId, CategoryId, Amount, IsActive) VALUES ($1, $2, $3, 1)`,
                        [employeeId, cat.Id, val]
                      );
                    } else {
                      // Update existing assignment
                      await execute(
                        `UPDATE EmployeeCategories SET Amount=$1 WHERE Id=$2`,
                        [val, assigned[0].Id]
                      );
                    }
                  }
                }
              }

              successCount++;
            } catch (err: any) {
              errorCount++;
              errLogs.push(`Row error (${row.PersonName || 'Unknown'}): ${err.message}`);
            }
          }
        } catch (err: any) {
          toast.error("Failed to initialize import data.");
          console.error(err);
        }

        if (errorCount > 0) {
          toast.warning(`Processed ${successCount} employees. ${errorCount} failed.`, {
            description: "Check developer console for specific row errors."
          });
          console.error("CSV Import Errors:", errLogs);
        } else {
          toast.success(`Successfully processed ${successCount} employees and their allowances.`);
        }
        
        if (fileInputRef.current) fileInputRef.current.value = "";
        setImporting(false);
        loadData();
      },
      error: (err) => {
        toast.error("Failed to parse CSV file.");
        console.error(err);
        setImporting(false);
      }
    });
  };

  const handleAdd = async () => {
    setForm(emptyForm); setEditingId(null); setPersonInfo("");
    await loadLookups(); setDialogOpen(true);
  };

  const handleEdit = async (emp: Employee) => {
    await loadLookups();
    setForm({
      PersonId: String(emp.PersonId), DateEmployed: emp.DateEmployed ?? "",
      StaffNo: emp.StaffNo ?? "", DepartmentId: emp.DepartmentId ? String(emp.DepartmentId) : "none",
      PositionId: emp.PositionId ? String(emp.PositionId) : "none",
      NssfNo: emp.NssfNo ?? "", PinNo: emp.PinNo ?? "",
      BankAccNo: emp.BankAccNo ?? "", BankNameId: emp.BankNameId ? String(emp.BankNameId) : "none",
      ShifNo: emp.ShifNo ?? "", NhifNo: emp.NhifNo ?? "",
      ReportsTo: emp.ReportsTo ? String(emp.ReportsTo) : "none",
      BriefNotes: emp.BriefNotes ?? "", EmployeeStatus: emp.EmployeeStatus,
      BasicSalary: emp.BasicSalary > 0 ? String(emp.BasicSalary) : "",
      IsResident: emp.IsResident === 1, NoNSSF: emp.NoNSSF === 1,
      EmploymentType: emp.EmploymentType || "Permanent",
      Terminated: !!emp.TerminationDate,
      TerminationDate: emp.TerminationDate ?? "",
      GroupId: emp.GroupId ? String(emp.GroupId) : "none",
    });
    setEditingId(emp.Id);
    await loadPersonInfo(String(emp.PersonId));
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.PersonId) { toast.error("Please select a Person."); return; }
    if (!form.EmployeeStatus) { toast.error("Status is required."); return; }
    const salary = form.BasicSalary ? parseFloat(form.BasicSalary) : 0;
    if (isNaN(salary) || salary < 0) { toast.error("Basic Salary must be a valid number."); return; }

    setSaving(true);
    try {
      const deptId = form.DepartmentId && form.DepartmentId !== "none" ? Number(form.DepartmentId) : null;
      const posId = form.PositionId && form.PositionId !== "none" ? Number(form.PositionId) : null;
      const bankId = form.BankNameId && form.BankNameId !== "none" ? Number(form.BankNameId) : null;
      const rptTo = form.ReportsTo && form.ReportsTo !== "none" ? Number(form.ReportsTo) : null;
      const groupId = form.GroupId && form.GroupId !== "none" ? Number(form.GroupId) : null;
      const termDate = form.Terminated ? form.TerminationDate || null : null;

      const params = [
        Number(form.PersonId), form.DateEmployed, form.StaffNo.trim(),
        deptId, posId, form.NoNSSF ? "" : form.NssfNo.trim(), form.PinNo.trim(),
        form.BankAccNo.trim(), bankId, form.ShifNo.trim(), form.NhifNo.trim(),
        rptTo, form.BriefNotes.trim(), form.EmployeeStatus, salary,
        form.IsResident ? 1 : 0, form.NoNSSF ? 1 : 0, form.EmploymentType,
        termDate, groupId,
      ];

      if (editingId !== null) {
        await execute(
          `UPDATE Employees SET PersonId=$1,DateEmployed=$2,StaffNo=$3,DepartmentId=$4,
           PositionId=$5,NssfNo=$6,PinNo=$7,BankAccNo=$8,BankNameId=$9,ShifNo=$10,
           NhifNo=$11,ReportsTo=$12,BriefNotes=$13,EmployeeStatus=$14,BasicSalary=$15,
           IsResident=$16,NoNSSF=$17,EmploymentType=$18,TerminationDate=$19,GroupId=$20
           WHERE Id=$21`,
          [...params, editingId]
        );
        toast.success("Employee updated.");
      } else {
        await execute(
          `INSERT INTO Employees (PersonId,DateEmployed,StaffNo,DepartmentId,PositionId,
           NssfNo,PinNo,BankAccNo,BankNameId,ShifNo,NhifNo,ReportsTo,BriefNotes,
           EmployeeStatus,BasicSalary,IsResident,NoNSSF,EmploymentType,TerminationDate,GroupId)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
          params
        );
        toast.success("Employee created.");
      }
      setDialogOpen(false); loadData();
    } catch (err) {
      toast.error("Error saving: " + String(err));
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await execute("DELETE FROM Employees WHERE Id=$1", [deleteTarget.Id]);
      toast.success("Employee deleted."); setDeleteTarget(null); loadData();
    } catch (err) { toast.error("Error: " + String(err)); }
  };

  const statusBadge = (s: string) => {
    const colors: Record<string, string> = {
      Active: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
      Inactive: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
      Terminated: "bg-red-500/10 text-red-600 border-red-500/20",
      "On Leave": "bg-blue-500/10 text-blue-600 border-blue-500/20",
    };
    return <Badge variant="secondary" className={`text-xs ${colors[s] ?? ""}`}>{s}</Badge>;
  };

  const fmtSalary = (n: number) => n > 0 ? n.toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Employees</h1>
            <p className="text-sm text-muted-foreground">Manage employee records linked to persons.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <input 
            type="file" 
            accept=".csv" 
            className="hidden" 
            ref={fileInputRef} 
            onChange={handleImportCsv} 
          />
          <Button variant="outline" onClick={downloadCsvTemplate} className="gap-2" disabled={importing}>
            <Download className="h-4 w-4" /> Template
          </Button>
          <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="gap-2" disabled={importing}>
            <Upload className="h-4 w-4" /> {importing ? "Importing..." : "Import CSV"}
          </Button>
          <Button onClick={handleAdd} className="gap-2" disabled={importing}>
            <Plus className="h-4 w-4" /> Add Employee
          </Button>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search employees..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Staff No</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead className="text-right">Basic Salary</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-16 text-muted-foreground">
                    <Briefcase className="mx-auto h-12 w-12 mb-3 opacity-20" />
                    <p className="text-base font-medium">No employees found</p>
                  </TableCell></TableRow>
                ) : filtered.map((e, i) => (
                  <TableRow 
                    key={e.Id} 
                    className="cursor-pointer hover:bg-muted/40 " 
                    onClick={() => setSidebarEmployee(e)}
                    onDoubleClick={(ev) => { ev.stopPropagation(); handleEdit(e); }}
                  >
                    <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                    <TableCell className="font-medium">{e.PersonName}</TableCell>
                    <TableCell className="font-mono text-xs">{e.StaffNo || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{e.DeptName || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{e.PosName || "—"}</TableCell>
                    <TableCell className="text-right font-mono">{fmtSalary(e.BasicSalary)}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{e.EmploymentType}</TableCell>
                    <TableCell>{statusBadge(e.EmployeeStatus)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={(ev) => { ev.stopPropagation(); setSidebarEmployee(e); }} title="Manage Allowances">
                        <Wallet className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(ev) => { ev.stopPropagation(); handleEdit(e); }}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={(ev) => { ev.stopPropagation(); setDeleteTarget(e); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {filtered.length > 0 && (
            <div className="border-t px-4 py-3 text-sm text-muted-foreground">{filtered.length} employee{filtered.length !== 1 ? "s" : ""}</div>
          )}
        </CardContent>
      </Card>

      {/* ── Employee Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId !== null ? "Edit Employee" : "Add Employee"}</DialogTitle>
            <DialogDescription>Employees are extensions of Persons — select a Person first.</DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Person Selection */}
            <div className="space-y-2">
              <Label>Select Person *</Label>
              <Select value={form.PersonId} onValueChange={(val) => { setForm({ ...form, PersonId: val }); loadPersonInfo(val); }}>
                <SelectTrigger><SelectValue placeholder="-- Select a Person --" /></SelectTrigger>
                <SelectContent>
                  {persons.map((p) => (
                    <SelectItem key={p.Id} value={String(p.Id)}>
                      {p.PersonName}{p.NationalId ? `  (ID: ${p.NationalId})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {personInfo && (
                <p className="text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2 border">{personInfo}</p>
              )}
            </div>

            <div className="h-px bg-border" />

            {/* Employment fields — two columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Date Employed</Label>
                <Input type="date" value={form.DateEmployed} onChange={(e) => setForm({ ...form, DateEmployed: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Staff No</Label>
                <Input value={form.StaffNo} onChange={(e) => setForm({ ...form, StaffNo: e.target.value })} placeholder="e.g. EMP001" />
              </div>
              <div className="space-y-2">
                <Label>Department</Label>
                <Select value={form.DepartmentId} onValueChange={(val) => setForm({ ...form, DepartmentId: val })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {departments.map((d) => <SelectItem key={d.Id} value={String(d.Id)}>{d.Name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Position</Label>
                <Select value={form.PositionId} onValueChange={(val) => setForm({ ...form, PositionId: val })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {positions.map((p) => <SelectItem key={p.Id} value={String(p.Id)}>{p.Name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>NSSF No</Label>
                <Input value={form.NssfNo} disabled={form.NoNSSF} onChange={(e) => setForm({ ...form, NssfNo: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>PIN No (KRA)</Label>
                <Input value={form.PinNo} onChange={(e) => setForm({ ...form, PinNo: e.target.value })} />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox id="noNssf" checked={form.NoNSSF} onCheckedChange={(c) => setForm({ ...form, NoNSSF: !!c, NssfNo: c ? "" : form.NssfNo })} />
              <Label htmlFor="noNssf" className="text-sm cursor-pointer">No NSSF</Label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Bank Name</Label>
                <Select value={form.BankNameId} onValueChange={(val) => setForm({ ...form, BankNameId: val })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {banks.map((b) => <SelectItem key={b.Id} value={String(b.Id)}>{b.Name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Bank Acc No</Label>
                <Input value={form.BankAccNo} onChange={(e) => setForm({ ...form, BankAccNo: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>SHIF No</Label>
                <Input value={form.ShifNo} onChange={(e) => setForm({ ...form, ShifNo: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>NHIF No</Label>
                <Input value={form.NhifNo} onChange={(e) => setForm({ ...form, NhifNo: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Reports To</Label>
                <Select value={form.ReportsTo} onValueChange={(val) => setForm({ ...form, ReportsTo: val })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {reportsToList.map((r) => <SelectItem key={r.Id} value={String(r.Id)}>{r.PersonName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status *</Label>
                <Select value={form.EmployeeStatus} onValueChange={(val) => setForm({ ...form, EmployeeStatus: val })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Active", "Inactive", "Terminated", "On Leave"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Basic Salary *</Label>
                <Input type="number" value={form.BasicSalary} onChange={(e) => setForm({ ...form, BasicSalary: e.target.value })} placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <Label>Employment Type</Label>
                <Select value={form.EmploymentType} onValueChange={(val) => setForm({ ...form, EmploymentType: val })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Permanent", "Contract", "Casual", "Probation", "Intern"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Payroll Group</Label>
                <Select value={form.GroupId} onValueChange={(val) => setForm({ ...form, GroupId: val })}>
                  <SelectTrigger><SelectValue placeholder="(No Group)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">(No Group)</SelectItem>
                    {groups.map((g) => <SelectItem key={g.Id} value={String(g.Id)}>{g.Name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Checkbox id="resident" checked={form.IsResident} onCheckedChange={(c) => setForm({ ...form, IsResident: !!c })} />
                <Label htmlFor="resident" className="text-sm cursor-pointer">Compound Resident (E&W)</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="terminated" checked={form.Terminated} onCheckedChange={(c) => {
                  const checked = !!c;
                  setForm({ ...form, Terminated: checked, EmployeeStatus: checked ? "Terminated" : form.EmployeeStatus });
                }} />
                <Label htmlFor="terminated" className="text-sm cursor-pointer">Terminated</Label>
              </div>
            </div>

            {form.Terminated && (
              <div className="space-y-2 max-w-xs">
                <Label>Termination Date</Label>
                <Input type="date" value={form.TerminationDate} onChange={(e) => setForm({ ...form, TerminationDate: e.target.value })} />
              </div>
            )}

            <div className="space-y-2">
              <Label>Brief Notes</Label>
              <Textarea rows={2} value={form.BriefNotes} onChange={(e) => setForm({ ...form, BriefNotes: e.target.value })} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : editingId !== null ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Employee</AlertDialogTitle>
            <AlertDialogDescription>Delete employee record for <strong>{deleteTarget?.PersonName}</strong>?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Sidebar ── */}
      <EmployeeAllowancesSidebar 
        employeeId={sidebarEmployee?.Id ?? null} 
        employeeName={sidebarEmployee?.PersonName ?? ""} 
        onClose={() => setSidebarEmployee(null)} 
      />
    </div>
  );
}
