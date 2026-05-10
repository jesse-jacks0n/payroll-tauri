import { useState, useEffect } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  PanelLeft,
  Sun,
  Moon,
  Settings,
  Wrench,
  Wallet,
  File,
  LogOut,
  ChevronsUpDown,
  ChevronDown,
  UserRound,
  Briefcase,
  Monitor,
  Building2,
  Landmark,
  Tags,
  FileText,
  ShieldCheck,
  Activity,
  HandCoins,
  CreditCard,
  Gift,
  PlusCircle,
  MinusCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppStore } from "@/store/app-store";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { query } from "@/lib/db";

const topNavItems = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
];

const personsSubItems = [
  { to: "/persons", icon: UserRound, label: "Persons" },
  { to: "/employees", icon: Briefcase, label: "Employees" },
  { to: "/software-users", icon: Monitor, label: "Software Users" },
];

const setupSubItems = [
  { to: "/setup/loans", icon: HandCoins, label: "Loans" },
  { to: "/setup/salary-advances", icon: CreditCard, label: "Salary Advances" },
  { to: "/setup/bonus-payments", icon: Gift, label: "Bonus Payments" },
  { to: "/setup/allowances", icon: PlusCircle, label: "Allowances" },
  { to: "/setup/deductions", icon: MinusCircle, label: "Deductions" },
];

const reportsSubItems = [
  { to: "/tax-returns", icon: FileText, label: "Tax Returns (PAYE)" },
  { to: "/nssf-returns", icon: ShieldCheck, label: "NSSF Returns" },
  { to: "/shif-returns", icon: Activity, label: "SHIF Returns" },
  { to: "/payslips", icon: FileText, label: "Payslips" },
];

const configSubItems = [
  { to: "/company-info", icon: Building2, label: "Company Info" },
  { to: "/bank-names", icon: Landmark, label: "Bank Names" },
  { to: "/departments", icon: Building2, label: "Departments" },
  { to: "/positions", icon: Tags, label: "Positions" },
];

const navLinkCls = (isActive: boolean) =>
  cn(
    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-sidebar-accent text-sidebar-accent-foreground"
      : "text-sidebar-foreground hover:bg-sidebar-accent/50"
  );

export function AppLayout() {
  const { sidebarOpen, toggleSidebar, theme, toggleTheme } = useAppStore();
  const { user, signOut } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [personsOpen, setPersonsOpen] = useState(() =>
    personsSubItems.some((i) => location.pathname.startsWith(i.to))
  );
  const [setupOpen, setSetupOpen] = useState(() =>
    setupSubItems.some((i) => location.pathname.startsWith(i.to))
  );
  const [reportsOpen, setReportsOpen] = useState(() =>
    reportsSubItems.some((i) => location.pathname.startsWith(i.to))
  );
  const [configOpen, setConfigOpen] = useState(() =>
    configSubItems.some((i) => location.pathname.startsWith(i.to))
  );

  const [companyName, setCompanyName] = useState<string>("");

  useEffect(() => {
    const loadCompanyName = async () => {
      try {
        const rows = await query<{ Description: string }>(
          "SELECT Description FROM SystemSettings WHERE Category='CompanyInfo' AND SettingKey='Name'"
        );
        if (rows.length > 0 && rows[0].Description) {
          setCompanyName(rows[0].Description);
        } else {
          setCompanyName("");
        }
      } catch (e) {
        // ignore
      }
    };

    loadCompanyName();
    const handleUpdate = () => loadCompanyName();
    window.addEventListener("company-info-updated", handleUpdate);
    return () => window.removeEventListener("company-info-updated", handleUpdate);
  }, []);

  const userEmail = user?.email ?? "User";
  const userName = user?.full_name || userEmail.split("@")[0];
  const userInitials = userName.slice(0, 2).toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const isPersonsActive = personsSubItems.some(
    (i) => location.pathname === i.to || location.pathname.startsWith(i.to + "/")
  );
  const isSetupActive = setupSubItems.some(
    (i) => location.pathname === i.to || location.pathname.startsWith(i.to + "/")
  );
  const isReportsActive = reportsSubItems.some(
    (i) => location.pathname === i.to || location.pathname.startsWith(i.to + "/")
  );
  const isConfigActive = configSubItems.some(
    (i) => location.pathname === i.to || location.pathname.startsWith(i.to + "/")
  );

  return (
    <TooltipProvider>
      <div className="flex h-screen overflow-hidden bg-background text-foreground">
        {/* Sidebar */}
        <aside
          className={cn(
            "print:hidden flex flex-col border-r bg-sidebar transition-all duration-200",
            sidebarOpen ? "w-60" : "w-14"
          )}
        >
          {/* Logo */}
          <div className="flex h-14 items-center gap-2 px-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground font-bold text-sm">
              P
            </div>
            {sidebarOpen && (
              <span className="text-lg font-semibold tracking-tight">
                Payroll
              </span>
            )}
          </div>

          <Separator />

          {/* Nav */}
          <ScrollArea className="flex-1 py-2">
            <nav className="flex flex-col gap-1 px-2">
              {/* Dashboard */}
              {topNavItems.map(({ to, icon: Icon, label }) => (
                <NavLink key={to} to={to} end className={({ isActive }) => navLinkCls(isActive)}>
                  <Icon className="h-4 w-4 shrink-0" />
                  {sidebarOpen && <span>{label}</span>}
                </NavLink>
              ))}

              {/* Persons dropdown group */}
              {sidebarOpen ? (
                <div>
                  <button
                    onClick={() => setPersonsOpen(!personsOpen)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isPersonsActive
                        ? "bg-sidebar-accent/60 text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                    )}
                  >
                    <Users className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">Persons</span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                        personsOpen && "rotate-180"
                      )}
                    />
                  </button>
                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200",
                      personsOpen ? "max-h-40 opacity-100" : "max-h-0 opacity-0"
                    )}
                  >
                    <div className="ml-4 border-l border-sidebar-border pl-2 mt-1 space-y-0.5">
                      {personsSubItems.map(({ to, icon: Icon, label }) => (
                        <NavLink
                          key={to}
                          to={to}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors",
                              isActive
                                ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
                            )
                          }
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{label}</span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* Collapsed: just show the Users icon with dropdown */
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "flex items-center justify-center rounded-md px-3 py-2 transition-colors",
                        isPersonsActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                      )}
                      title="Persons"
                    >
                      <Users className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start" className="w-44">
                    <DropdownMenuLabel>Persons</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {personsSubItems.map(({ to, icon: Icon, label }) => (
                      <DropdownMenuItem key={to} onClick={() => navigate(to)}>
                        <Icon className="mr-2 h-4 w-4" /> {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Payroll standalone link */}
              <NavLink to="/payroll" className={({ isActive }) => navLinkCls(isActive)}>
                <Wallet className="h-4 w-4 shrink-0" />
                {sidebarOpen && <span>Payroll</span>}
              </NavLink>

              {/* Setup dropdown group */}
              {sidebarOpen ? (
                <div>
                  <button
                    onClick={() => setSetupOpen(!setupOpen)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isSetupActive
                        ? "bg-sidebar-accent/60 text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                    )}
                  >
                    <Wrench className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">Setup</span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                        setupOpen && "rotate-180"
                      )}
                    />
                  </button>
                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200",
                      setupOpen ? "max-h-64 opacity-100" : "max-h-0 opacity-0"
                    )}
                  >
                    <div className="ml-4 border-l border-sidebar-border pl-2 mt-1 space-y-0.5">
                      {setupSubItems.map(({ to, icon: Icon, label }) => (
                        <NavLink
                          key={to}
                          to={to}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors",
                              isActive
                                ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
                            )
                          }
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{label}</span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "flex items-center justify-center rounded-md px-3 py-2 transition-colors",
                        isSetupActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                      )}
                      title="Setup"
                    >
                      <Wrench className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start" className="w-44">
                    <DropdownMenuLabel>Setup</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {setupSubItems.map(({ to, icon: Icon, label }) => (
                      <DropdownMenuItem key={to} onClick={() => navigate(to)}>
                        <Icon className="mr-2 h-4 w-4" /> {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Reports dropdown group */}
              {sidebarOpen ? (
                <div>
                  <button
                    onClick={() => setReportsOpen(!reportsOpen)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isReportsActive
                        ? "bg-sidebar-accent/60 text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                    )}
                  >
                    <File className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">Reports</span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                        reportsOpen && "rotate-180"
                      )}
                    />
                  </button>
                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200",
                      reportsOpen ? "max-h-52 opacity-100" : "max-h-0 opacity-0"
                    )}
                  >
                    <div className="ml-4 border-l border-sidebar-border pl-2 mt-1 space-y-0.5">
                      {reportsSubItems.map(({ to, icon: Icon, label }) => (
                        <NavLink
                          key={to}
                          to={to}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors",
                              isActive
                                ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
                            )
                          }
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{label}</span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "flex items-center justify-center rounded-md px-3 py-2 transition-colors",
                        isReportsActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                      )}
                      title="Reports"
                    >
                      <File className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start" className="w-44">
                    <DropdownMenuLabel>Reports</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {reportsSubItems.map(({ to, icon: Icon, label }) => (
                      <DropdownMenuItem key={to} onClick={() => navigate(to)}>
                        <Icon className="mr-2 h-4 w-4" /> {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Configurations dropdown group */}
              {sidebarOpen ? (
                <div>
                  <button
                    onClick={() => setConfigOpen(!configOpen)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isConfigActive
                        ? "bg-sidebar-accent/60 text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                    )}
                  >
                    <Settings className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">Configurations</span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                        configOpen && "rotate-180"
                      )}
                    />
                  </button>
                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200",
                      configOpen ? "max-h-40 opacity-100" : "max-h-0 opacity-0"
                    )}
                  >
                    <div className="ml-4 border-l border-sidebar-border pl-2 mt-1 space-y-0.5">
                      {configSubItems.map(({ to, icon: Icon, label }) => (
                        <NavLink
                          key={to}
                          to={to}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors",
                              isActive
                                ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
                            )
                          }
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{label}</span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "flex items-center justify-center rounded-md px-3 py-2 transition-colors",
                        isConfigActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                      )}
                      title="Configurations"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start" className="w-44">
                    <DropdownMenuLabel>Configurations</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {configSubItems.map(({ to, icon: Icon, label }) => (
                      <DropdownMenuItem key={to} onClick={() => navigate(to)}>
                        <Icon className="mr-2 h-4 w-4" /> {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </nav>
          </ScrollArea>

          {/* Sidebar bottom — Settings + User */}
          <div className="border-t px-2 py-2 space-y-1">
            <NavLink
              to="/settings"
              className={({ isActive }) => navLinkCls(isActive)}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {sidebarOpen && <span>Settings</span>}
            </NavLink>

            {sidebarOpen ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent/50 transition-colors">
                    <Avatar className="h-6 w-6">
                      <AvatarFallback className="text-[10px] bg-primary/20 text-primary">
                        {userInitials}
                      </AvatarFallback>
                    </Avatar>
                    <span className="flex-1 truncate text-left text-sm text-sidebar-foreground">
                      {userName}
                    </span>
                    <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top" className="w-56">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-sm font-medium">{userName}</p>
                    <p className="text-xs text-muted-foreground">{userEmail}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <button
                onClick={handleSignOut}
                className="flex w-full items-center justify-center rounded-md px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </aside>

        {/* Main content */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Top bar */}
          <header className="print:hidden flex h-14 items-center gap-4 border-b px-4">
            <Button variant="ghost" size="icon" onClick={toggleSidebar} className="h-8 w-8 shrink-0">
              <PanelLeft className="h-4 w-4" />
            </Button>

            <div className="flex-1 flex items-center overflow-hidden">
              {companyName && (
                <span className="text-sm font-semibold truncate bg-muted/50 px-3 py-1.5 rounded-full border border-border/50 text-muted-foreground flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5" />
                  {companyName}
                </span>
              )}
            </div>

            <Button variant="ghost" size="icon" onClick={toggleTheme} className="h-8 w-8">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 gap-2 px-2">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-[10px] bg-primary/20 text-primary">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm hidden sm:inline-block">{userName}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{userName}</p>
                  <p className="text-xs text-muted-foreground">{userEmail}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/settings")}>
                  <Settings className="mr-2 h-4 w-4" /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={toggleTheme}>
                  {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
                  {theme === "dark" ? "Light mode" : "Dark mode"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          {/* Page content */}
          <main className="flex-1 overflow-auto p-6 print:p-0 print:m-0 print:overflow-visible">
            <Outlet />
          </main>
        </div>

        <Toaster richColors position="top-right" />
      </div>
    </TooltipProvider>
  );
}
