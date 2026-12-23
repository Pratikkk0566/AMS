import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeForFormulaInjection,
  formatCsvCell,
  buildCsvContent,
  formatDateForFilename,
  sanitizeFilenamePart,
  FORBIDDEN_EXPORT_KEYS,
} from "./exportUtils.js";

test("AMS Export Utilities — Formula Injection & CSV Sanitization Suite", async (t) => {
  await t.test("1. Formula Injection Protection (CWE-1236)", () => {
    // Normal values should pass through untouched
    assert.strictEqual(sanitizeForFormulaInjection("John Doe"), "John Doe");
    assert.strictEqual(sanitizeForFormulaInjection("CMP-2026-AUR001"), "CMP-2026-AUR001");
    assert.strictEqual(sanitizeForFormulaInjection(12345), "12345");
    assert.strictEqual(sanitizeForFormulaInjection(null), "");
    assert.strictEqual(sanitizeForFormulaInjection(undefined), "");
    assert.strictEqual(sanitizeForFormulaInjection(""), "");

    // Dangerous leading formula triggers MUST be prefixed with single quote
    assert.strictEqual(
      sanitizeForFormulaInjection("=cmd|' /C calc'!A0"),
      "'=cmd|' /C calc'!A0"
    );
    assert.strictEqual(
      sanitizeForFormulaInjection("=SUM(A1:A10)"),
      "'=SUM(A1:A10)"
    );
    assert.strictEqual(
      sanitizeForFormulaInjection("+1234567890"),
      "'+1234567890"
    );
    assert.strictEqual(
      sanitizeForFormulaInjection("-500"),
      "'-500"
    );
    assert.strictEqual(
      sanitizeForFormulaInjection("@SUM(B1:B5)"),
      "'@SUM(B1:B5)"
    );
    assert.strictEqual(
      sanitizeForFormulaInjection("\tMALICIOUS_TAB"),
      "'\tMALICIOUS_TAB"
    );
    assert.strictEqual(
      sanitizeForFormulaInjection("\rMALICIOUS_CR"),
      "'\rMALICIOUS_CR"
    );
  });

  await t.test("2. RFC 4180 Cell Formatting & Quotation", () => {
    // Simple text
    assert.strictEqual(formatCsvCell("Simple Text"), "Simple Text");

    // Text with commas
    assert.strictEqual(
      formatCsvCell("Building 4, Sector 5, Silicon Valley"),
      '"Building 4, Sector 5, Silicon Valley"'
    );

    // Text with double quotes
    assert.strictEqual(
      formatCsvCell('Acme "Super" Corp'),
      '"Acme ""Super"" Corp"'
    );

    // Text with newlines
    assert.strictEqual(
      formatCsvCell("Line 1\nLine 2"),
      '"Line 1\nLine 2"'
    );

    // Formula trigger combined with commas
    assert.strictEqual(
      formatCsvCell("=HYPERLINK(\"http://evil.com\", \"Click\")"),
      '"\'=HYPERLINK(""http://evil.com"", ""Click"")"'
    );
  });

  await t.test("3. Build CSV Content with UTF-8 BOM & Forbidden Keys Defense", () => {
    const columns = [
      { label: "Company Name", key: "companyName" },
      { label: "Code", key: "companyCode" },
      { label: "Status", key: "status" },
      // Attempt to export sensitive fields that MUST be omitted
      { label: "Password", key: "password" },
      { label: "Temporary Password", key: "temporaryPassword" },
      { label: "Biometric Template", key: "biometricTemplate" },
      { label: "Auth Token", key: "authToken" },
      {
        label: "Formatted Time",
        key: "checkInTime",
        format: (val) => val ? `${val} AM` : "—",
      },
    ];

    const rows = [
      {
        companyName: "Alpha Tech, Inc.",
        companyCode: "CMP-001",
        status: "ACTIVE",
        password: "SuperSecretPassword123!",
        temporaryPassword: "TempPass999!",
        biometricTemplate: "AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA=",
        authToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
        checkInTime: "09:30",
      },
      {
        companyName: "=SUM(1+1)",
        companyCode: "+919988776655",
        status: "INACTIVE",
        password: "AnotherPassword!",
        checkInTime: null,
      },
    ];

    const csv = buildCsvContent(columns, rows);

    // Check UTF-8 BOM
    assert.ok(csv.startsWith("\uFEFF"), "CSV must start with UTF-8 BOM");

    // Check headers - sensitive columns must NOT be present
    assert.ok(csv.includes("Company Name,Code,Status,Formatted Time"));
    assert.ok(!csv.includes("Password"));
    assert.ok(!csv.includes("Temporary Password"));
    assert.ok(!csv.includes("Biometric Template"));
    assert.ok(!csv.includes("Auth Token"));

    // Check row 1 data
    assert.ok(csv.includes('"Alpha Tech, Inc.",CMP-001,ACTIVE,09:30 AM'));
    assert.ok(!csv.includes("SuperSecretPassword123!"));
    assert.ok(!csv.includes("TempPass999!"));
    assert.ok(!csv.includes("AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA="));

    // Check row 2 formula injection sanitization
    assert.ok(csv.includes("''=SUM(1+1)'") || csv.includes("'=SUM(1+1)"));
    assert.ok(csv.includes("'+919988776655"));
  });

  await t.test("4. Filename Formatting & Sanitization", () => {
    const testDate = new Date(2026, 10, 22); // Month is 0-indexed: 10 = November
    const filenameDate = formatDateForFilename(testDate);
    assert.strictEqual(filenameDate, "2026-11-22");

    assert.strictEqual(sanitizeFilenamePart("Alpha Tech & Co."), "Alpha_Tech_Co_");
    assert.strictEqual(sanitizeFilenamePart("DEMO/COLLEGE*01"), "DEMO_COLLEGE_01");
    assert.strictEqual(sanitizeFilenamePart(""), "export");
  });

  await t.test("5. Comprehensive Forbidden Export Keys Set", () => {
    const mandatoryBlocked = [
      "password",
      "temporaryPassword",
      "passwordHash",
      "biometricTemplate",
      "biometrics",
      "token",
      "jwt",
    ];

    for (const key of mandatoryBlocked) {
      assert.ok(
        FORBIDDEN_EXPORT_KEYS.has(key),
        `FORBIDDEN_EXPORT_KEYS must include '${key}'`
      );
    }
  });
});
