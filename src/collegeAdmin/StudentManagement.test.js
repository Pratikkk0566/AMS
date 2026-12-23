import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("AMS Student Management — Complete Phase 5 Functional & Security Suite", () => {
  const sourcePath = path.join(__dirname, "StudentManagement.jsx");
  const sourceCode = fs.readFileSync(sourcePath, "utf8");

  describe("1. Directory Listing, Search, Filter & Pagination", () => {
    it("fetches students with pagination and filtering parameters", () => {
      assert.ok(sourceCode.includes("ADMIN_ENDPOINTS.STUDENTS_LIST(companyId)"), "Must use STUDENTS_LIST endpoint");
      assert.ok(sourceCode.includes("queryParams.append(\"status\", status)"), "Must support status filter");
      assert.ok(sourceCode.includes("queryParams.append(\"search\", query.trim())"), "Must support search query");
    });

    it("renders table with Student, Enrollment, Contact, Course, Internship Period, Status, Biometrics, and Actions", () => {
      assert.ok(sourceCode.includes("<th className=\"py-3 pr-4 font-semibold\">Student</th>"), "Must render Student column");
      assert.ok(sourceCode.includes("Enrollment / Code"), "Must render Enrollment / Code column");
      assert.ok(sourceCode.includes("Contact"), "Must render Contact column");
      assert.ok(sourceCode.includes("Course & Gender"), "Must render Course & Gender column");
      assert.ok(sourceCode.includes("Internship Period"), "Must render Internship Period column");
      assert.ok(sourceCode.includes("<th className=\"py-3 pr-4 font-semibold\">Status</th>"), "Must render Status column");
      assert.ok(sourceCode.includes("<th className=\"py-3 pr-4 font-semibold\">Biometrics</th>"), "Must render Biometrics column");
      assert.ok(sourceCode.includes("<th className=\"py-3 text-right font-semibold\">Actions</th>"), "Must render Actions column");
    });

    it("supports dynamic rows per page and pagination navigation", () => {
      assert.ok(sourceCode.includes("Rows per page:"), "Must render rows per page selector");
      assert.ok(sourceCode.includes("setPage((p) => Math.max(0, p - 1))"), "Must support Previous page navigation");
      assert.ok(sourceCode.includes("setPage((p) => p + 1)"), "Must support Next page navigation");
    });
  });

  describe("2. Student Creation & Credential Security", () => {
    it("validates mandatory fields on student creation", () => {
      assert.ok(sourceCode.includes("validateStudentForm = (f, isEdit = false) =>"), "Must validate form fields");
      assert.ok(sourceCode.includes("Full name is required"), "Must enforce full name");
      assert.ok(sourceCode.includes("Enrollment number is required"), "Must enforce enrollment number on create");
      assert.ok(sourceCode.includes("Username must be at least 4 characters"), "Must enforce username length");
      assert.ok(sourceCode.includes("Enter a valid email address"), "Must validate email format");
      assert.ok(sourceCode.includes("Mobile number is required"), "Must enforce mobile number");
      assert.ok(sourceCode.includes("Course is required"), "Must enforce course");
      assert.ok(sourceCode.includes("End date must be after start date"), "Must validate date order");
    });

    it("displays temporary credentials in prominent notice banner upon creation", () => {
      assert.ok(sourceCode.includes("createdStudent?.temporaryPassword"), "Must detect temporary password from create response");
      assert.ok(sourceCode.includes("credentialNotice.temporaryPassword"), "Must display temporary password in credentialNotice");
    });
  });

  describe("3. Student Edit & Immutable Identifiers", () => {
    it("validates fields client-side on edit and prevents invalid submissions", () => {
      assert.ok(sourceCode.includes("const valErr = validateStudentForm(form, true);"), "Must run validation in edit mode");
      assert.ok(sourceCode.includes("if (valErr)"), "Must check valErr");
      assert.ok(sourceCode.includes("setError(valErr);"), "Must set error on validation failure");
    });

    it("treats username and enrollmentNumber as immutable (omitted from edit form inputs)", () => {
      assert.ok(sourceCode.includes("Edit Student Profile"), "Must have Edit Student Profile modal");
      assert.ok(sourceCode.includes("Updating profile for {activeStudent.fullName} ({activeStudent.studentCode})"), "Must show studentCode in header");
      // Form fields inside edit modal do NOT contain input for username or enrollmentNumber
      const editModalSection = sourceCode.slice(sourceCode.indexOf("Edit Student Modal"), sourceCode.indexOf("Change Status Modal"));
      assert.ok(!editModalSection.includes("onChange={setFormField(\"username\")}"));
      assert.ok(!editModalSection.includes("onChange={setFormField(\"enrollmentNumber\")}"));
    });

    it("dispatches PUT request to STUDENT_UPDATE endpoint with sanitized payload", () => {
      assert.ok(sourceCode.includes("ADMIN_ENDPOINTS.STUDENT_UPDATE(effectiveCompanyId, activeStudent.id)"), "Must use STUDENT_UPDATE endpoint");
      assert.ok(sourceCode.includes("method: \"PUT\""), "Must use HTTP PUT for updates");
    });
  });

  describe("4. Student Archival & Soft Deletion", () => {
    it("renders Archive Student confirmation modal with session revocation warning", () => {
      assert.ok(sourceCode.includes("Archive Student Intern"), "Must have archive confirmation dialog");
      assert.ok(sourceCode.includes("The student's portal account will be deactivated and active sessions revoked"), "Must display revocation warning");
      assert.ok(sourceCode.includes("All past attendance records and audit history are permanently preserved"), "Must reassure historical preservation");
    });

    it("dispatches PATCH request to STUDENT_ARCHIVE endpoint", () => {
      assert.ok(sourceCode.includes("ADMIN_ENDPOINTS.STUDENT_ARCHIVE(effectiveCompanyId, activeStudent.id)"), "Must use STUDENT_ARCHIVE endpoint");
    });
  });

  describe("5. Student Restoration & Mandatory Audit Reason", () => {
    it("enforces mandatory institutional justification reason on restore", () => {
      assert.ok(sourceCode.includes("A non-blank institutional justification reason is mandatory for student restoration"), "Must enforce non-blank reason");
      assert.ok(sourceCode.includes("body: JSON.stringify({ reason: auditReason.trim() })"), "Must transmit reason payload");
    });

    it("displays fresh temporary credentials upon restoration", () => {
      assert.ok(sourceCode.includes("resData.data?.temporaryPassword"), "Must check for restored temporary password");
      assert.ok(sourceCode.includes("temporaryPassword: resData.data.temporaryPassword"), "Must display restored temporary password");
    });
  });

  describe("6. Detail Modal & Reissue Credentials", () => {
    it("renders student details without exposing sensitive hashes or keys", () => {
      const detailSection = sourceCode.slice(sourceCode.indexOf("View Detail Modal"), sourceCode.indexOf("Guided Five-Pose Biometric Face Enrollment Modal"));
      assert.ok(!detailSection.includes("passwordHash"), "Never expose passwordHash");
      assert.ok(!detailSection.includes("biometricTemplate"), "Never expose biometricTemplate");
      assert.ok(!detailSection.includes("jwt"), "Never expose jwt");
    });

    it("provides Reissue Credentials action for active students in Detail Modal", () => {
      assert.ok(sourceCode.includes("handleReissueCredentials"), "Must define handleReissueCredentials");
      assert.ok(sourceCode.includes("ADMIN_ENDPOINTS.STUDENT_REISSUE_CREDENTIALS"), "Must call STUDENT_REISSUE_CREDENTIALS");
      assert.ok(sourceCode.includes("Reissue Credentials"), "Must render Reissue Credentials button");
    });
  });
});

