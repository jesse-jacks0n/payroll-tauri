import { useEffect, useState } from "react";
import { query, execute } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Search, Pencil, Trash2, X, Monitor, KeyRound } from "lucide-react";
import { toast } from "sonner";

interface SystemUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
  is_active: number;
  created_at: string;
}

export function SoftwareUsersPage() {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SystemUser | null>(null);
  const [form, setForm] = useState({ email: "", full_name: "", password: "", role: "viewer", is_active: "1" });

  const load = async () => {
    try {
      const rows = await query<SystemUser>("SELECT id, email, full_name, role, is_active, created_at FROM users ORDER BY email");
      setUsers(rows);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load users");
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return `${u.email} ${u.full_name} ${u.role}`.toLowerCase().includes(q);
  });

  const resetForm = () => { 
    setForm({ email: "", full_name: "", password: "", role: "viewer", is_active: "1" }); 
    setEditing(null); 
    setShowForm(false); 
  };

  const handleSave = async () => {
    if (!form.email.trim() || !form.full_name.trim()) {
      toast.error("Email and full name are required");
      return;
    }
    try {
      if (editing) {
        if (form.password.trim()) {
          await execute("UPDATE users SET email=$1, full_name=$2, role=$3, is_active=$4, password=$5, updated_at=datetime('now') WHERE id=$6",
            [form.email.trim(), form.full_name.trim(), form.role, Number(form.is_active), form.password, editing.id]);
        } else {
          await execute("UPDATE users SET email=$1, full_name=$2, role=$3, is_active=$4, updated_at=datetime('now') WHERE id=$5",
            [form.email.trim(), form.full_name.trim(), form.role, Number(form.is_active), editing.id]);
        }
        toast.success("User updated");
      } else {
        if (!form.password.trim()) {
          toast.error("Password is required for new users");
          return;
        }
        await execute("INSERT INTO users (email, full_name, role, is_active, password) VALUES ($1,$2,$3,$4,$5)",
          [form.email.trim(), form.full_name.trim(), form.role, Number(form.is_active), form.password]);
        toast.success("User created");
      }
      resetForm(); 
      load();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to save user");
    }
  };

  const handleDelete = async (id: number) => { 
    if (!window.confirm("Are you sure you want to delete this user?")) return;
    try {
      await execute("DELETE FROM users WHERE id=$1", [id]); 
      toast.success("User deleted");
      load(); 
    } catch(e) {
      console.error(e);
      toast.error("Failed to delete user");
    }
  };

  const startEdit = (u: SystemUser) => {
    setForm({ email: u.email, full_name: u.full_name, password: "", role: u.role, is_active: String(u.is_active) });
    setEditing(u); setShowForm(true);
  };

  const inputCls = "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors";

  const roleColor = (r: string) => {
    if (r === "admin") return "bg-violet-500/10 text-violet-600 border-violet-500/20";
    if (r === "operator") return "bg-blue-500/10 text-blue-600 border-blue-500/20";
    return "bg-slate-500/10 text-slate-600 border-slate-500/20";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Software Users</h1>
          <p className="text-sm text-muted-foreground">Manage system access and roles</p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(true); }} className="gap-2"><Plus className="h-4 w-4" /> Add User</Button>
      </div>

      {showForm && (
        <Card className="border-primary/20">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-lg">{editing ? "Edit User" : "New User"}</CardTitle>
            <Button variant="ghost" size="icon" onClick={resetForm}><X className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="space-y-1"><label className="text-sm font-medium">Email *</label><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="admin@payroll.local" /></div>
              <div className="space-y-1"><label className="text-sm font-medium">Full Name *</label><input className={inputCls} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="John Doe" /></div>
              <div className="space-y-1">
                <label className="text-sm font-medium flex items-center gap-1">
                  <KeyRound className="h-3.5 w-3.5" /> 
                  {editing ? "New Password" : "Password *"}
                </label>
                <input type="text" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={editing ? "Leave blank to keep current" : "••••••••"} />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Role</label>
                <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="viewer">Viewer</option>
                  <option value="operator">Operator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Active</label>
                <select className={inputCls} value={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.value })}>
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>
            </div>
            <div className="mt-4 flex gap-2 justify-end">
              <Button variant="outline" onClick={resetForm}>Cancel</Button>
              <Button onClick={handleSave}>{editing ? "Update" : "Create"}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input className={inputCls + " pl-9"} placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b bg-muted/50">
                <th className="text-left px-4 py-3 font-medium">Email</th>
                <th className="text-left px-4 py-3 font-medium">Full Name</th>
                <th className="text-center px-4 py-3 font-medium">Role</th>
                <th className="text-center px-4 py-3 font-medium">Active</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr></thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-12 text-muted-foreground">
                    <Monitor className="mx-auto h-10 w-10 mb-2 opacity-30" />No software users found
                  </td></tr>
                ) : filtered.map((u) => (
                  <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-medium">{u.email}</td>
                    <td className="px-4 py-3 text-muted-foreground">{u.full_name}</td>
                    <td className="px-4 py-3 text-center"><span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${roleColor(u.role)}`}>{u.role}</span></td>
                    <td className="px-4 py-3 text-center">{u.is_active ? <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> : <span className="inline-block h-2 w-2 rounded-full bg-red-500" />}</td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(u)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(u.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
