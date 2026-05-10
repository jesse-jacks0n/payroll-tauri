import { useEffect, useState } from "react";
import { query, execute } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, X, Trash2, Wallet, RefreshCw } from "lucide-react";
import { toast } from "sonner";

interface EmployeeCategory {
  Id: number;
  EmployeeId: number;
  CategoryId: number;
  Amount: number;
  CategoryName: string;
  CategoryType: string;
}

interface PayrollCategory {
  Id: number;
  Name: string;
  CategoryType: string;
  Fixed: number;
  PresumedValue: number;
}

interface Props {
  employeeId: number | null;
  employeeName: string;
  onClose: () => void;
}

export function EmployeeAllowancesSidebar({ employeeId, employeeName, onClose }: Props) {
  const [categories, setCategories] = useState<EmployeeCategory[]>([]);
  const [availableCategories, setAvailableCategories] = useState<PayrollCategory[]>([]);
  const [loading, setLoading] = useState(false);

  // Form State
  const [categoryId, setCategoryId] = useState<string>("none");
  const [amount, setAmount] = useState<string>("");

  const loadData = async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      // Load assigned
      const assigned = await query<EmployeeCategory>(
        `SELECT ec.Id, ec.EmployeeId, ec.CategoryId, ec.Amount, pc.Name as CategoryName, pc.CategoryType 
         FROM EmployeeCategories ec
         JOIN PayrollCategories pc ON ec.CategoryId = pc.Id
         WHERE ec.EmployeeId = $1 AND ec.IsActive = 1
         ORDER BY pc.CategoryType, pc.Name`,
        [employeeId]
      );
      setCategories(assigned);

      // Load available (not discontinued)
      const available = await query<PayrollCategory>(
        `SELECT Id, Name, CategoryType, Fixed, PresumedValue 
         FROM PayrollCategories 
         WHERE Discontinued = 0 
         ORDER BY CategoryType, Name`
      );
      setAvailableCategories(available);
    } catch (err) {
      toast.error("Failed to load allowances.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  const handleAdd = async () => {
    if (!employeeId || categoryId === "none") {
      toast.error("Please select a category.");
      return;
    }
    const val = parseFloat(amount);
    if (isNaN(val) || val < 0) {
      toast.error("Please enter a valid amount.");
      return;
    }

    // Check if already exists
    const existing = categories.find((c) => String(c.CategoryId) === categoryId);
    if (existing) {
      toast.error("This category is already assigned to the employee.");
      return;
    }

    try {
      await execute(
        `INSERT INTO EmployeeCategories (EmployeeId, CategoryId, Amount, IsActive) VALUES ($1, $2, $3, 1)`,
        [employeeId, Number(categoryId), val]
      );
      toast.success("Allowance/Deduction added.");
      setCategoryId("none");
      setAmount("");
      loadData();
    } catch (err) {
      toast.error("Error adding category.");
    }
  };

  const handleRemove = async (id: number) => {
    try {
      await execute(`DELETE FROM EmployeeCategories WHERE Id = $1`, [id]);
      toast.success("Removed successfully.");
      loadData();
    } catch (err) {
      toast.error("Error removing category.");
    }
  };

  const handleCategoryChange = (val: string) => {
    setCategoryId(val);
    const cat = availableCategories.find(c => String(c.Id) === val);
    if (cat && cat.PresumedValue > 0) {
      setAmount(String(cat.PresumedValue));
    } else {
      setAmount("");
    }
  };

  if (!employeeId) return null;

  return (
    <>
      {/* Overlay */}
      <div 
        className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 transition-all duration-100"
        onClick={onClose}
      />
      
      {/* Sidebar */}
      <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[400px] bg-background border-l shadow-xl flex flex-col transform transition-transform duration-300 ease-in-out animate-in slide-in-from-right-full">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b bg-muted/30">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            <div>
              <h3 className="font-semibold text-lg">Allowances & Deductions</h3>
              <p className="text-xs text-muted-foreground">{employeeName}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        
        {/* Add New Form */}
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4 space-y-4">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="h-4 w-4" /> Assign New
            </h4>
            
            <div className="space-y-2">
              <Label className="text-xs">Category</Label>
              <Select value={categoryId} onValueChange={handleCategoryChange}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">-- Select --</SelectItem>
                  {availableCategories.map(c => (
                    <SelectItem key={c.Id} value={String(c.Id)}>
                      {c.Name} <span className="text-muted-foreground text-xs">({c.CategoryType})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Amount (KES)</Label>
              <Input 
                type="number" 
                placeholder="0.00" 
                value={amount} 
                onChange={e => setAmount(e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            <Button onClick={handleAdd} size="sm" className="w-full h-8 text-xs">
              Save Assignment
            </Button>
          </CardContent>
        </Card>

        {/* Existing Assignments */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold">Assigned Items</h4>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={loadData} disabled={loading}>
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>

          {categories.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground border rounded-lg bg-muted/10 border-dashed">
              <p className="text-xs">No allowances or deductions assigned.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {categories.map(c => (
                <div key={c.Id} className="flex items-center justify-between p-3 rounded-lg border bg-card hover:border-primary/30 transition-colors">
                  <div>
                    <p className="text-sm font-medium">{c.CategoryName}</p>
                    <p className="text-xs text-muted-foreground">{c.CategoryType}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-mono">{c.Amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleRemove(c.Id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
      </div>
    </>
  );
}
