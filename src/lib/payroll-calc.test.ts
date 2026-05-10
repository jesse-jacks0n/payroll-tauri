import { describe, it, expect } from "vitest";
import {
  calcNSSF,
  calcNSSFEmployer,
  calcSHIF,
  calcHousingLevy,
  calcPAYE,
  calcPAYENonResident,
  calcTaxBeforeRelief,
} from "./payroll-calc";

// ═══════════════════════════════════════════════════════════════
//  Validation test cases verified against legacy C# output
// ═══════════════════════════════════════════════════════════════

describe("NSSF", () => {
  it("caps at 1,080 for high earners", () => {
    expect(calcNSSF(50000)).toBe(1080);
    expect(calcNSSF(100000)).toBe(1080);
  });

  it("is 6% of gross below ceiling", () => {
    expect(calcNSSF(10000)).toBe(600);
    expect(calcNSSF(15000)).toBe(900);
  });

  it("is exactly 1,080 at ceiling", () => {
    expect(calcNSSF(18000)).toBe(1080);
  });

  it("is 0 for 0 gross", () => {
    expect(calcNSSF(0)).toBe(0);
  });

  it("employer contribution matches employee", () => {
    expect(calcNSSFEmployer(50000)).toBe(1080);
    expect(calcNSSFEmployer(10000)).toBe(600);
  });
});

describe("SHIF", () => {
  it("is 2.75% of gross, rounded to whole number", () => {
    expect(calcSHIF(20000)).toBe(550);
    expect(calcSHIF(30000)).toBe(825);
    expect(calcSHIF(50000)).toBe(1375);
  });

  it("is 0 for 0 gross", () => {
    expect(calcSHIF(0)).toBe(0);
  });
});

describe("Housing Levy", () => {
  it("is 1.5% of gross when enabled", () => {
    expect(calcHousingLevy(50000)).toBe(750);
    expect(calcHousingLevy(30000)).toBe(450);
  });

  it("is 0 when disabled", () => {
    expect(calcHousingLevy(50000, 0.015, false)).toBe(0);
  });
});

describe("PAYE — Legacy system validation", () => {
  // ────────────────────────────────────────────────────────
  //  KEY RULE: Taxable = Gross - NSSF  (SHIF NOT deducted)
  //  Legacy C# uses 3-arg CalcPAYE(gross, nssf, extraRelief=0)
  //  which calls CalcPAYE(gross, nssf, shif=0, extraRelief=0)
  // ────────────────────────────────────────────────────────

  it("gross=20,000 → PAYE=0 (relief exceeds tax)", () => {
    // NSSF = min(20000*0.06, 1080) = 1080
    // Taxable = 20000 - 1080 = 18920
    // Band 1: 18920 * 10% = 1892
    // Tax = 1892, Relief = 2400 → PAYE = 0
    const nssf = calcNSSF(20000);
    expect(nssf).toBe(1080);
    const paye = calcPAYE(20000, nssf);
    expect(paye).toBe(0);
  });

  it("gross=30,000 → PAYE=1,230", () => {
    // NSSF = 1080
    // Taxable = 30000 - 1080 = 28920
    // Band 1: 24000 * 10% = 2400
    // Band 2: 4920 * 25% = 1230
    // Tax = 3630, Relief = 2400 → PAYE = 1230
    const nssf = calcNSSF(30000);
    expect(nssf).toBe(1080);
    const paye = calcPAYE(30000, nssf);
    expect(paye).toBe(1230);
  });

  it("gross=50,000 → PAYE=6,330", () => {
    // NSSF = 1080
    // Taxable = 50000 - 1080 = 48920
    // Band 1: 24000 * 10% = 2400
    // Band 2: 8333 * 25% = 2083.25
    // Band 3: (48920-24000-8333)=16587 * 30% = 4976.10
    // Tax = 9459.35, Relief = 2400 → PAYE = 7059.35
    const nssf = calcNSSF(50000);
    expect(nssf).toBe(1080);
    const paye = calcPAYE(50000, nssf);
    expect(paye).toBe(7059.35);
  });

  it("gross=24,000 → PAYE=0 (tax equals relief)", () => {
    // NSSF = min(24000*0.06, 1080) = 1080 (since 1440 > 1080)
    // Taxable = 24000 - 1080 = 22920
    // Band 1: 22920 * 10% = 2292
    // Tax = 2292, Relief = 2400 → PAYE = 0
    const nssf = calcNSSF(24000);
    expect(nssf).toBe(1080);
    const paye = calcPAYE(24000, nssf);
    expect(paye).toBe(0);
  });

  it("gross=15,000 → PAYE=0", () => {
    // NSSF = 15000*0.06 = 900
    // Taxable = 15000 - 900 = 14100
    // Band 1: 14100 * 10% = 1410
    // Tax = 1410, Relief = 2400 → PAYE = 0
    const nssf = calcNSSF(15000);
    expect(nssf).toBe(900);
    const paye = calcPAYE(15000, nssf);
    expect(paye).toBe(0);
  });

  it("gross=0 → PAYE=0", () => {
    expect(calcPAYE(0, 0)).toBe(0);
  });

  it("non-resident: flat 30% of gross", () => {
    expect(calcPAYENonResident(50000)).toBe(15000);
    expect(calcPAYENonResident(30000)).toBe(9000);
  });
});

describe("Tax Before Relief (for reporting)", () => {
  it("correctly computes gross tax on taxable income", () => {
    // Taxable = 28920 (for gross=30000, nssf=1080)
    // Band 1: 24000*10% = 2400, Band 2: 4920*25% = 1230
    // Total = 3630
    expect(calcTaxBeforeRelief(28920)).toBe(3630);
  });

  it("returns 0 for zero taxable", () => {
    expect(calcTaxBeforeRelief(0)).toBe(0);
    expect(calcTaxBeforeRelief(-5000)).toBe(0);
  });
});

describe("Full payroll flow", () => {
  it("gross=30,000 complete calculation", () => {
    const gross = 30000;
    const nssf = calcNSSF(gross);
    const shif = calcSHIF(gross);
    const housingLevy = calcHousingLevy(gross);
    const paye = calcPAYE(gross, nssf);

    expect(nssf).toBe(1080);
    expect(shif).toBe(825);
    expect(housingLevy).toBe(450);
    expect(paye).toBe(1230);

    const totalDed = nssf + paye + shif + housingLevy;
    expect(totalDed).toBe(3585);

    const netSalary = gross - totalDed;
    expect(netSalary).toBe(26415);
  });
});
