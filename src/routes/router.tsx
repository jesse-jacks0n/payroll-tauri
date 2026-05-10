import { createBrowserRouter } from "react-router-dom";
import { AppLayout } from "@/components/app-layout";
import { AuthGuard } from "@/components/auth-guard";

export const router = createBrowserRouter([
  {
    path: "/login",
    lazy: () =>
      import("@/features/auth/login-page").then((m) => ({
        Component: m.LoginPage,
      })),
  },

  {
    element: <AuthGuard />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: "/",
            lazy: () =>
              import("@/features/dashboard/dashboard-page").then((m) => ({
                Component: m.DashboardPage,
              })),
          },
          {
            path: "/persons",
            lazy: () =>
              import("@/features/persons/persons-page").then((m) => ({
                Component: m.PersonsPage,
              })),
          },
          {
            path: "/employees",
            lazy: () =>
              import("@/features/employees/employees-page").then((m) => ({
                Component: m.EmployeesPage,
              })),
          },
          {
            path: "/payroll",
            lazy: () =>
              import("@/features/payroll/payroll-page").then((m) => ({
                Component: m.PayrollPage,
              })),
          },
          {
            path: "/software-users",
            lazy: () =>
              import("@/features/software-users/software-users-page").then(
                (m) => ({
                  Component: m.SoftwareUsersPage,
                })
              ),
          },
          {
            path: "/company-info",
            lazy: () =>
              import("@/features/configurations/company-info-page").then((m) => ({
                Component: m.CompanyInfoPage,
              })),
          },
          {
            path: "/bank-names",
            lazy: () =>
              import("@/features/configurations/bank-names-page").then((m) => ({
                Component: m.BankNamesPage,
              })),
          },
          {
            path: "/departments",
            lazy: () =>
              import("@/features/configurations/departments-page").then((m) => ({
                Component: m.DepartmentsPage,
              })),
          },
          {
            path: "/positions",
            lazy: () =>
              import("@/features/configurations/positions-page").then((m) => ({
                Component: m.PositionsPage,
              })),
          },
          {
            path: "/tax-returns",
            lazy: () =>
              import("@/features/reports/tax-returns-page").then((m) => ({
                Component: m.TaxReturnsPage,
              })),
          },
          {
            path: "/nssf-returns",
            lazy: () =>
              import("@/features/reports/nssf-returns-page").then((m) => ({
                Component: m.NSSFReturnsPage,
              })),
          },
          {
            path: "/shif-returns",
            lazy: () =>
              import("@/features/reports/shif-returns-page").then((m) => ({
                Component: m.SHIFReturnsPage,
              })),
          },
          {
            path: "/payslips",
            lazy: () =>
              import("@/features/reports/payslips-page").then((m) => ({
                Component: m.PayslipsPage,
              })),
          },
          // setup routes
          {
            path: "/setup/loans",
            lazy: () => import("@/features/setup/loans-page").then(m => ({ Component: m.LoansPage })),
          },
          {
            path: "/setup/salary-advances",
            lazy: () => import("@/features/setup/salary-advances-page").then(m => ({ Component: m.SalaryAdvancesPage })),
          },
          {
            path: "/setup/bonus-payments",
            lazy: () => import("@/features/setup/bonus-payments-page").then(m => ({ Component: m.BonusPaymentsPage })),
          },
          {
            path: "/setup/allowances",
            lazy: () => import("@/features/setup/allowances-page").then(m => ({ Component: m.AllowancesPage })),
          },
          {
            path: "/setup/deductions",
            lazy: () => import("@/features/setup/deductions-page").then(m => ({ Component: m.DeductionsPage })),
          },
          {
            path: "/settings",
            lazy: () => import("@/features/settings/settings-page").then(m => ({ Component: m.SettingsPage })),
          },
          // future routes go here
        ],
      },
    ],
  },
]);