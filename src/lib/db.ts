import Database from "@tauri-apps/plugin-sql";

let db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load("sqlite:payroll.db");
  }
  return db;
}

export async function initializeDatabase(): Promise<void> {
  const conn = await getDb();

  // ── Users table for authentication ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      email       TEXT    NOT NULL UNIQUE,
      password    TEXT    NOT NULL,
      full_name   TEXT    NOT NULL DEFAULT '',
      role        TEXT    NOT NULL DEFAULT 'operator',
      is_active   INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // ── Drop old schema tables if they exist ──
  try {
    const checkCols = await conn.select<{ name: string }[]>("PRAGMA table_info(persons)");
    const hasFirstName = checkCols.some((c) => c.name === "first_name");
    if (hasFirstName) {
      await conn.execute("DROP TABLE IF EXISTS software_users");
      await conn.execute("DROP TABLE IF EXISTS employees");
      await conn.execute("DROP TABLE IF EXISTS persons");
    }
  } catch (e) {
    console.error("Schema check failed", e);
  }

  // ── Lookup tables ──
  await conn.execute(`CREATE TABLE IF NOT EXISTS Departments (
    Id   INTEGER PRIMARY KEY AUTOINCREMENT,
    Name TEXT NOT NULL UNIQUE)`);

  await conn.execute(`CREATE TABLE IF NOT EXISTS Positions (
    Id   INTEGER PRIMARY KEY AUTOINCREMENT,
    Name TEXT NOT NULL UNIQUE)`);

  await conn.execute(`CREATE TABLE IF NOT EXISTS BankNames (
    Id   INTEGER PRIMARY KEY AUTOINCREMENT,
    Name TEXT NOT NULL UNIQUE)`);

  // ── Persons table (matches C# DatabaseHelper schema) ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS Persons (
      Id               INTEGER PRIMARY KEY AUTOINCREMENT,
      PersonName       TEXT    NOT NULL,
      RegistrationDate TEXT    NOT NULL DEFAULT (date('now')),
      Gender           TEXT    NOT NULL DEFAULT '',
      PhoneNo          TEXT,
      NationalId       TEXT,
      PostalAddress    TEXT,
      Location         TEXT,
      Email            TEXT,
      MaritalStatus    TEXT,
      BriefNotes       TEXT,
      Discontinued     INTEGER NOT NULL DEFAULT 0)
  `);

  // ── Employees table (matches C# DatabaseHelper schema) ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS Employees (
      Id              INTEGER PRIMARY KEY AUTOINCREMENT,
      PersonId        INTEGER NOT NULL,
      DateEmployed    TEXT,
      StaffNo         TEXT,
      DepartmentId    INTEGER,
      PositionId      INTEGER,
      NssfNo          TEXT,
      PinNo           TEXT,
      BankAccNo       TEXT,
      BankNameId      INTEGER,
      ShifNo          TEXT,
      NhifNo          TEXT,
      ReportsTo       INTEGER,
      BriefNotes      TEXT,
      BasicSalary     REAL NOT NULL DEFAULT 0,
      IsResident      INTEGER NOT NULL DEFAULT 0,
      NoNSSF          INTEGER NOT NULL DEFAULT 0,
      EmployeeStatus  TEXT NOT NULL DEFAULT 'Active',
      EmploymentType  TEXT NOT NULL DEFAULT 'Permanent',
      TerminationDate TEXT,
      GroupId          INTEGER,
      FOREIGN KEY (PersonId) REFERENCES Persons(Id))
  `);

  // ── PayrollCategories ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS PayrollCategories (
      Id                INTEGER PRIMARY KEY AUTOINCREMENT,
      CategoryType      TEXT NOT NULL,
      Name              TEXT NOT NULL,
      Code              TEXT,
      IsSystem          INTEGER NOT NULL DEFAULT 0,
      CalcMode          TEXT NOT NULL DEFAULT 'Fixed',
      Percentage        REAL NOT NULL DEFAULT 0,
      BaseSource        TEXT NOT NULL DEFAULT 'Basic',
      StartDate         TEXT,
      EndDate           TEXT,
      PresumedValue     REAL NOT NULL DEFAULT 0,
      SelectedByDefault INTEGER NOT NULL DEFAULT 0,
      Fixed             INTEGER NOT NULL DEFAULT 0,
      Discontinued      INTEGER NOT NULL DEFAULT 0,
      DisplayOrder      INTEGER NOT NULL DEFAULT 0)
  `);

  // ── EmployeeCategories ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS EmployeeCategories (
      Id          INTEGER PRIMARY KEY AUTOINCREMENT,
      EmployeeId  INTEGER NOT NULL,
      CategoryId  INTEGER NOT NULL,
      Amount      REAL NOT NULL DEFAULT 0,
      CalcMode    TEXT,
      Percentage  REAL NOT NULL DEFAULT 0,
      IsActive    INTEGER NOT NULL DEFAULT 1,
      EffectiveFrom TEXT,
      EffectiveTo   TEXT,
      Notes       TEXT,
      FOREIGN KEY (EmployeeId) REFERENCES Employees(Id),
      FOREIGN KEY (CategoryId) REFERENCES PayrollCategories(Id))
  `);

  // ── PayrollRuns ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS PayrollRuns (
      Id       INTEGER PRIMARY KEY AUTOINCREMENT,
      Year     INTEGER NOT NULL,
      Month    INTEGER NOT NULL,
      RunDate  TEXT NOT NULL,
      Status   TEXT NOT NULL DEFAULT 'Generated')
  `);

  // ── PayrollDetails ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS PayrollDetails (
      Id            INTEGER PRIMARY KEY AUTOINCREMENT,
      PayrollRunId  INTEGER NOT NULL,
      EmployeeId    INTEGER NOT NULL,
      Basic         REAL NOT NULL DEFAULT 0,
      Overtime      REAL NOT NULL DEFAULT 0,
      HouseAllow    REAL NOT NULL DEFAULT 0,
      LeaveAllow    REAL NOT NULL DEFAULT 0,
      MedAllow      REAL NOT NULL DEFAULT 0,
      OtherAllow    REAL NOT NULL DEFAULT 0,
      Bonus         REAL NOT NULL DEFAULT 0,
      Gross         REAL NOT NULL DEFAULT 0,
      NSSF          REAL NOT NULL DEFAULT 0,
      PAYE          REAL NOT NULL DEFAULT 0,
      SHIF          REAL NOT NULL DEFAULT 0,
      HousingLevy   REAL NOT NULL DEFAULT 0,
      Advance       REAL NOT NULL DEFAULT 0,
      ElecWater     REAL NOT NULL DEFAULT 0,
      Loan          REAL NOT NULL DEFAULT 0,
      StaffUnion    REAL NOT NULL DEFAULT 0,
      OtherDed      REAL NOT NULL DEFAULT 0,
      TotalDed      REAL NOT NULL DEFAULT 0,
      NetSalary     REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (PayrollRunId) REFERENCES PayrollRuns(Id),
      FOREIGN KEY (EmployeeId) REFERENCES Employees(Id))
  `);

  // ── SystemSettings (statutory rates) ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS SystemSettings (
      Id            INTEGER PRIMARY KEY AUTOINCREMENT,
      Category      TEXT NOT NULL,
      SettingKey     TEXT NOT NULL,
      SettingValue   REAL NOT NULL DEFAULT 0,
      Description    TEXT,
      DisplayOrder   INTEGER NOT NULL DEFAULT 0,
      UNIQUE(Category, SettingKey))
  `);

  // ── PayrollGroups ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS PayrollGroups (
      Id          INTEGER PRIMARY KEY AUTOINCREMENT,
      Name        TEXT NOT NULL UNIQUE,
      Description TEXT,
      Priority    INTEGER NOT NULL DEFAULT 0,
      Active      INTEGER NOT NULL DEFAULT 1,
      CreatedAt   TEXT NOT NULL DEFAULT (datetime('now')))
  `);

  // ── Salary Advances ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS salary_advances (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id       INTEGER NOT NULL,
      issued_amount     REAL NOT NULL,
      remaining_balance REAL NOT NULL,
      monthly_deduction REAL,
      recovery_type     TEXT NOT NULL,
      start_month       TEXT NOT NULL,
      status            TEXT NOT NULL DEFAULT 'active',
      issued_date       TEXT NOT NULL,
      payment_method    TEXT,
      reference         TEXT,
      notes             TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (employee_id) REFERENCES Employees(Id)
    )
  `);

  // ── Software Users table ──
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS software_users (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id   INTEGER REFERENCES Persons(Id),
      username    TEXT    NOT NULL UNIQUE,
      role        TEXT    NOT NULL DEFAULT 'viewer',
      is_active   INTEGER NOT NULL DEFAULT 1,
      last_login  TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // ── Seed statutory rates (Kenya 2026) ──
  const seedSetting = async (cat: string, key: string, val: number, desc: string, order: number) => {
    await conn.execute(
      `INSERT OR IGNORE INTO SystemSettings (Category,SettingKey,SettingValue,Description,DisplayOrder) VALUES ($1,$2,$3,$4,$5)`,
      [cat, key, val, desc, order]
    );
  };

  // NSSF
  await seedSetting("NSSF", "Tier1Ceiling", 18000, "Tier I pensionable earnings ceiling", 1);
  await seedSetting("NSSF", "Tier2Ceiling", 18000, "Tier I+II combined ceiling", 2);
  await seedSetting("NSSF", "EmployeeRate", 0.06, "Employee contribution rate", 3);
  await seedSetting("NSSF", "EmployerRate", 0.06, "Employer contribution rate", 4);

  // SHIF
  await seedSetting("SHIF", "Rate", 0.0275, "SHIF rate (percentage of gross)", 1);

  // Housing Levy
  await seedSetting("HousingLevy", "Rate", 0.015, "Housing Levy rate (1.5% of gross)", 1);
  await seedSetting("HousingLevy", "Enabled", 1, "Housing Levy enabled (1=yes, 0=no)", 2);

  // PAYE
  await seedSetting("PAYE", "Band1Width", 24000, "Band 1 width (KES)", 1);
  await seedSetting("PAYE", "Band1Rate", 0.10, "Band 1 rate (10%)", 2);
  await seedSetting("PAYE", "Band2Width", 8333, "Band 2 width (KES)", 3);
  await seedSetting("PAYE", "Band2Rate", 0.25, "Band 2 rate (25%)", 4);
  await seedSetting("PAYE", "Band3Width", 467667, "Band 3 width (KES)", 5);
  await seedSetting("PAYE", "Band3Rate", 0.30, "Band 3 rate (30%)", 6);
  await seedSetting("PAYE", "Band4Width", 300000, "Band 4 width (KES)", 7);
  await seedSetting("PAYE", "Band4Rate", 0.325, "Band 4 rate (32.5%)", 8);
  await seedSetting("PAYE", "Band5Rate", 0.35, "Band 5 rate (35%) remainder", 9);
  await seedSetting("PAYE", "PersonalRelief", 2400, "Monthly personal relief (KES)", 10);
  await seedSetting("PAYE", "NonResidentRate", 0.30, "Non-resident flat tax rate (30%)", 11);

  // ── Seed PayrollCategories ──
  const seedCat = async (type: string, name: string, code: string, pVal: number, selDef: number) => {
    await conn.execute(
      `INSERT INTO PayrollCategories (CategoryType, Name, Code, StartDate, PresumedValue, SelectedByDefault, Fixed, Discontinued) 
       SELECT $1, $2, $3, date('now'), $4, $5, 0, 0 
       WHERE NOT EXISTS (SELECT 1 FROM PayrollCategories WHERE Name = $2)`,
      [type, name, code, pVal, selDef]
    );
  };
  await seedCat("Allowance", "House allow", "HOUSE_ALLOW", 5000, 1);
  await seedCat("Allowance", "Leave allow", "LEAVE_ALLOW", 2000, 0);
  await seedCat("Allowance", "Med allow", "MED_ALLOW", 3000, 0);
  await seedCat("Allowance", "Transport allow", "TRANSPORT_ALLOW", 1500, 0);
  await seedCat("Allowance", "Airtime allow", "AIRTIME_ALLOW", 1000, 0);
  await seedCat("Allowance", "Overtime", "OVERTIME", 0, 0);

  await seedCat("Deduction", "Advance Salary", "ADVANCE", 0, 0);
  await seedCat("Deduction", "Electricity & Water", "ELEC_WATER", 500, 0);
  await seedCat("Deduction", "Loan", "LOAN", 0, 0);
  await seedCat("Deduction", "Staff union", "UNION", 200, 0);
  await seedCat("Deduction", "Welfare Fund", "WELFARE", 300, 0);

  // Seed default admin user if none exists
  const existing = await conn.select<{ cnt: number }[]>(
    "SELECT COUNT(*) as cnt FROM users"
  );
  if (existing[0].cnt === 0) {
    await conn.execute(
      "INSERT INTO users (email, password, full_name, role) VALUES ($1, $2, $3, $4)",
      ["admin@payroll.local", "admin123", "System Admin", "admin"]
    );
  }
}

// ---------- Generic helpers ----------

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const conn = await getDb();
  return conn.select<T[]>(sql, params);
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<{ rowsAffected: number; lastInsertId: number }> {
  const conn = await getDb();
  const result = await conn.execute(sql, params);
  return {
    rowsAffected: result.rowsAffected ?? 0,
    lastInsertId: result.lastInsertId ?? 0,
  };
}

export async function scalar<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<Record<string, T>>(sql, params);
  if (rows.length === 0) return null;
  const first = rows[0];
  const keys = Object.keys(first);
  return keys.length > 0 ? first[keys[0]] : null;
}

export async function getSetting(category: string, key: string, defaultValue: number): Promise<number> {
  const val = await scalar<number>(
    "SELECT SettingValue FROM SystemSettings WHERE Category=$1 AND SettingKey=$2",
    [category, key]
  );
  return val ?? defaultValue;
}
