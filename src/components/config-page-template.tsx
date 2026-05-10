import { useEffect, useState, useCallback } from "react";
import { query, execute } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

interface ConfigItem {
  Id: number;
  Name: string;
}

interface Props {
  title: string;
  description: string;
  tableName: string;
  icon: LucideIcon;
}

export function ConfigPageTemplate({ title, description, tableName, icon: Icon }: Props) {
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [search, setSearch] = useState("");
  
  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  
  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<ConfigItem | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data = await query<ConfigItem>(`SELECT Id, Name FROM ${tableName} ORDER BY Name`);
      setItems(data);
    } catch (err) {
      toast.error(`Failed to load ${title}`);
    }
  }, [tableName, title]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = items.filter(i => i.Name.toLowerCase().includes(search.toLowerCase()));

  const handleAdd = () => {
    setEditingId(null);
    setName("");
    setDialogOpen(true);
  };

  const handleEdit = (item: ConfigItem) => {
    setEditingId(item.Id);
    setName(item.Name);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Name is required");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await execute(`UPDATE ${tableName} SET Name = $1 WHERE Id = $2`, [trimmed, editingId]);
        toast.success("Updated successfully");
      } else {
        await execute(`INSERT INTO ${tableName} (Name) VALUES ($1)`, [trimmed]);
        toast.success("Added successfully");
      }
      setDialogOpen(false);
      loadData();
    } catch (err: any) {
      if (String(err).includes("UNIQUE")) {
        toast.error("This name already exists");
      } else {
        toast.error("Failed to save: " + String(err));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await execute(`DELETE FROM ${tableName} WHERE Id = $1`, [deleteTarget.Id]);
      toast.success("Deleted successfully");
      loadData();
    } catch (err: any) {
      if (String(err).includes("FOREIGN KEY")) {
        toast.error("Cannot delete because it is in use by an employee");
      } else {
        toast.error("Failed to delete: " + String(err));
      }
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        <Button onClick={handleAdd} className="gap-2"><Plus className="h-4 w-4" /> Add New</Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-16">#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-12 text-muted-foreground">
                    <Icon className="mx-auto h-12 w-12 mb-3 opacity-20" />
                    <p className="text-base font-medium">No records found</p>
                  </TableCell></TableRow>
                ) : filtered.map((item, i) => (
                  <TableRow key={item.Id} className="cursor-pointer hover:bg-muted/40" onDoubleClick={() => handleEdit(item)}>
                    <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                    <TableCell className="font-medium">{item.Name}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => { e.stopPropagation(); handleEdit(item); }}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); setDeleteTarget(item); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Form Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit" : "Add"} {title}</DialogTitle>
            <DialogDescription>Enter the name below. It must be unique.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Finance" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
