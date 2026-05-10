import { useState, useEffect } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { getDb, query } from "@/lib/db";
import { Building2, Save } from "lucide-react";

export function CompanyInfoPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [info, setInfo] = useState({
    name: "",
    address: "",
    phone: "",
    email: "",
    website: "",
  });

  const loadInfo = async () => {
    try {
      const rows = await query<{ SettingKey: string; Description: string }>(
        "SELECT SettingKey, Description FROM SystemSettings WHERE Category='CompanyInfo'"
      );
      const data = { ...info };
      rows.forEach(r => {
        if (r.SettingKey === "Name") data.name = r.Description || "";
        if (r.SettingKey === "Address") data.address = r.Description || "";
        if (r.SettingKey === "Phone") data.phone = r.Description || "";
        if (r.SettingKey === "Email") data.email = r.Description || "";
        if (r.SettingKey === "Website") data.website = r.Description || "";
      });
      setInfo(data);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load company info");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInfo();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const db = await getDb();
      const saveKey = async (key: string, val: string) => {
        await db.execute(
          `INSERT INTO SystemSettings (Category, SettingKey, Description) 
           VALUES ('CompanyInfo', $1, $2)
           ON CONFLICT(Category, SettingKey) DO UPDATE SET Description=excluded.Description`,
          [key, val]
        );
      };

      await saveKey("Name", info.name);
      await saveKey("Address", info.address);
      await saveKey("Phone", info.phone);
      await saveKey("Email", info.email);
      await saveKey("Website", info.website);

      toast.success("Company information saved.");
      // Trigger a custom event to notify the app layout to update the header
      window.dispatchEvent(new Event("company-info-updated"));
    } catch (e) {
      console.error(e);
      toast.error("Failed to save company info");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-muted-foreground">Loading...</div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Company Information</h1>
            <p className="text-sm text-muted-foreground">Manage your company profile details.</p>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Company Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Company Name</Label>
            <Input id="name" value={info.name} onChange={e => setInfo({ ...info, name: e.target.value })} placeholder="Acme Corp" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address">Physical Address</Label>
            <Input id="address" value={info.address} onChange={e => setInfo({ ...info, address: e.target.value })} placeholder="123 Business Rd, City" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input id="phone" value={info.phone} onChange={e => setInfo({ ...info, phone: e.target.value })} placeholder="+1234567890" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" value={info.email} onChange={e => setInfo({ ...info, email: e.target.value })} placeholder="contact@company.com" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="website">Website</Label>
            <Input id="website" value={info.website} onChange={e => setInfo({ ...info, website: e.target.value })} placeholder="https://www.company.com" />
          </div>

          <div className="pt-4 flex justify-end">
            <Button onClick={handleSave} disabled={saving}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving..." : "Save Details"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
