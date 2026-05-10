import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { query } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users, Briefcase, Monitor, Wallet, Settings, FileText,
  Landmark, FileCheck2, Receipt, Coins, PiggyBank,
  ArrowDownToLine, ArrowUpFromLine, Building2
} from "lucide-react";

const quickLinks = [
  { group: "Core", links: [
    { title: "Persons", path: "/persons", icon: Users },
    { title: "Employees", path: "/employees", icon: Briefcase },
    { title: "Payroll", path: "/payroll", icon: Wallet },
    { title: "System Users", path: "/software-users", icon: Monitor },
  ]},
  { group: "Configurations", links: [
    { title: "Company Info", path: "/company-info", icon: Building2 },
    { title: "Bank Names", path: "/bank-names", icon: Landmark },
    { title: "Departments", path: "/departments", icon: FileText },
    { title: "Positions", path: "/positions", icon: Briefcase },
    { title: "Settings", path: "/settings", icon: Settings },
  ]},
  { group: "Payroll Setup", links: [
    { title: "Allowances", path: "/setup/allowances", icon: ArrowUpFromLine },
    { title: "Deductions", path: "/setup/deductions", icon: ArrowDownToLine },
    { title: "Loans", path: "/setup/loans", icon: PiggyBank },
    { title: "Salary Advances", path: "/setup/salary-advances", icon: Coins },
    { title: "Bonus Payments", path: "/setup/bonus-payments", icon: Coins },
  ]},
  { group: "Reports", links: [
    { title: "Payslips", path: "/payslips", icon: Receipt },
    { title: "Tax Returns", path: "/tax-returns", icon: FileCheck2 },
    { title: "NSSF Returns", path: "/nssf-returns", icon: FileCheck2 },
    { title: "SHIF Returns", path: "/shif-returns", icon: FileCheck2 },
  ]}
];

export function DashboardPage() {
  const [stats, setStats] = useState({ persons: 0, employees: 0, users: 0, lastPayroll: "—" });

  useEffect(() => {
    (async () => {
      try {
        const [pRes, eRes, uRes, prRes] = await Promise.all([
          query<{ cnt: number }>("SELECT COUNT(*) as cnt FROM Persons WHERE Discontinued=0"),
          query<{ cnt: number }>("SELECT COUNT(*) as cnt FROM Employees WHERE EmployeeStatus='Active'"),
          query<{ cnt: number }>("SELECT COUNT(*) as cnt FROM software_users WHERE is_active=1"),
          query<{ Year: number; Month: number; Status: string }>(
            "SELECT Year, Month, Status FROM PayrollRuns ORDER BY Year DESC, Month DESC LIMIT 1"
          ),
        ]);
        const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const lastPr = prRes.length > 0 ? `${months[prRes[0].Month - 1]} ${prRes[0].Year} (${prRes[0].Status})` : "None";
        setStats({
          persons: pRes[0]?.cnt ?? 0,
          employees: eRes[0]?.cnt ?? 0,
          users: uRes[0]?.cnt ?? 0,
          lastPayroll: lastPr,
        });
      } catch {
        // Tables might not exist yet on first run
      }
    })();
  }, []);

  const cards = [
    { label: "Total Persons", value: String(stats.persons), desc: "Registered individuals", icon: Users, color: "text-blue-500" },
    { label: "Active Employees", value: String(stats.employees), desc: "Currently employed", icon: Briefcase, color: "text-emerald-500" },
    { label: "Software Users", value: String(stats.users), desc: "System accounts", icon: Monitor, color: "text-violet-500" },
    { label: "Latest Payroll", value: stats.lastPayroll, desc: "Most recent cycle", icon: Wallet, color: "text-amber-500" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Welcome to the payroll management system. Use the navigation menu to access different sections.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label} className="hover:shadow-md transition-shadow">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted-foreground">{card.label}</p>
                <card.icon className={`h-5 w-5 ${card.color} opacity-70`} />
              </div>
              <p className="mt-2 text-3xl font-bold tracking-tight">{card.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{card.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="pt-2 space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Quick Navigation</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {quickLinks.map((group) => (
            <Card key={group.group} className="flex flex-col border-none shadow-md bg-card/50">
              <CardHeader className="pb-2 border-b bg-muted/20">
                <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{group.group}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 pt-4">
                {group.links.map((link) => (
                  <Button
                    key={link.path}
                    variant="outline"
                    className="w-full justify-start h-10 border-border/50 hover:bg-muted/50 hover:text-foreground transition-all"
                    asChild
                  >
                    <Link to={link.path}>
                      <link.icon className="mr-3 h-4 w-4 text-primary/60" />
                      <span className="font-medium">{link.title}</span>
                    </Link>
                  </Button>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;