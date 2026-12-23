import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("AMS — Attendance CSV Export & Combined Dashboard Verification Suite", () => {
  const attendancePath = path.join(__dirname, "AttendanceMonitoring.jsx");
  const companyAttendancePath = path.join(__dirname, "..", "companyAdmin", "CompanyAttendance.jsx");
  const navPath = path.join(__dirname, "navigation.js");
  const collegeDashPath = path.join(__dirname, "CollegeAdminDashboard.jsx");
  const combinedDashPath = path.join(__dirname, "CombinedDashboard.jsx");
  const apiEndpointsPath = path.join(__dirname, "..", "common", "apiEndpoints.js");

  const attendanceCode = fs.readFileSync(attendancePath, "utf8");
  const companyAttendanceCode = fs.readFileSync(companyAttendancePath, "utf8");
  const navCode = fs.readFileSync(navPath, "utf8");
  const collegeDashCode = fs.readFileSync(collegeDashPath, "utf8");
  const combinedDashCode = fs.readFileSync(combinedDashPath, "utf8");
  const apiEndpointsCode = fs.readFileSync(apiEndpointsPath, "utf8");

  describe("1. Attendance Dashboard Excel-Compatible CSV Export", () => {
    it("wires exportTableToCsv in College Admin AttendanceMonitoring.jsx", () => {
      assert.ok(attendanceCode.includes("import { exportTableToCsv, formatDateForFilename, sanitizeFilenamePart } from \"../utils/exportUtils\""));
      assert.ok(attendanceCode.includes("onClick={handleExportAttendance}"));
      assert.ok(attendanceCode.includes("Export CSV"));
      assert.ok(attendanceCode.includes("AMS_Attendance_"));
    });

    it("wires exportTableToCsv in Company Admin CompanyAttendance.jsx", () => {
      assert.ok(companyAttendanceCode.includes("import { exportTableToCsv, formatDateForFilename } from \"../utils/exportUtils\""));
      assert.ok(companyAttendanceCode.includes("onClick={handleExportAttendance}"));
      assert.ok(companyAttendanceCode.includes("Export CSV"));
    });
  });

  describe("2. Combined Dashboard Sidebar Ordering & Endpoint Routing", () => {
    it("places Combined Dashboard immediately below Attendance in navigation.js", () => {
      const attIndex = navCode.indexOf('"attendance"');
      const combinedIndex = navCode.indexOf('"combined-dashboard"');
      const recordsIndex = navCode.indexOf('"records"');
      assert.ok(attIndex !== -1, "Attendance nav item must exist");
      assert.ok(combinedIndex > attIndex, "Combined Dashboard must appear below Attendance");
      assert.ok(recordsIndex > combinedIndex, "Combined Dashboard must sit before Records");
      assert.ok(navCode.includes('"Combined Dashboard"'));
    });

    it("defines COMBINED_ATTENDANCE endpoint in apiEndpoints.js", () => {
      assert.ok(apiEndpointsCode.includes("COMBINED_ATTENDANCE:"));
      assert.ok(apiEndpointsCode.includes("companies/attendance/combined"));
    });

    it("renders CombinedDashboard inside CollegeAdminDashboard.jsx", () => {
      assert.ok(collegeDashCode.includes('active === "combined-dashboard"'));
      assert.ok(collegeDashCode.includes("<CombinedDashboard"));
    });
  });

  describe("3. Combined Dashboard Columns, Charts & Accessibility", () => {
    it("includes all requested columns in Company Summary table", () => {
      const requiredHeaders = [
        "Company Name",
        "Total Students",
        "Present Today",
        "Awaiting Check-Out",
        "Absent Today",
        "Attendance Rate",
        "Monthly Average",
      ];
      for (const h of requiredHeaders) {
        assert.ok(combinedDashCode.includes(h), `CombinedDashboard must include column '${h}'`);
      }
    });

    it("provides interactive charts (Distribution, Comparison Bars, 7-Day Trend) and CSV export", () => {
      assert.ok(combinedDashCode.includes("Company Distribution"));
      assert.ok(combinedDashCode.includes("Comparison Bars"));
      assert.ok(combinedDashCode.includes("7-Day Trend"));
      assert.ok(combinedDashCode.includes("handleExportCombinedCsv"));
      assert.ok(combinedDashCode.includes('aria-sort={'));
    });
  });
});
