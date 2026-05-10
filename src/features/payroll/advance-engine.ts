import { query, execute } from "@/lib/db";

export interface AdvanceDeduction {
  advance_id: number;
  deduction_amount: number;
}

export interface AdvanceComputeResult {
  totalDeduction: number;
  deductions: AdvanceDeduction[];
}

/**
 * Computes salary advance deductions for an employee in a given period.
 * Does NOT mutate the database. Just computes what should be deducted.
 * 
 * @param employeeId The ID of the employee
 * @param year The payroll year
 * @param month The payroll month (1-12)
 * @param currentNetSalary The employee's net salary BEFORE advance deductions
 * @returns Object with total deduction and breakdown per advance.
 */
export async function computeSalaryAdvanceDeductions(
  employeeId: number,
  year: number,
  month: number,
  currentNetSalary: number
): Promise<AdvanceComputeResult> {
  // Format period as YYYY-MM
  const periodStr = `${year}-${String(month).padStart(2, '0')}`;

  // Step 1: Fetch active advances
  const advances = await query<{
    id: number;
    remaining_balance: number;
    recovery_type: "one_time" | "installment";
    monthly_deduction: number | null;
  }>(`
    SELECT id, remaining_balance, recovery_type, monthly_deduction
    FROM salary_advances
    WHERE employee_id = $1 
      AND status = 'active' 
      AND start_month <= $2 
      AND remaining_balance > 0
    ORDER BY created_at ASC
  `, [employeeId, periodStr]);

  let totalDeduction = 0;
  let availableNet = currentNetSalary;
  const deductions: AdvanceDeduction[] = [];

  // Step 2 & 3: Calculate deductions and apply net pay safety
  for (const adv of advances) {
    if (availableNet <= 0) break; // Cannot deduct any more

    let deductionAmount = 0;
    
    if (adv.recovery_type === "one_time") {
      deductionAmount = adv.remaining_balance;
    } else {
      deductionAmount = Math.min(adv.monthly_deduction || 0, adv.remaining_balance);
    }

    // Net pay safety (Step 3)
    if (deductionAmount > availableNet) {
      deductionAmount = availableNet;
    }

    if (deductionAmount > 0) {
      totalDeduction += deductionAmount;
      availableNet -= deductionAmount;
      deductions.push({
        advance_id: adv.id,
        deduction_amount: deductionAmount
      });
    }
  }

  return { totalDeduction, deductions };
}

/**
 * Saves computed deductions to a tracking table for a specific payroll run.
 */
export async function saveRunAdvanceDeductions(
  payrollRunId: number,
  employeeId: number,
  deductions: AdvanceDeduction[]
): Promise<void> {
  // Ensure table exists
  await execute(`
    CREATE TABLE IF NOT EXISTS payroll_advance_deductions (
      payroll_run_id INTEGER,
      employee_id INTEGER,
      advance_id INTEGER,
      deduction_amount REAL,
      PRIMARY KEY (payroll_run_id, employee_id, advance_id)
    )
  `);

  await execute(`DELETE FROM payroll_advance_deductions WHERE payroll_run_id = $1 AND employee_id = $2`, [payrollRunId, employeeId]);
  
  for (const ded of deductions) {
    await execute(`
      INSERT INTO payroll_advance_deductions (payroll_run_id, employee_id, advance_id, deduction_amount)
      VALUES ($1, $2, $3, $4)
    `, [payrollRunId, employeeId, ded.advance_id, ded.deduction_amount]);
  }
}

/**
 * Handle manual override of total advance deduction in UI.
 * Applies the new total across active advances sequentially.
 */
export async function overrideRunAdvanceDeduction(
  payrollRunId: number,
  employeeId: number,
  newTotalDeduction: number
): Promise<void> {
  const advances = await query<{id: number, remaining_balance: number}>(`
    SELECT id, remaining_balance
    FROM salary_advances
    WHERE employee_id = $1 AND status = 'active' AND remaining_balance > 0
    ORDER BY created_at ASC
  `, [employeeId]);

  let remainingToDistribute = newTotalDeduction;
  const newDeductions: AdvanceDeduction[] = [];

  for (const adv of advances) {
    if (remainingToDistribute <= 0) break;
    const amount = Math.min(adv.remaining_balance, remainingToDistribute);
    newDeductions.push({ advance_id: adv.id, deduction_amount: amount });
    remainingToDistribute -= amount;
  }

  if (remainingToDistribute > 0) {
    throw new Error("Override amount exceeds total outstanding advance balances.");
  }

  await saveRunAdvanceDeductions(payrollRunId, employeeId, newDeductions);
}

/**
 * Commits deductions after a payroll run is APPROVED.
 * Reduces remaining balance and updates status if fully recovered.
 */
export async function commitRunAdvanceDeductions(payrollRunId: number): Promise<void> {
  const deductions = await query<{ advance_id: number, deduction_amount: number }>(`
    SELECT advance_id, deduction_amount 
    FROM payroll_advance_deductions 
    WHERE payroll_run_id = $1
  `, [payrollRunId]);

  for (const ded of deductions) {
    if (ded.deduction_amount <= 0) continue;
    
    // Update balance
    await execute(`
      UPDATE salary_advances
      SET remaining_balance = ROUND(remaining_balance - $1, 2),
          updated_at = datetime('now')
      WHERE id = $2
    `, [ded.deduction_amount, ded.advance_id]);

    // Check if completed
    await execute(`
      UPDATE salary_advances
      SET status = 'completed', updated_at = datetime('now')
      WHERE id = $1 AND remaining_balance <= 0 AND status = 'active'
    `, [ded.advance_id]);
  }
}

