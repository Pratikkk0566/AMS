import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("AMS — Add Company Modal Validation & UX Fix Verification (UI-DEF-01)", () => {
  const companyMgmtPath = path.join(__dirname, "CompanyManagement.jsx");
  const code = fs.readFileSync(companyMgmtPath, "utf8");

  describe("1. Defect UI-DEF-01 Root Cause Resolution & Modal Preservation", () => {
    it("safeguards backdrop click to prevent accidental modal dismissal", () => {
      assert.ok(
        code.includes("if (e.target === e.currentTarget) closeModal();"),
        "Backdrop click handler must strictly verify e.target === e.currentTarget"
      );
      assert.ok(
        code.includes("e.stopPropagation()"),
        "Dialog container must stop event propagation to prevent bubbling to backdrop"
      );
    });

    it("binds modalContentRef to scrollable dialog container and auto-scrolls to top on error", () => {
      assert.ok(
        code.includes("const modalContentRef = useRef(null)"),
        "Must declare modalContentRef"
      );
      assert.ok(
        code.includes("ref={modalContentRef}"),
        "Must attach modalContentRef to the scrollable modal container"
      );
      assert.ok(
        code.includes("modalContentRef.current.scrollTo({ top: 0, behavior: \"smooth\" })"),
        "Must smoothly auto-scroll modal to top when validation fails"
      );
    });

    it("focuses the first invalid input element on validation failure", () => {
      assert.ok(
        code.includes("validation.ref && validation.ref.current"),
        "Must verify presence of invalid field reference"
      );
      assert.ok(
        code.includes("validation.ref.current.focus()"),
        "Must call focus() on the first invalid field"
      );
    });

    it("renders dual error alerts (top summary and bottom inline alert above submit)", () => {
      assert.ok(
        code.includes("id=\"add-company-error\""),
        "Must render top error summary with id 'add-company-error'"
      );
      assert.ok(
        code.includes("id=\"add-company-bottom-error\""),
        "Must render bottom inline error alert with id 'add-company-bottom-error'"
      );
      assert.ok(
        code.includes("role=\"alert\""),
        "Error elements must have accessible role='alert'"
      );
    });
  });

  describe("2. Client-Side Field Validation Rules & Reference Binding", () => {
    it("wires input refs to all required fields for automated focus", () => {
      assert.ok(code.includes("ref={companyNameRef}"), "Company name must have ref");
      assert.ok(code.includes("ref={companyCodeRef}"), "Company code must have ref");
      assert.ok(code.includes("ref={usernameRef}"), "Username must have ref");
      assert.ok(code.includes("ref={passwordRef}"), "Password must have ref");
      assert.ok(code.includes("ref={contactEmailRef}"), "Contact email must have ref");
      assert.ok(code.includes("ref={latitudeRef}"), "Latitude must have ref");
      assert.ok(code.includes("ref={longitudeRef}"), "Longitude must have ref");
    });

    it("enforces mandatory company fields with specific error messages", () => {
      assert.ok(
        code.includes("Company name is required."),
        "Must require company name"
      );
      assert.ok(
        code.includes("Company code is required."),
        "Must require company code"
      );
      assert.ok(
        code.includes("Username is required."),
        "Must require username"
      );
      assert.ok(
        code.includes("Password is required."),
        "Must require password"
      );
      assert.ok(
        code.includes("Contact email is required."),
        "Must require contact email"
      );
      assert.ok(
        code.includes("Select at least one working day."),
        "Must require at least one working day"
      );
    });

    it("preserves strict coordinate pair and numerical boundary validations", () => {
      assert.ok(
        code.includes("Both latitude and longitude must be provided together."),
        "Must validate coordinate pairing"
      );
      assert.ok(
        code.includes("lat < -90 || lat > 90"),
        "Must validate latitude range [-90, 90]"
      );
      assert.ok(
        code.includes("Latitude must be between -90 and 90 degrees."),
        "Must give clear latitude bounds error message"
      );
      assert.ok(
        code.includes("lon < -180 || lon > 180"),
        "Must validate longitude range [-180, 180]"
      );
      assert.ok(
        code.includes("Longitude must be between -180 and 180 degrees."),
        "Must give clear longitude bounds error message"
      );
    });
  });

  describe("3. API Request Guard & Form State Preservation", () => {
    it("aborts submission before dispatching createCompany if validation fails", () => {
      assert.ok(
        code.includes("const validation = validate()"),
        "Must evaluate validate() on submission"
      );
      assert.ok(
        code.includes("if (validation) {"),
        "Must guard execution if validation returns an error object"
      );
      const submitStartIndex = code.indexOf("const handleSubmit = async");
      const submitEndIndex = code.indexOf("const handleExportCompanies =");
      const submitFunctionBody = code.slice(submitStartIndex, submitEndIndex);

      const valIndex = submitFunctionBody.indexOf("if (validation) {");
      const createIndex = submitFunctionBody.indexOf("await createCompany(payload)");
      assert.ok(
        valIndex !== -1 && createIndex !== -1 && valIndex < createIndex,
        "Validation check and return must precede createCompany API call in handleSubmit"
      );
    });

    it("preserves form values across validation attempts without calling EMPTY_FORM", () => {
      const submitStartIndex = code.indexOf("const handleSubmit = async");
      const submitEndIndex = code.indexOf("const handleExportCompanies =");
      const submitFunctionBody = code.slice(submitStartIndex, submitEndIndex);

      // Verify that setForm(EMPTY_FORM) is only invoked after createCompany succeeds
      const emptyFormIndex = submitFunctionBody.indexOf("setForm(EMPTY_FORM)");
      const successIndex = submitFunctionBody.indexOf("const data = await createCompany(payload)");
      assert.ok(
        emptyFormIndex > successIndex,
        "setForm(EMPTY_FORM) must only occur after successful company creation"
      );
    });
  });

  describe("4. Google Maps Coordinate Picker Integration Preservation", () => {
    it("preserves FindCoordinatesModal binding and coordinate application handler", () => {
      assert.ok(
        code.includes("<FindCoordinatesModal"),
        "Must render FindCoordinatesModal component"
      );
      assert.ok(
        code.includes("isOpen={isMapOpen}"),
        "Must bind isOpen to isMapOpen state"
      );
      assert.ok(
        code.includes("onSelectCoordinates={handleCoordinatesSelected}"),
        "Must wire coordinate selection handler"
      );
    });
  });
});
