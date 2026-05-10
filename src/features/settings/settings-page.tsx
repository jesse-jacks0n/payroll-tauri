import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { getDb, query } from "@/lib/db";
import { Settings, Download, Upload, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { save, open } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";

export function SettingsPage() {
  const [housingLevyEnabled, setHousingLevyEnabled] = useState<boolean>(true);
  const [dbPath, setDbPath] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Load the initial state from the database
  useEffect(() => {
    async function loadSettings() {
      try {
        const rows = await query<{ SettingValue: number }>(
          "SELECT SettingValue FROM SystemSettings WHERE Category='HousingLevy' AND SettingKey='Enabled'"
        );
        if (rows.length > 0) {
          setHousingLevyEnabled(rows[0].SettingValue === 1);
        }
        
        try {
          const path = await invoke<string>("get_db_path");
          setDbPath(path);
        } catch (e) {
          console.error("Failed to get db path", e);
        }
      } catch (err) {
        toast.error("Failed to load settings.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  // Update the database when the toggle is changed
  const handleToggleHousingLevy = async (checked: boolean) => {
    const newValue = checked ? 1 : 0;
    try {
      const db = await getDb();
      await db.execute(
        "UPDATE SystemSettings SET SettingValue = $1 WHERE Category = 'HousingLevy' AND SettingKey = 'Enabled'",
        [newValue]
      );
      setHousingLevyEnabled(checked);
      toast.success(`Housing Levy ${checked ? "enabled" : "disabled"} successfully.`);
    } catch (err) {
      toast.error("Failed to update setting.");
      console.error(err);
    }
  };

  const handleBackup = async () => {
    try {
      const path = await save({
        filters: [{
          name: "SQLite Database",
          extensions: ["db"]
        }],
        defaultPath: `payroll_backup_${new Date().toISOString().split('T')[0]}.db`
      });

      if (!path) return;

      await invoke("backup_db", { destinationPath: path });
      toast.success("Database backed up successfully to " + path);
    } catch (err) {
      console.error(err);
      toast.error("Failed to backup database.");
    }
  };

  const handleRestore = async () => {
    try {
      const path = await open({
        filters: [{
          name: "SQLite Database",
          extensions: ["db"]
        }],
        multiple: false
      });

      if (!path) return;

      const confirm = window.confirm("Are you sure you want to restore the database? This will overwrite all existing data and restart the application.");
      if (!confirm) return;

      await invoke("restore_db", { sourcePath: path });
      toast.success("Database restored successfully. Application will reload...", { duration: 5000 });
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (err) {
      console.error(err);
      toast.error("Failed to restore database. Make sure it is a valid SQLite file.");
    }
  };

  const handleOpenDbFolder = async () => {
    try {
      await invoke("open_db_folder");
    } catch (err) {
      console.error(err);
      toast.error("Failed to open database folder.");
    }
  };

  if (loading) return <div className="p-8 text-muted-foreground">Loading settings...</div>;

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Settings className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">System Settings</h1>
          <p className="text-sm text-muted-foreground">Manage global application preferences and statutory toggles.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Statutory Deductions</CardTitle>
          <CardDescription>
            Enable or disable specific statutory deductions globally. Changes here will immediately affect newly generated payrolls.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between space-x-2 rounded-lg border p-4 shadow-sm">
            <div className="flex flex-col space-y-1">
              <Label className="text-base font-semibold">Affordable Housing Levy</Label>
              <p className="text-sm text-muted-foreground">
                If disabled, the 1.5% Housing Levy deduction will be completely excluded from all payroll calculations, payslips, and reports.
              </p>
            </div>
            <Switch
              checked={housingLevyEnabled}
              onCheckedChange={handleToggleHousingLevy}
              className="ml-4"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Database Management</CardTitle>
          <CardDescription>
            Export the current database to a file for safekeeping, or restore from a previously exported backup.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {dbPath && (
            <div className="flex items-center justify-between p-4 border rounded-lg shadow-sm bg-muted/20">
              <div className="flex flex-col space-y-1 overflow-hidden pr-4">
                <Label className="text-base font-semibold">Database Location</Label>
                <p className="text-sm text-muted-foreground truncate" title={dbPath}>
                  {dbPath}
                </p>
              </div>
              <Button onClick={handleOpenDbFolder} variant="secondary" className="shrink-0">
                <FolderOpen className="mr-2 h-4 w-4" />
                Open Folder
              </Button>
            </div>
          )}
          <div className="flex items-center justify-between p-4 border rounded-lg shadow-sm">
            <div className="flex flex-col space-y-1">
              <Label className="text-base font-semibold">Backup Database</Label>
              <p className="text-sm text-muted-foreground">Save a copy of your payroll data to your device.</p>
            </div>
            <Button onClick={handleBackup} variant="outline" className="ml-4 shrink-0">
              <Download className="mr-2 h-4 w-4" />
              Backup
            </Button>
          </div>
          <div className="flex items-center justify-between p-4 border rounded-lg shadow-sm border-destructive/20 bg-destructive/5">
            <div className="flex flex-col space-y-1">
              <Label className="text-base font-semibold text-destructive">Restore Database</Label>
              <p className="text-sm text-muted-foreground">Warning: This will overwrite all current data. The app will restart after restoration.</p>
            </div>
            <Button onClick={handleRestore} variant="destructive" className="ml-4">
              <Upload className="mr-2 h-4 w-4" />
              Restore
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
