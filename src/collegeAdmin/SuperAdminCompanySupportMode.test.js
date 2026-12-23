import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (relativePath) => fs.readFileSync(path.resolve(here, relativePath), "utf8");

const app = read("../App.jsx");
const dashboard = read("CollegeAdminDashboard.jsx");
const companies = read("CompanyManagement.jsx");

test("Super Admin organization route enables company-management support mode", () => {
  assert.match(app, /<CollegeAdminDashboard[\s\S]*?readOnly[\s\S]*?allowCompanyManagement/);
  assert.match(dashboard, /allowCompanyManagement=\{allowCompanyManagement\}/);
});

test("Company Management shows create and edit controls in support mode", () => {
  assert.match(companies, /const canManageCompanies = !readOnly \|\| allowCompanyManagement/);
  assert.match(companies, /\{canManageCompanies && \(/);
  assert.match(companies, /onClick=\{\(\) => openEditModal\(c\)\}/);
});

test("Company status is persisted through the status endpoint", () => {
  assert.match(companies, /method: "PATCH"/);
  assert.match(companies, /\$\{baseUrl\}\/status/);
  assert.match(companies, /updateCompanyStatus\(editingCompany\.id, nextStatus\)/);
});

test("Student and attendance mutation controls remain read-only in Super Admin support mode", () => {
  assert.match(dashboard, /StudentManagement companies=\{companies\} readOnly=\{readOnly\}/);
  assert.match(dashboard, /AttendanceMonitoring companies=\{companies\}[\s\S]*?readOnly=\{readOnly\}/);
  assert.match(dashboard, /Student, biometric and attendance write actions remain restricted/);
});
