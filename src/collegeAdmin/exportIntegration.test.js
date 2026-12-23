import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("AMS Cross-Role Export Integration & Security Verification Suite", () => {
  const companyMgmtPath = path.join(__dirname, "CompanyManagement.jsx");
  const studentMgmtPath = path.join(__dirname, "StudentManagement.jsx");
  const assignedStudentsPath = path.join(__dirname, "..", "companyAdmin", "AssignedStudents.jsx");

  const companyMgmtCode = fs.readFileSync(companyMgmtPath, "utf8");
  const studentMgmtCode = fs.readFileSync(studentMgmtPath, "utf8");
  const assignedStudentsCode = fs.readFileSync(assignedStudentsPath, "utf8");

  describe("1. College Admin — Company Management Export", () => {
    it("imports exportTableToCsv and filename helpers from exportUtils", () => {
      assert.ok(
        companyMgmtCode.includes("import { exportTableToCsv, formatDateForFilename } from \"../utils/exportUtils\""),
        "CompanyManagement must import export utilities"
      );
    });

    it("renders an accessible 'Export CSV' button in the management header", () => {
      assert.ok(
        companyMgmtCode.includes("Export CSV"),
        "Must render an 'Export CSV' button"
      );
      assert.ok(
        companyMgmtCode.includes("onClick={handleExportCompanies}"),
        "Export button must trigger handleExportCompanies"
      );
    });

    it("maps all required business fields into export columns", () => {
      const requiredColumns = [
        "Company Name",
        "Company Code",
        "Username",
        "Contact Person",
        "Contact Email",
        "Contact Number",
        "Location",
        "Check-in Time",
        "Working Days",
        "Weekly Off Days",
        "Full Address",
        "Status",
        "Intern Count",
      ];
      for (const col of requiredColumns) {
        assert.ok(
          companyMgmtCode.includes(`label: "${col}"`),
          `Company export must include column '${col}'`
        );
      }
    });

    it("respects active search filter when exporting", () => {
      assert.ok(
        companyMgmtCode.includes("const targetList = filtered.length > 0 ? filtered : companies;"),
        "Company export must prioritize filtered dataset"
      );
    });

    it("uses standardized filename convention AMS_Companies_YYYY-MM-DD.csv", () => {
      assert.ok(
        companyMgmtCode.includes("AMS_Companies_${formatDateForFilename()}.csv"),
        "Filename must follow standard pattern"
      );
    });
  });

  describe("2. College Admin — Student Management Export", () => {
    it("imports exportTableToCsv and filename helpers from exportUtils", () => {
      assert.ok(
        studentMgmtCode.includes("import { exportTableToCsv, formatDateForFilename, sanitizeFilenamePart } from \"../utils/exportUtils\""),
        "StudentManagement must import export utilities"
      );
    });

    it("renders 'Export CSV' button in the filter & search bar", () => {
      assert.ok(
        studentMgmtCode.includes("Export CSV"),
        "Must render an 'Export CSV' button"
      );
      assert.ok(
        studentMgmtCode.includes("onClick={handleExportStudents}"),
        "Export button must trigger handleExportStudents"
      );
    });

    it("includes loading state indicator during export generation", () => {
      assert.ok(
        studentMgmtCode.includes("isExporting ? \"Exporting...\" : \"Export CSV\""),
        "Button must show 'Exporting...' during export"
      );
      assert.ok(
        studentMgmtCode.includes("disabled={isExporting || totalElements === 0}"),
        "Button must disable while exporting or when list is empty"
      );
    });

    it("exports unpaginated or full multi-page dataset matching active search and status filter", () => {
      assert.ok(
        studentMgmtCode.includes("ADMIN_ENDPOINTS.STUDENTS_LIST(effectiveCompanyId)"),
        "Must fetch full roster for effective company"
      );
      assert.ok(
        studentMgmtCode.includes("queryParams.append(\"status\", statusFilter)"),
        "Must pass active status filter to export request"
      );
      assert.ok(
        studentMgmtCode.includes("queryParams.append(\"search\", search.trim())"),
        "Must pass active search filter to export request"
      );
    });

    it("maps all student identification and academic fields without sensitive secrets", () => {
      const studentCols = [
        "Student Name",
        "Username",
        "Enrollment Number",
        "Course",
        "Gender",
        "Email",
        "Mobile Number",
        "Assigned Company",
        "Status",
        "Biometric Status",
        "Internship Start Date",
        "Internship End Date",
        "Registration Date",
      ];
      for (const col of studentCols) {
        assert.ok(
          studentMgmtCode.includes(`label: "${col}"`),
          `Student export must include column '${col}'`
        );
      }

      // Security check: must not map password or token
      assert.ok(!studentMgmtCode.includes('label: "Password"'));
      assert.ok(!studentMgmtCode.includes('label: "Temporary Password"'));
      assert.ok(!studentMgmtCode.includes('label: "Biometric Vector"'));
    });
  });

  describe("3. Company Admin — Assigned Students Export", () => {
    it("imports exportTableToCsv and filename helpers from exportUtils", () => {
      assert.ok(
        assignedStudentsCode.includes("import { exportTableToCsv, formatDateForFilename, sanitizeFilenamePart } from \"../utils/exportUtils\""),
        "AssignedStudents must import export utilities"
      );
    });

    it("renders 'Export CSV' button in the assigned student filter bar", () => {
      assert.ok(
        assignedStudentsCode.includes("Export CSV"),
        "Must render an 'Export CSV' button"
      );
      assert.ok(
        assignedStudentsCode.includes("onClick={handleExportStudents}"),
        "Export button must trigger handleExportStudents"
      );
    });

    it("strictly scopes export to the authenticated company's assigned students", () => {
      assert.ok(
        assignedStudentsCode.includes("companyName = \"Organization\""),
        "Must accept companyName prop"
      );
      assert.ok(
        assignedStudentsCode.includes("exportTableToCsv({ filename, columns, data: filtered })"),
        "Must export only students filtered within this company scope"
      );
    });

    it("includes student columns and excludes sensitive credentials", () => {
      const assignedCols = [
        "Student Name",
        "Username",
        "Enrollment #",
        "Course",
        "Internship Period",
        "Biometric Status",
        "Status",
      ];
      for (const col of assignedCols) {
        assert.ok(
          assignedStudentsCode.includes(`label: "${col}"`),
          `Assigned students export must include column '${col}'`
        );
      }
      assert.ok(!assignedStudentsCode.includes('label: "Password"'));
      assert.ok(!assignedStudentsCode.includes('label: "Auth Token"'));
    });
  });
});
