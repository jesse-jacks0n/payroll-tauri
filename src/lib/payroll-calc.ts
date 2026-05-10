/**
 * Payroll Calculation Utilities
 * ──────────────────────────────
 * Port of the C# StatutoryRulesEngine calculation methods.
 * These must produce IDENTICAL results to the legacy system.
 *
 * Key rule: PAYE taxable income = Gross - NSSF only.
 * SHIF and Housing Levy are NOT deducted from taxable income.
 * (Legacy system calls the 3-arg CalcPAYE overload which passes shif=0)
 */

// ── Types ──

export interface TaxBand {
  width: number;
  rate: number;
}

export interface PayrollSettings {
  nssfCeiling: number;
  nssfEmployeeRate: number;
  nssfEmployerRate: number;
  shifRate: number;
  housingLevyRate: number;
  housingLevyEnabled: boolean;
  personalRelief: number;
  insuranceRelief: number;
  nonResidentRate: number;
  taxBands: TaxBand[];
  lastBandRate: number;
}

// ── Kenyan 2024+ Defaults ──

export const KENYAN_DEFAULTS: PayrollSettings = {
  nssfCeiling: 18000,       // Tier I + II combined ceiling
  nssfEmployeeRate: 0.06,   // 6%
  nssfEmployerRate: 0.06,   // 6%
  shifRate: 0.0275,         // 2.75% of gross
  housingLevyRate: 0.015,   // 1.5% of gross
  housingLevyEnabled: true,
  personalRelief: 2400,     // Monthly KES
  insuranceRelief: 0,       // Monthly KES
  nonResidentRate: 0.30,    // 30% flat
  taxBands: [
    { width: 24000, rate: 0.10 },   // Band 1: 0–24,000 at 10%
    { width: 8333, rate: 0.25 },    // Band 2: 24,001–32,333 at 25%
    { width: 467667, rate: 0.30 },  // Band 3: 32,334–500,000 at 30%
    { width: 300000, rate: 0.325 }, // Band 4: 500,001–800,000 at 32.5%
  ],
  lastBandRate: 0.35,               // Band 5: 800,001+ at 35%
};

// ── Calculation Functions ──

/**
 * NSSF Employee Contribution
 * C# CalcNSSF: Math.Round(Math.Min(gross * rate, ceiling * rate), 2)
 * With ceiling=18000, rate=6% → max contribution = KES 1,080
 */
export function calcNSSF(
  gross: number,
  rate = KENYAN_DEFAULTS.nssfEmployeeRate,
  ceiling = KENYAN_DEFAULTS.nssfCeiling
): number {
  return Math.round(Math.min(gross * rate, ceiling * rate) * 100) / 100;
}

/**
 * NSSF Employer Contribution (same formula, separate rate)
 */
export function calcNSSFEmployer(
  gross: number,
  rate = KENYAN_DEFAULTS.nssfEmployerRate,
  ceiling = KENYAN_DEFAULTS.nssfCeiling
): number {
  return Math.round(Math.min(gross * rate, ceiling * rate) * 100) / 100;
}

/**
 * SHIF Contribution
 * C# CalcSHIF: Math.Round(gross * rate, 0) — rounds to whole number
 */
export function calcSHIF(gross: number, rate = KENYAN_DEFAULTS.shifRate): number {
  return Math.round(gross * rate);
}

/**
 * Housing Levy (Affordable Housing Levy)
 * C# CalcHousingLevy: if (!enabled) return 0; Math.Round(gross * rate, 2)
 */
export function calcHousingLevy(
  gross: number,
  rate = KENYAN_DEFAULTS.housingLevyRate,
  enabled = KENYAN_DEFAULTS.housingLevyEnabled
): number {
  if (!enabled) return 0;
  return Math.round(gross * rate * 100) / 100;
}

/**
 * PAYE (Pay As You Earn) for Resident Employees
 *
 * CRITICAL: Taxable = Gross - NSSF only.
 * SHIF is NOT deducted from taxable income.
 * Housing Levy is NOT deducted from taxable income.
 *
 * The legacy C# PayrollPage calls the 3-arg CalcPAYE overload:
 *   CalcPAYE(gross, nssf, extraRelief=0)
 * which internally calls CalcPAYE(gross, nssf, shif=0, extraRelief=0)
 *
 * Progressive tax bands are applied, then personal relief is subtracted.
 */
export function calcPAYE(
  gross: number,
  nssf: number,
  bands = KENYAN_DEFAULTS.taxBands,
  lastBandRate = KENYAN_DEFAULTS.lastBandRate,
  personalRelief = KENYAN_DEFAULTS.personalRelief,
  insuranceRelief = KENYAN_DEFAULTS.insuranceRelief,
  extraRelief = 0
): number {
  const taxable = gross - nssf;
  if (taxable <= 0) return 0;

  let tax = 0;
  let remaining = taxable;

  for (const band of bands) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, band.width);
    tax += slice * band.rate;
    remaining -= slice;
  }
  // Remainder goes into the last (uncapped) band
  if (remaining > 0) tax += remaining * lastBandRate;

  const totalRelief = personalRelief + insuranceRelief + extraRelief;
  tax -= totalRelief;

  return Math.round(Math.max(tax, 0) * 100) / 100;
}

/**
 * PAYE for Non-Resident Employees — flat rate on gross
 */
export function calcPAYENonResident(
  gross: number,
  rate = KENYAN_DEFAULTS.nonResidentRate
): number {
  return Math.round(gross * rate * 100) / 100;
}

/**
 * Tax before relief (for reporting — shows gross tax before personal relief)
 */
export function calcTaxBeforeRelief(
  taxableIncome: number,
  bands = KENYAN_DEFAULTS.taxBands,
  lastBandRate = KENYAN_DEFAULTS.lastBandRate
): number {
  if (taxableIncome <= 0) return 0;
  let tax = 0;
  let remaining = taxableIncome;
  for (const band of bands) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, band.width);
    tax += slice * band.rate;
    remaining -= slice;
  }
  if (remaining > 0) tax += remaining * lastBandRate;
  return Math.round(tax * 100) / 100;
}
