/**
 * Payroll Recalculation & Field Persistence
 * ──────────────────────────────────────────
 * Handles saving edits to the employee source of truth (Employees table
 * or EmployeeCategories) and recalculating a single employee's payroll row.
 */

import { query, execute, getSetting } from "@/lib/db";
import { calcNSSF, calcSHIF, calcHousingLevy, calcPAYE } from "@/lib/payroll-calc";

// ── Column → Category Code mapping ──

export const EDITABLE_FIELDS: Record<
  string,
  { code: string | null; type: "basic" | "allowance" | "deduction" }
> = {
  Basic:      { code: null,          type: "basic" },
  Overtime:   { code: "OVERTIME",    type: "allowance" },
  HouseAllow: { code: "HOUSE_ALLOW", type: "allowance" },
  LeaveAllow: { code: "LEAVE_ALLOW", type: "allowance" },
  MedAllow:   { code: "MED_ALLOW",   type: "allowance" },
  ElecWater:  { code: "ELEC_WATER",  type: "deduction" },
  StaffUnion: { code: "UNION",       type: "deduction" },
  Loan:       { code: "LOAN",        type: "deduction" },
};

/**
 * Persist a single field edit to the source of truth.
 * - Basic → updates Employees.BasicSalary
 * - Others → upserts into EmployeeCategories
 */
export async function saveFieldToSource(
  employeeId: number,
  field: string,
  value: number
): Promise<void> {
  const mapping = EDITABLE_FIELDS[field];
  if (!mapping) throw new Error(`Unknown editable field: ${field}`);

  if (mapping.type === "basic") {
    await execute("UPDATE Employees SET BasicSalary=$1 WHERE Id=$2", [value, employeeId]);
    return;
  }

  const code = mapping.code!;
  const catRows = await query<{ Id: number }>(
    "SELECT Id FROM PayrollCategories WHERE Code=$1 AND Discontinued=0",
    [code]
  );
  if (catRows.length === 0) throw new Error(`Category ${code} not found`);
  const categoryId = catRows[0].Id;

  const existing = await query<{ Id: number }>(
    "SELECT Id FROM EmployeeCategories WHERE EmployeeId=$1 AND CategoryId=$2",
    [employeeId, categoryId]
  );

  if (existing.length > 0) {
    if (value === 0) {
      await execute("UPDATE EmployeeCategories SET Amount=0, IsActive=0 WHERE Id=$1", [existing[0].Id]);
    } else {
      await execute("UPDATE EmployeeCategories SET Amount=$1, IsActive=1 WHERE Id=$2", [value, existing[0].Id]);
    }
  } else if (value > 0) {
    await execute(
      "INSERT INTO EmployeeCategories (EmployeeId, CategoryId, Amount, IsActive) VALUES ($1, $2, $3, 1)",
      [employeeId, categoryId, value]
    );
  }
}

// ── Recalculation result shape (matches PayrollDetails columns) ──

export interface RecalcResult {
  Basic: number; Overtime: number; HouseAllow: number; LeaveAllow: number;
  MedAllow: number; OtherAllow: number; Bonus: number; Gross: number;
  NSSF: number; PAYE: number; SHIF: number; HousingLevy: number;
  Advance: number; ElecWater: number; Loan: number; StaffUnion: number;
  OtherDed: number; TotalDed: number; NetSalary: number;
}

/**
 * Recalculate a single employee's payroll from the source of truth,
 * update PayrollDetails, and return the new values.
 */
export async function recalcEmployee(
  employeeId: number,
  payrollRunId: number
): Promise<RecalcResult> {
  // 1. Load employee
  const emps = await query<{ BasicSalary: number; IsResident: number; NoNSSF: number }>(
    "SELECT BasicSalary, IsResident, NoNSSF FROM Employees WHERE Id=$1",
    [employeeId]
  );
  if (emps.length === 0) throw new Error("Employee not found");
  const emp = emps[0];
  const basic = emp.BasicSalary;

  // 2. Load system settings
  const nssfRate = await getSetting("NSSF", "EmployeeRate", 0.06);
  const nssfCeiling = await getSetting("NSSF", "Tier1Ceiling", 18000);
  const shifRate = await getSetting("SHIF", "Rate", 0.0275);
  const housingRate = await getSetting("HousingLevy", "Rate", 0.015);
  const housingLevyEnabled = await getSetting("HousingLevy", "Enabled", 1);
  const personalRelief = await getSetting("PAYE", "PersonalRelief", 2400);

  const payeSettings = await query<{ SettingKey: string; SettingValue: number }>(
    "SELECT SettingKey, SettingValue FROM SystemSettings WHERE Category='PAYE' ORDER BY DisplayOrder"
  );
  const payeMap: Record<string, number> = {};
  payeSettings.forEach((s) => { payeMap[s.SettingKey] = s.SettingValue; });

  const bands = [
    { width: payeMap["Band1Width"] ?? 24000, rate: payeMap["Band1Rate"] ?? 0.10 },
    { width: payeMap["Band2Width"] ?? 8333, rate: payeMap["Band2Rate"] ?? 0.25 },
    { width: payeMap["Band3Width"] ?? 467667, rate: payeMap["Band3Rate"] ?? 0.30 },
    { width: payeMap["Band4Width"] ?? 300000, rate: payeMap["Band4Rate"] ?? 0.325 },
  ];
  const lastBandRate = payeMap["Band5Rate"] ?? 0.35;

  // 3. Load employee categories (same logic as generatePayroll)
  const catRows = await query<{ Code: string; CategoryType: string; Amount: number }>(
    `SELECT pc.Code, pc.CategoryType, COALESCE(ec.Amount, pc.PresumedValue) AS Amount
     FROM PayrollCategories pc
     LEFT JOIN EmployeeCategories ec ON ec.CategoryId=pc.Id AND ec.EmployeeId=$1
     WHERE pc.Discontinued=0
       AND (ec.Id IS NOT NULL OR pc.SelectedByDefault=1)
       AND (ec.IsActive IS NULL OR ec.IsActive=1)`,
    [employeeId]
  );

  let houseAllow = 0, leaveAllow = 0, medAllow = 0, otherAllow = 0;
  let overtime = 0, elecWater = 0, staffUnion = 0, otherDed = 0, loan = 0;

  for (const cat of catRows) {
    const code = cat.Code ?? "";
    const amt = cat.Amount ?? 0;
    if (amt === 0) continue;
    if (code === "NSSF" || code === "SHIF" || code === "PAYE" || code === "HOUSING_LEVY") continue;

    if (cat.CategoryType === "Allowance" || cat.CategoryType === "Earning") {
      if (code === "HOUSE_ALLOW") houseAllow += amt;
      else if (code === "LEAVE_ALLOW") leaveAllow += amt;
      else if (code === "MED_ALLOW") medAllow += amt;
      else if (code === "OVERTIME") overtime += amt;
      else otherAllow += amt;
    } else if (cat.CategoryType === "Deduction") {
      if (code === "ELEC_WATER") { if (emp.IsResident) elecWater += amt; }
      else if (code === "UNION") staffUnion += amt;
      else if (code === "ADVANCE") { /* Ignored, handled by advance-engine */ }
      else if (code === "LOAN") loan += amt;
      else otherDed += amt;
    }
  }

  // Load advance deduction from tracking table
  const advRows = await query<{ sum: number }>(`
    SELECT SUM(deduction_amount) as sum FROM payroll_advance_deductions
    WHERE payroll_run_id = $1 AND employee_id = $2
  `, [payrollRunId, employeeId]);
  const advance = advRows[0]?.sum || 0;

  // Fetch Bonuses for this month
  const runs = await query<{ Year: number; Month: number }>(
    "SELECT Year, Month FROM PayrollRuns WHERE Id=$1",
    [payrollRunId]
  );
  if (runs.length === 0) throw new Error("Run not found");
  const periodStr = `${runs[0].Year}-${String(runs[0].Month).padStart(2, '0')}`;

  const bonusRows = await query<{ sum: number }>(
    "SELECT SUM(amount) as sum FROM bonuses WHERE employee_id=$1 AND payroll_month=$2",
    [employeeId, periodStr]
  );
  const bonus = bonusRows[0]?.sum || 0;

  // 4. Calculate
  const gross = basic + overtime + houseAllow + leaveAllow + medAllow + otherAllow + bonus;
  const nssf = emp.NoNSSF ? 0 : calcNSSF(gross, nssfRate, nssfCeiling);
  const shif = calcSHIF(gross, shifRate);
  const housingLevy = calcHousingLevy(gross, housingRate, housingLevyEnabled >= 1);
  const paye = calcPAYE(gross, nssf, bands, lastBandRate, personalRelief);
  const totalDed = nssf + paye + shif + housingLevy + elecWater + staffUnion + advance + loan + otherDed;
  const netSalary = gross - totalDed;

  const result: RecalcResult = {
    Basic: basic, Overtime: overtime, HouseAllow: houseAllow, LeaveAllow: leaveAllow,
    MedAllow: medAllow, OtherAllow: otherAllow, Bonus: bonus, Gross: gross,
    NSSF: nssf, PAYE: paye, SHIF: shif, HousingLevy: housingLevy,
    Advance: advance, ElecWater: elecWater, Loan: loan, StaffUnion: staffUnion,
    OtherDed: otherDed, TotalDed: totalDed, NetSalary: netSalary,
  };

  // 5. Update PayrollDetails
  await execute(
    `UPDATE PayrollDetails SET Basic=$1, Overtime=$2, HouseAllow=$3, LeaveAllow=$4,
     MedAllow=$5, OtherAllow=$6, Bonus=$7, Gross=$8, NSSF=$9, PAYE=$10, SHIF=$11,
     HousingLevy=$12, Advance=$13, ElecWater=$14, Loan=$15, StaffUnion=$16,
     OtherDed=$17, TotalDed=$18, NetSalary=$19
     WHERE PayrollRunId=$20 AND EmployeeId=$21`,
    [basic, overtime, houseAllow, leaveAllow, medAllow, otherAllow, bonus, gross,
     nssf, paye, shif, housingLevy, advance, elecWater, loan, staffUnion,
     otherDed, totalDed, netSalary, payrollRunId, employeeId]
  );

  return result;
}
