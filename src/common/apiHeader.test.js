import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import apiHeaders from "./apiHeader.js";

// Mock minimal browser storage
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
  globalThis.window = { location: { pathname: "/admin" } };
};

const makeMockJwt = (sub, role, collegeId, exp) => {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payloadObj = { role, collegeId };
  if (sub !== undefined) {
    payloadObj.sub = sub;
  }
  if (exp !== undefined) {
    payloadObj.exp = exp;
  }
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  return `header.${payload}.mockSignature`;
};

test("AMS API Header — Hardened Authentication Identity Suite", async (t) => {
  t.beforeEach(() => {
    setupGlobalStorage();
  });

  const validFutureExp = Math.floor(Date.now() / 1000) + 3600; // 1 hour in the future

  await t.test("1. Valid Super Admin JWT and matching session username", () => {
    const token = makeMockJwt("admin123", "SUPER_ADMIN", null, validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "admin123");
    sessionStorage.setItem("UserId", "1");
    sessionStorage.setItem("Role", "SUPER_ADMIN");

    const headers = apiHeaders();
    assert.equal(headers["Content-Type"], "application/json");
    assert.equal(headers.userid, "admin123", "Super Admin userid must equal verified username");
    assert.equal(headers.collegeid, "amsadmin_db", "Super Admin collegeid must equal amsadmin_db");
    assert.equal(headers.zoneid, "Asia/Kolkata");
    assert.equal(headers.Authorization, `Bearer ${token}`);
    assert.equal(headers.role, "SUPER_ADMIN");
  });

  await t.test("2. Super Admin with missing session username but valid JWT subject", () => {
    const token = makeMockJwt("admin123", "SUPER_ADMIN", null, validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    // Intentionally omit UserName
    sessionStorage.setItem("UserId", "1");
    sessionStorage.setItem("Role", "SUPER_ADMIN");

    const headers = apiHeaders();
    assert.equal(headers.userid, "admin123", "Authoritative fallback must be JWT sub");
    assert.equal(headers.collegeid, "amsadmin_db");
    assert.equal(headers.Authorization, `Bearer ${token}`);
    assert.notEqual(headers.userid, "1", "Must never use numeric UserId as username");
  });

  await t.test("3. Conflicting session username and JWT subject", () => {
    const token = makeMockJwt("admin123", "SUPER_ADMIN", null, validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "staleUser456"); // Conflict!
    sessionStorage.setItem("Role", "SUPER_ADMIN");

    const headers = apiHeaders();
    assert.equal(headers.userid, undefined, "Conflicting identity must fail safely and omit userid");
    assert.notEqual(headers.userid, "admin123");
    assert.notEqual(headers.userid, "staleUser456");
    assert.notEqual(headers.userid, "PCS01");
  });

  await t.test("4. College Admin identity", () => {
    const token = makeMockJwt("ADM-DANBWW3L", "COLLEGE_ADMIN", "COL-2026-5K2XTS", validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "ADM-DANBWW3L");
    sessionStorage.setItem("UserId", "25");
    sessionStorage.setItem("Role", "COLLEGE_ADMIN");
    sessionStorage.setItem("CollegeId", "COL-2026-5K2XTS");

    const headers = apiHeaders();
    assert.equal(headers.userid, "ADM-DANBWW3L", "College Admin userid must match verified identity");
    assert.equal(headers.collegeid, "COL-2026-5K2XTS", "College Admin collegeid must match session CollegeId");
    assert.equal(headers.role, "COLLEGE_ADMIN");
    assert.equal(headers.zoneid, "Asia/Kolkata");
    assert.equal(headers.Authorization, `Bearer ${token}`);
    assert.notEqual(headers.userid, "25");
  });

  await t.test("5. Student identity", () => {
    const token = makeMockJwt("stu_3321", "STUDENT", "COL-2026-6M5LLR", validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "stu_3321");
    sessionStorage.setItem("Role", "STUDENT");
    sessionStorage.setItem("CollegeId", "COL-2026-6M5LLR");

    const headers = apiHeaders();
    assert.equal(headers.userid, "stu_3321", "Student userid must match verified identity");
    assert.equal(headers.collegeid, "COL-2026-6M5LLR", "Student collegeid must match session CollegeId");
    assert.equal(headers.role, "STUDENT");
    assert.equal(headers.zoneid, "Asia/Kolkata");
  });

  await t.test("6. Missing JWT", () => {
    sessionStorage.setItem("UserName", "leftoverUser");
    sessionStorage.setItem("Role", "COLLEGE_ADMIN");

    const headers = apiHeaders();
    assert.equal(headers.userid, undefined, "Missing JWT must never invent a username");
    assert.equal(headers.Authorization, undefined);
    assert.notEqual(headers.userid, "leftoverUser");
    assert.notEqual(headers.userid, "PCS01");
  });

  await t.test("7. Malformed JWT", () => {
    sessionStorage.setItem("AUTHTOKEN", "Bearer malformed.token.value");
    sessionStorage.setItem("UserName", "someUser");

    const headers = apiHeaders();
    assert.equal(headers.userid, undefined, "Malformed JWT must fail safely without userid");
    assert.notEqual(headers.userid, "someUser");
    assert.notEqual(headers.userid, "PCS01");
  });

  await t.test("8. Missing JWT subject", () => {
    const token = makeMockJwt(undefined, "SUPER_ADMIN", null, validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "someUser");

    const headers = apiHeaders();
    assert.equal(headers.userid, undefined, "Missing JWT subject must fail safely and omit userid");
    assert.notEqual(headers.userid, "someUser");
    assert.notEqual(headers.userid, "PCS01");
  });

  await t.test("9. Expired JWT", () => {
    const expiredExp = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
    const token = makeMockJwt("admin123", "SUPER_ADMIN", null, expiredExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "admin123");

    const headers = apiHeaders();
    assert.equal(headers.userid, undefined, "Expired JWT must not produce a valid or dummy userid");
    assert.notEqual(headers.userid, "admin123");
    assert.notEqual(headers.userid, "PCS01");
  });

  await t.test("10. Confirmation that PCS01 is never emitted as an authentication fallback", () => {
    // A. Empty storage
    let headers = apiHeaders();
    assert.notEqual(headers.userid, "PCS01");
    assert.equal(headers.userid, undefined);

    // B. Storage with leftover guest or user fields
    sessionStorage.setItem("UserName", "PCS01");
    headers = apiHeaders();
    assert.notEqual(headers.userid, "PCS01", "Without valid JWT, PCS01 in session must not be emitted");
    assert.equal(headers.userid, undefined);

    // C. Expired token with PCS01
    const expiredExp = Math.floor(Date.now() / 1000) - 100;
    const expToken = makeMockJwt("PCS01", "SUPER_ADMIN", null, expiredExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${expToken}`);
    headers = apiHeaders();
    assert.notEqual(headers.userid, "PCS01");
    assert.equal(headers.userid, undefined);
  });

  await t.test("11. Confirmation that a numeric database UserId is not incorrectly sent as the username", () => {
    // A. Valid JWT with username 'realUser', session has UserId '42'
    const token = makeMockJwt("realUser", "COLLEGE_ADMIN", "COL-01", validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "realUser");
    sessionStorage.setItem("UserId", "42");
    sessionStorage.setItem("CollegeId", "COL-01");

    let headers = apiHeaders();
    assert.equal(headers.userid, "realUser");
    assert.notEqual(headers.userid, "42");
    assert.notEqual(headers.userid, 42);

    // B. Session only has numeric UserId '42' and NO JWT
    sessionStorage.clear();
    sessionStorage.setItem("UserId", "42");
    headers = apiHeaders();
    assert.equal(headers.userid, undefined);
    assert.notEqual(headers.userid, "42");
  });

  await t.test("12. Super Admin read-only organization view adds only the view-scope header", () => {
    const token = makeMockJwt("admin123", "SUPER_ADMIN", null, validFutureExp);
    sessionStorage.setItem("AUTHTOKEN", `Bearer ${token}`);
    sessionStorage.setItem("UserName", "admin123");
    sessionStorage.setItem("Role", "SUPER_ADMIN");

    window.location.pathname = "/admin/organizations/COL-2026-ABC123/view";
    const viewHeaders = apiHeaders();
    assert.equal(viewHeaders.collegeid, "amsadmin_db", "Super Admin must remain on the central identity scope");
    assert.equal(viewHeaders["X-AMS-View-Organization"], "COL-2026-ABC123");

    window.location.pathname = "/admin";
    const centralHeaders = apiHeaders();
    assert.equal(centralHeaders.collegeid, "amsadmin_db");
    assert.equal(centralHeaders["X-AMS-View-Organization"], undefined);
  });

  await t.test("13. Super Admin Component Architecture Inspection", () => {
    const filePath = path.resolve("src/Supersdmin/superAdminEndpoints.jsx");
    const content = fs.readFileSync(filePath, "utf-8");

    assert.ok(
      !content.includes("ERP_CONTEXT_HEADERS"),
      "superAdminEndpoints.jsx must not reference static ERP_CONTEXT_HEADERS"
    );
    assert.ok(
      !content.includes("authHeaders()"),
      "superAdminEndpoints.jsx must not use local authHeaders"
    );
    assert.ok(
      content.includes("apiHeaders()"),
      "superAdminEndpoints.jsx must invoke centralized apiHeaders()"
    );
  });
});
