import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("AMS — College Admin Edit Company Functionality Verification Suite (Phase 4)", () => {
  const companyMgmtPath = path.join(__dirname, "CompanyManagement.jsx");
  const dashboardPath = path.join(__dirname, "CollegeAdminDashboard.jsx");
  const apiEndpointsPath = path.join(__dirname, "..", "common", "apiEndpoints.js");

  const companyMgmtCode = fs.readFileSync(companyMgmtPath, "utf8");
  const dashboardCode = fs.readFileSync(dashboardPath, "utf8");
  const apiEndpointsCode = fs.readFileSync(apiEndpointsPath, "utf8");

  describe("1. Architecture & Endpoint Binding", () => {
    it("defines COMPANIES_UPDATE endpoint taking companyId and mapping to /companies/{id}", () => {
      assert.ok(
        apiEndpointsCode.includes("COMPANIES_UPDATE: (companyId) => generateApiUrl(erpHost, `companies/${companyId}`)"),
        "apiEndpoints.js must define COMPANIES_UPDATE mapping to companies/{companyId}"
      );
    });

    it("wires onCompanyUpdated handler from CollegeAdminDashboard to CompanyManagement", () => {
      assert.ok(
        dashboardCode.includes("const updateCompany = (updated) =>"),
        "CollegeAdminDashboard must define updateCompany function"
      );
      assert.ok(
        dashboardCode.includes("onCompanyUpdated={updateCompany}"),
        "CollegeAdminDashboard must pass onCompanyUpdated prop to CompanyManagement"
      );
    });

    it("implements updateCompany API function with PUT method and authorized headers", () => {
      assert.ok(
        companyMgmtCode.includes("async function updateCompany(companyId, payload)"),
        "CompanyManagement must implement updateCompany async function"
      );
      assert.ok(
        companyMgmtCode.includes("method: \"PUT\""),
        "updateCompany must execute HTTP PUT request"
      );
    });
  });

  describe("2. Table Actions & Edit Mode Modal Trigger", () => {
    it("renders Actions column in the Companies directory table", () => {
      assert.ok(
        companyMgmtCode.includes("<th className=\"py-3 pr-4 font-semibold text-right\">Actions</th>"),
        "Table header must include Actions column"
      );
    });

    it("renders an accessible Edit button for each company row calling openEditModal", () => {
      assert.ok(
        companyMgmtCode.includes("onClick={() => openEditModal(c)}"),
        "Each company row must contain Edit button invoking openEditModal(c)"
      );
      assert.ok(
        companyMgmtCode.includes("<span>Edit</span>"),
        "Edit button must display visible 'Edit' text"
      );
    });

    it("populates all supported editable fields in openEditModal", () => {
      assert.ok(
        companyMgmtCode.includes("const openEditModal = (c) =>"),
        "Must declare openEditModal handler"
      );
      assert.ok(
        companyMgmtCode.includes("setEditingCompany(c)"),
        "Must store current company object in editingCompany state"
      );
      assert.ok(
        companyMgmtCode.includes("companyName: c.name || c.companyName || \"\""),
        "Must populate companyName from row"
      );
      assert.ok(
        companyMgmtCode.includes("contactEmail: c.contactEmail || \"\""),
        "Must populate contactEmail from row"
      );
      assert.ok(
        companyMgmtCode.includes("latitude: c.latitude != null ? String(c.latitude) : \"\""),
        "Must populate latitude from row"
      );
      assert.ok(
        companyMgmtCode.includes("longitude: c.longitude != null ? String(c.longitude) : \"\""),
        "Must populate longitude from row"
      );
    });
  });

  describe("3. Security & Business Rules: Credentials and Immutable Fields", () => {
    it("omits username and password fields in Edit mode", () => {
      assert.ok(
        companyMgmtCode.includes("{!editingCompany && ("),
        "Username and password inputs must only render when NOT in edit mode"
      );
    });

    it("disables company code input as immutable in Edit mode", () => {
      assert.ok(
        companyMgmtCode.includes("disabled={Boolean(editingCompany)}"),
        "Company code input must be disabled in Edit mode"
      );
      assert.ok(
        companyMgmtCode.includes("Company code {editingCompany ? \"(Immutable)\" : \"*\"}"),
        "Company code label must indicate immutability in Edit mode"
      );
    });

    it("relaxes username, password, and code requirements during edit validation", () => {
      const validateStartIndex = companyMgmtCode.indexOf("const validate = () => {");
      const validateEndIndex = companyMgmtCode.indexOf("return null;", validateStartIndex);
      const validateBody = companyMgmtCode.slice(validateStartIndex, validateEndIndex);

      assert.ok(
        validateBody.includes("if (!editingCompany) {"),
        "validate() must check if (!editingCompany) before requiring code, username, or password"
      );
    });
  });

  describe("4. Dynamic Form Presentation & Submission Differentiation", () => {
    it("distinguishes Add Company and Edit Company modal titles and descriptions", () => {
      assert.ok(
        companyMgmtCode.includes("{editingCompany ? \"Edit company\" : \"Add company\"}"),
        "Modal title must dynamically show 'Edit company' or 'Add company'"
      );
    });

    it("dynamically changes primary button label to 'Update company' or 'Save company'", () => {
      assert.ok(
        companyMgmtCode.includes("\"Update company\"") && companyMgmtCode.includes("\"Save company\""),
        "Primary action button must toggle between 'Update company' and 'Save company'"
      );
      assert.ok(
        companyMgmtCode.includes("\"Updating...\"") && companyMgmtCode.includes("\"Saving...\""),
        "Submitting state must toggle between 'Updating...' and 'Saving...'"
      );
    });

    it("invokes updateCompany in handleSubmit when editingCompany is active and notifies onCompanyUpdated", () => {
      assert.ok(
        companyMgmtCode.includes("const updatedData = await updateCompany(editingCompany.id, updatePayload)"),
        "Must invoke updateCompany with company ID and payload"
      );
      assert.ok(
        companyMgmtCode.includes("onCompanyUpdated(resolved)"),
        "Must invoke onCompanyUpdated callback with merged resolved data"
      );
    });
  });

  describe("5. Preservation of Add Company, Coordinate Picker & Non-Regression", () => {
    it("preserves openModal functionality for Add mode", () => {
      assert.ok(
        companyMgmtCode.includes("setEditingCompany(null)"),
        "openModal must reset editingCompany to null"
      );
      assert.ok(
        companyMgmtCode.includes("setForm(EMPTY_FORM)"),
        "openModal must reset form to empty values"
      );
    });

    it("preserves FindCoordinatesModal binding and coordinate selection handler", () => {
      assert.ok(
        companyMgmtCode.includes("<FindCoordinatesModal"),
        "Must render FindCoordinatesModal component"
      );
      assert.ok(
        companyMgmtCode.includes("isOpen={isMapOpen}"),
        "Must bind isOpen to isMapOpen state"
      );
      assert.ok(
        companyMgmtCode.includes("onSelectCoordinates={handleCoordinatesSelected}"),
        "Must wire coordinate selection handler"
      );
    });
  });
});
