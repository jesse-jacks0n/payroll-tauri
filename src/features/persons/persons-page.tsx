import { useEffect, useState, useCallback } from "react";
import { query, execute, scalar } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Search, Pencil, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";

// ── Types ──
interface Person {
  Id: number;
  PersonName: string;
  Gender: string;
  PhoneNo: string | null;
  NationalId: string | null;
  Location: string | null;
  Email: string | null;
  PostalAddress: string | null;
  MaritalStatus: string | null;
  BriefNotes: string | null;
  Discontinued: number;
  RegistrationDate: string;
}

interface PersonForm {
  PersonName: string;
  Gender: string;
  PhoneNo: string;
  NationalId: string;
  Location: string;
  Email: string;
  PostalAddress: string;
  MaritalStatus: string;
  BriefNotes: string;
}

const emptyForm: PersonForm = {
  PersonName: "",
  Gender: "",
  PhoneNo: "",
  NationalId: "",
  Location: "",
  Email: "",
  PostalAddress: "",
  MaritalStatus: "",
  BriefNotes: "",
};

export function PersonsPage() {
  const [persons, setPersons] = useState<Person[]>([]);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<PersonForm>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);

  // ── Load persons from DB ──
  const loadData = useCallback(async () => {
    let sql: string;
    let params: unknown[];

    if (search.trim().length === 0) {
      sql = `SELECT Id, PersonName, Gender, PhoneNo, NationalId, Location, Email,
              PostalAddress, MaritalStatus, BriefNotes, Discontinued, RegistrationDate
             FROM Persons ORDER BY PersonName`;
      params = [];
    } else {
      sql = `SELECT Id, PersonName, Gender, PhoneNo, NationalId, Location, Email,
              PostalAddress, MaritalStatus, BriefNotes, Discontinued, RegistrationDate
             FROM Persons
             WHERE PersonName LIKE $1 OR NationalId LIKE $1 OR PhoneNo LIKE $1
             ORDER BY PersonName`;
      params = [`%${search.trim()}%`];
    }

    const rows = await query<Person>(sql, params);
    setPersons(rows);
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Open dialog for add ──
  const handleAdd = () => {
    setForm(emptyForm);
    setEditingId(null);
    setDialogOpen(true);
  };

  // ── Open dialog for edit ──
  const handleEdit = (person: Person) => {
    setForm({
      PersonName: person.PersonName,
      Gender: person.Gender ?? "",
      PhoneNo: person.PhoneNo ?? "",
      NationalId: person.NationalId ?? "",
      Location: person.Location ?? "",
      Email: person.Email ?? "",
      PostalAddress: person.PostalAddress ?? "",
      MaritalStatus: person.MaritalStatus ?? "",
      BriefNotes: person.BriefNotes ?? "",
    });
    setEditingId(person.Id);
    setDialogOpen(true);
  };

  // ── Save person ──
  const handleSave = async () => {
    if (!form.PersonName.trim()) {
      toast.error("Person name is required.");
      return;
    }
    if (!form.Gender) {
      toast.error("Gender is required.");
      return;
    }

    setSaving(true);
    try {
      if (editingId !== null) {
        await execute(
          `UPDATE Persons SET PersonName=$1, Gender=$2, PhoneNo=$3, NationalId=$4,
           Location=$5, Email=$6, PostalAddress=$7, MaritalStatus=$8, BriefNotes=$9
           WHERE Id=$10`,
          [
            form.PersonName.trim(),
            form.Gender,
            form.PhoneNo.trim() || null,
            form.NationalId.trim() || null,
            form.Location.trim() || null,
            form.Email.trim() || null,
            form.PostalAddress.trim() || null,
            form.MaritalStatus || null,
            form.BriefNotes.trim() || null,
            editingId,
          ]
        );
        toast.success("Person updated successfully.");
      } else {
        await execute(
          `INSERT INTO Persons (PersonName, RegistrationDate, Gender, PhoneNo, NationalId,
           Location, Email, PostalAddress, MaritalStatus, BriefNotes)
           VALUES ($1, date('now'), $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            form.PersonName.trim(),
            form.Gender,
            form.PhoneNo.trim() || null,
            form.NationalId.trim() || null,
            form.Location.trim() || null,
            form.Email.trim() || null,
            form.PostalAddress.trim() || null,
            form.MaritalStatus || null,
            form.BriefNotes.trim() || null,
          ]
        );
        toast.success("Person created successfully.");
      }
      setDialogOpen(false);
      loadData();
    } catch (err) {
      toast.error("Error saving person: " + String(err));
    } finally {
      setSaving(false);
    }
  };

  // ── Delete person ──
  const handleDelete = async () => {
    if (!deleteTarget) return;

    // Check for linked employees (same logic as C# PersonsPage)
    const linkedCount = await scalar<number>(
      "SELECT COUNT(*) FROM Employees WHERE PersonId=$1",
      [deleteTarget.Id]
    );

    if (linkedCount && linkedCount > 0) {
      toast.error(
        `Cannot delete '${deleteTarget.PersonName}' because they have a linked employee record. Delete the employee record first.`
      );
      setDeleteTarget(null);
      return;
    }

    try {
      await execute("DELETE FROM Persons WHERE Id=$1", [deleteTarget.Id]);
      toast.success(`Person '${deleteTarget.PersonName}' deleted.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error("Error deleting: " + String(err));
    }
  };

  const statusLabel = (d: number) =>
    d === 1 ? (
      <Badge variant="destructive" className="text-xs">Discontinued</Badge>
    ) : (
      <Badge variant="secondary" className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/15">Active</Badge>
    );

  return (
    <div className="space-y-6">
      {/* ── Page header ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Persons Register</h1>
            <p className="text-sm text-muted-foreground">
              View, add, edit, and manage all registered individuals in the system.
            </p>
          </div>
        </div>
        <Button onClick={handleAdd} className="gap-2">
          <Plus className="h-4 w-4" /> Add Person
        </Button>
      </div>

      {/* ── Search bar ── */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, ID, or phone..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* ── Data table ── */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>National ID</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {persons.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-16 text-muted-foreground">
                      <UserRound className="mx-auto h-12 w-12 mb-3 opacity-20" />
                      <p className="text-base font-medium">No persons found</p>
                      <p className="text-sm mt-1">Add a person to get started</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  persons.map((p, i) => (
                    <TableRow
                      key={p.Id}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                      onDoubleClick={() => handleEdit(p)}
                    >
                      <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                      <TableCell className="font-medium">{p.PersonName}</TableCell>
                      <TableCell className="text-muted-foreground">{p.Gender || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{p.PhoneNo || "—"}</TableCell>
                      <TableCell className="text-muted-foreground font-mono text-xs">{p.NationalId || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{p.Location || "—"}</TableCell>
                      <TableCell>{statusLabel(p.Discontinued)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEdit(p)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(p)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {persons.length > 0 && (
            <div className="border-t px-4 py-3 text-sm text-muted-foreground">
              {persons.length} person{persons.length !== 1 ? "s" : ""} total
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Add/Edit Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId !== null ? "Edit Person" : "Add New Person"}</DialogTitle>
            <DialogDescription>
              {editingId !== null
                ? "Update the person's details below."
                : "Fill in the details to register a new person."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4">
            <div className="sm:col-span-2 space-y-2">
              <Label htmlFor="personName">Full Name *</Label>
              <Input
                id="personName"
                placeholder="e.g. John Ochieng"
                value={form.PersonName}
                onChange={(e) => setForm({ ...form, PersonName: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="gender">Gender *</Label>
              <Select value={form.Gender} onValueChange={(val) => setForm({ ...form, Gender: val })}>
                <SelectTrigger id="gender">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="maritalStatus">Marital Status</Label>
              <Select value={form.MaritalStatus} onValueChange={(val) => setForm({ ...form, MaritalStatus: val })}>
                <SelectTrigger id="maritalStatus">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Single">Single</SelectItem>
                  <SelectItem value="Married">Married</SelectItem>
                  <SelectItem value="Divorced">Divorced</SelectItem>
                  <SelectItem value="Widowed">Widowed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                placeholder="e.g. 0712345678"
                value={form.PhoneNo}
                onChange={(e) => setForm({ ...form, PhoneNo: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="nationalId">National ID</Label>
              <Input
                id="nationalId"
                placeholder="e.g. 12345678"
                value={form.NationalId}
                onChange={(e) => setForm({ ...form, NationalId: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="e.g. john@example.com"
                value={form.Email}
                onChange={(e) => setForm({ ...form, Email: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                placeholder="e.g. Migori"
                value={form.Location}
                onChange={(e) => setForm({ ...form, Location: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <Label htmlFor="postalAddress">Postal Address</Label>
              <Input
                id="postalAddress"
                placeholder="e.g. P.O. Box 61-40400"
                value={form.PostalAddress}
                onChange={(e) => setForm({ ...form, PostalAddress: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <Label htmlFor="notes">Brief Notes</Label>
              <Textarea
                id="notes"
                placeholder="Optional notes about this person..."
                rows={2}
                value={form.BriefNotes}
                onChange={(e) => setForm({ ...form, BriefNotes: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : editingId !== null ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete confirmation ── */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Person</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.PersonName}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
