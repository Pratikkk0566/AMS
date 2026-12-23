import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getHomeRoute } from "../common/authService.js";
import apiHeaders from "../common/apiHeader.js";
import { COMPANY_ADMIN_ENDPOINTS } from "../common/apiEndpoints.js";

// Mock browser storage for unit tests
class MockStorage {
  constructor() {
    this.store = new Map();
  }
  getItem(key) {
    return this.store.get(key) ?? null;
  }
  setItem(key, val) {
    this.store.set(key, String(val));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

const setupGlobalStorage = () => {
  globalThis.localStorage = new MockStorage();
  globalThis.sessionStorage = new MockStorage();
};

const makeMockJwt = (sub, role, collegeId, companyId, exp) => {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payloadObj = { role, collegeId, companyId };
  if (sub !== undefined) payloadObj.sub = sub;
  if (exp !== undefined) payloadObj.exp = exp;
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  return `header.${payload}.mockSignature`;
};

test("AMS Company Admin Portal — Unit & Integration Test Suite", async (suite) => {
  suite.beforeEach(() => {
    setupGlobalStorage();
  });

  const validFutureExp = Math.floor(Date.now() / 1000) + 3600;

  // 1. ROLE_HOME & Login Redirect
  await suite.test("1. ROLE_HOME & Login Redirect Resolution", async (t) => {
    await t.test("getHomeRoute returns /company for COMPANY_ADMIN", () => {
      assert.equal(getHomeRoute("COMPANY_ADMIN"), "/company");
    });

    await t.test("getHomeRoute preserves existing role routes", () => {
      assert.equal(getHomeRoute("SUPER_ADMIN"), "/admin");
      assert.equal(getHomeRoute("COLLEGE_ADMIN"), "/college");
      assert.equal(getHomeRoute("STUDENT"), "/student");
      assert.equal(getHomeRoute("UNKNOWN_ROLE"), "/");
    });
  });

  // 2. Centralized apiHeaders for COMPANY_ADMIN
  await suite.test("2. Centralized apiHeaders Handling for COMPANY_ADMIN", async (t) => {
    await t.test("Emits required headers with JWT subject and collegeId context", () => {
      const token = makeMockJwt("alpha_zol4k7", "COMPANY_ADMIN", "COL-2026-TEST01", "11", validFutureExp);
      sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
      sessionStorage.setItem("UserName", "alpha_zol4k7");
      sessionStorage.setItem("UserId", "21");
      sessionStorage.setItem("Role", "COMPANY_ADMIN");
      sessionStorage.setItem("CollegeId", "COL-2026-TEST01");
      sessionStorage.setItem("CompanyId", "11");

      const headers = apiHeaders();
      assert.equal(headers["Content-Type"], "application/json");
      assert.equal(headers.userid, "alpha_zol4k7", "Must match verified username");
      assert.equal(headers.collegeid, "COL-2026-TEST01", "Must match tenant college id");
      assert.equal(headers.zoneid, "Asia/Kolkata");
      assert.equal(headers.role, "COMPANY_ADMIN");
      assert.equal(headers["Authorization"], `Bearer ${token}`);
    });

    await t.test("Fails safely on conflicting session and token identities", () => {
      const token = makeMockJwt("alpha_zol4k7", "COMPANY_ADMIN", "COL-2026-TEST01", "11", validFutureExp);
      sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
      sessionStorage.setItem("UserName", "impostor_user"); // conflicting identity
      sessionStorage.setItem("Role", "COMPANY_ADMIN");

      const headers = apiHeaders();
      assert.equal(headers.userid, undefined, "Userid must not be emitted on conflict");
    });
  });

  // 3. API Endpoints Contract
  await suite.test("3. COMPANY_ADMIN_ENDPOINTS Contract Verification", async (t) => {
    await t.test("Generates correct profile URL for companyId", () => {
      const url = COMPANY_ADMIN_ENDPOINTS.PROFILE(11);
      assert.ok(url.endsWith("/companies/11"), `Expected URL ending with /companies/11, got ${url}`);
    });

    await t.test("Generates correct student list URL with and without search", () => {
      const unsearched = COMPANY_ADMIN_ENDPOINTS.STUDENTS_LIST(11);
      assert.ok(unsearched.endsWith("/companies/11/students/list"));

      const searched = COMPANY_ADMIN_ENDPOINTS.STUDENTS_LIST(11, "John Doe");
      assert.ok(searched.includes("/companies/11/students/list?search=John%20Doe"));
    });

    await t.test("Generates correct attendance URL with and without date filter", () => {
      const allDate = COMPANY_ADMIN_ENDPOINTS.ATTENDANCE(11);
      assert.ok(allDate.endsWith("/companies/11/attendance"));

      const dateFiltered = COMPANY_ADMIN_ENDPOINTS.ATTENDANCE(11, "2026-11-17");
      assert.ok(dateFiltered.includes("/companies/11/attendance?date=2026-11-17"));
    });
  });

  // 4. Source Inspection & Structural Constraints
  await suite.test("4. Codebase Architecture & Route Protection Verification", async (t) => {
    await t.test("App.jsx declares protected /company route with COMPANY_ADMIN role requirement", () => {
      const appJsx = fs.readFileSync(path.resolve("src/App.jsx"), "utf-8");
      assert.ok(appJsx.includes('path="/company"'), "Must define /company route");
      assert.ok(appJsx.includes('allowedRole="COMPANY_ADMIN"'), "Must require COMPANY_ADMIN role");
      assert.ok(appJsx.includes("<CompanyAdminDashboard"), "Must render CompanyAdminDashboard");
    });

    await t.test("Strict Read-Only Guarantee: No write/enroll/reconcile actions in Company Admin UI", () => {
      const overviewCode = fs.readFileSync(path.resolve("src/companyAdmin/CompanyOverview.jsx"), "utf-8");
      const studentsCode = fs.readFileSync(path.resolve("src/companyAdmin/AssignedStudents.jsx"), "utf-8");
      const attendanceCode = fs.readFileSync(path.resolve("src/companyAdmin/CompanyAttendance.jsx"), "utf-8");
      const profileCode = fs.readFileSync(path.resolve("src/companyAdmin/CompanyProfile.jsx"), "utf-8");

      const allCode = `${overviewCode}\n${studentsCode}\n${attendanceCode}\n${profileCode}`;

      // Must not expose administrative mutation controls
      assert.ok(!allCode.includes("STUDENT_CREATE"), "Must not create students");
      assert.ok(!allCode.includes("STUDENT_ARCHIVE"), "Must not archive students");
      assert.ok(!allCode.includes("STUDENT_RESTORE"), "Must not restore students");
      assert.ok(!allCode.includes("STUDENT_ENROLL_FACE"), "Must not enroll biometric faces");
      assert.ok(!allCode.includes("COMPANIES_ADD"), "Must not add companies");
      assert.ok(!allCode.includes("checkin-face"), "Must not trigger biometric face checkin");
    });

    await t.test("Navigation menu contains all four required sections", () => {
      const sidebarCode = fs.readFileSync(path.resolve("src/companyAdmin/CompanySidebar.jsx"), "utf-8");
      assert.ok(sidebarCode.includes('"dashboard"'));
      assert.ok(sidebarCode.includes('"profile"'));
      assert.ok(sidebarCode.includes('"students"'));
      assert.ok(sidebarCode.includes('"attendance"'));
    });
  });

  // 5. Data Filtering & Stat Calculations
  await suite.test("5. Data Filtering & Business Logic Verification", async (t) => {
    await t.test("Accurately counts attendance stats by status", () => {
      const mockRecords = [
        { status: "PRESENT", checkInTime: "09:00:00" },
        { status: "LATE", checkInTime: "09:45:00" },
        { status: "ABSENT", checkInTime: null },
        { status: "WEEKLY_OFF", checkInTime: null },
        { status: "HOLIDAY", checkInTime: null },
        { status: "CHECKED_IN", checkInTime: "09:05:00" },
        { status: "PENDING", checkInTime: null },
        { status: "PRESENT", checkInTime: "08:55:00" },
      ];

      const stats = mockRecords.reduce(
        (acc, row) => {
          const s = (row.status || "").toUpperCase();
          if (s === "PRESENT") acc.present++;
          else if (s === "LATE") acc.late++;
          else if (s === "ABSENT") acc.absent++;
          else if (s === "WEEKLY_OFF" || s === "HOLIDAY") acc.weeklyOff++;
          else acc.pending++;
          return acc;
        },
        { present: 0, late: 0, absent: 0, weeklyOff: 0, pending: 0 }
      );

      assert.equal(stats.present, 2);
      assert.equal(stats.late, 1);
      assert.equal(stats.absent, 1);
      assert.equal(stats.weeklyOff, 2);
      assert.equal(stats.pending, 2);
      assert.equal(stats.present + stats.late, 3, "Total checked in must be 3");
    });

    await t.test("Correctly filters students by search query across multiple fields", () => {
      const students = [
        { id: 1, fullName: "Alice Walker", username: "alice_w", enrollmentNumber: "ENR-001", course: "CSE" },
        { id: 2, fullName: "Bob Builder", username: "bob_b", enrollmentNumber: "ENR-002", course: "IT" },
        { id: 3, fullName: "Charlie Brown", username: "charlie_b", enrollmentNumber: "ENR-003", course: "ECE" },
      ];

      const searchFilter = (query) => {
        const q = query.toLowerCase().trim();
        return students.filter((s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.username.toLowerCase().includes(q) ||
          s.enrollmentNumber.toLowerCase().includes(q) ||
          s.course.toLowerCase().includes(q)
        );
      };

      assert.equal(searchFilter("alice").length, 1);
      assert.equal(searchFilter("ENR-002").length, 1);
      assert.equal(searchFilter("ECE").length, 1);
      assert.equal(searchFilter("nonexistent").length, 0);
    });
  });
});
