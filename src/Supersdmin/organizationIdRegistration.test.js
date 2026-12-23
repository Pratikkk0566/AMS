import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("./superAdminEndpoints.jsx", import.meta.url), "utf8");
const endpoints = readFileSync(new URL("../common/apiEndpoints.js", import.meta.url), "utf8");

test("Super Admin organization form requires a manually entered tenant ID", () => {
  assert.match(dashboard, /Organization User ID \(Tenant ID\)/);
  assert.match(dashboard, /ORGANIZATION_ID_RE\s*=\s*\/\^\[a-z\]\[a-z0-9_\]\{2,39\}\$\//);
  assert.match(dashboard, /onBlur=\{checkOrganizationIdAvailability\}/);
});

test("organization creation sends the manual ID in the registration payload", () => {
  assert.match(dashboard, /organizationId:\s*form\.organizationId\.trim\(\)\.toLowerCase\(\)/);
});

test("Super Admin form checks organization ID availability through the backend", () => {
  assert.match(endpoints, /CHECK_ORGANIZATION_ID:\s*\(organizationId\).*platform\/org\/availability/);
  assert.match(dashboard, /json\.data\?\.available/);
});


test("Super Admin can choose an Admin User ID that becomes the authenticated userid", () => {
  assert.match(dashboard, /Admin User ID \(Login ID\)/);
  assert.match(dashboard, /adminUsername:\s*form\.adminUsername\.trim\(\)/);
  assert.match(dashboard, /onBlur=\{checkAdminUserIdAvailability\}/);
  assert.match(dashboard, /userid header/);
});

test("Admin User ID availability is checked by the backend", () => {
  assert.match(endpoints, /CHECK_ADMIN_USER_ID:\s*\(adminUserId\).*admin-userid-availability/);
  assert.match(dashboard, /SUPER_ADMIN_ENDPOINTS\.CHECK_ADMIN_USER_ID\(adminUserId\)/);
});
