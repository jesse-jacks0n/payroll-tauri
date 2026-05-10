#  Payroll System

A professional, high-performance desktop payroll management application built with **React**, **Tauri**, and **SQLite**. Designed for precision, compliance, and ease of use.

---

##  Screenshots

### Dashboard
![Dashboard Overview](./dashboard.png)
*Real-time insights into payroll runs, employee statistics, and statutory obligations.*

---

##  Key Features

- ** Automated Payroll Generation**: Calculate gross pay, deductions, and net salary with a single click.
- **🇰🇪 Statutory Compliance (Kenya 2024/2026)**:
  - **NSSF**: Tier I & Tier II calculations.
  - **SHIF**: Social Health Insurance Fund integration.
  - **Housing Levy**: Automatic 1.5% deduction handling.
  - **PAYE**: Updated tax brackets with relief application.
- ** Professional Payslips**: 
  - Generate elegant, print-ready payslips.
  - Export to **PDF** (via Print) or **Microsoft Excel**.
  - Bulk export capability for entire departments.
- ** Employee Management**: Comprehensive records including KRA PIN, NSSF/SHIF numbers, and bank details.
- ** Financial Modules**:
  - Loan management and automated recoveries.
  - Salary advances tracking.
  - Bonus and allowance configuration.
- ** Secure Architecture**:
  - Role-based access control (Admin/Operator).
  - Local SQLite database for data sovereignty.
  - License-locked for authorized installations.

---

##  Tech Stack

- **Frontend**: React 18, TypeScript, Vite
- **UI Components**: shadcn/ui, Tailwind CSS, Lucide Icons
- **Desktop Wrapper**: Tauri (Rust-based security and performance)
- **Database**: SQLite (local, file-based)
- **State Management**: Zustand
- **Exporting**: react-to-print, xlsx

---

##  Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://www.rust-lang.org/tools/install) (for Tauri)
- [Bun](https://bun.sh/) (recommended package manager)

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/jesse-jacks0n/payroll-tauri.git
   ```
2. Install dependencies:
   ```bash
   bun install
   ```
3. Start the development environment:
   ```bash
   bun tauri dev
   ```

### Building for Production
To create a bundled executable for Windows/macOS/Linux:
```bash
bun tauri build
```

---
*Built with ❤️ for efficient HR management.*
