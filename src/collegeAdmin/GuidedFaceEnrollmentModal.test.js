import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const modalSource = fs.readFileSync(path.join(here, "GuidedFaceEnrollmentModal.jsx"), "utf8");
const endpointSource = fs.readFileSync(path.join(here, "../common/apiEndpoints.js"), "utf8");
const studentManagementSource = fs.readFileSync(path.join(here, "StudentManagement.jsx"), "utf8");

describe("AMS burst biometric enrollment frontend", () => {
  it("captures a 20-frame burst rather than requiring five directional poses", () => {
    assert.match(modalSource, /const FRAME_COUNT = 20/);
    assert.match(modalSource, /for \(let index = 0; index < FRAME_COUNT; index \+= 1\)/);
    assert.match(modalSource, /FRAME_INTERVAL_MS/);
    assert.doesNotMatch(modalSource, /ENROLLMENT_POSES/);
    assert.doesNotMatch(modalSource, /STUDENT_VALIDATE_POSE/);
  });

  it("sends repeated multipart image fields with the exact backend field name", () => {
    assert.match(modalSource, /formData\.append\("images", blob/);
    assert.match(modalSource, /removeJsonContentType\(apiHeaders\(\)\)/);
    assert.match(modalSource, /body: formData/);
    assert.match(modalSource, /method: isUpdate \? "PUT" : "POST"/);
  });

  it("uses the backend enrollment and replacement routes", () => {
    assert.match(endpointSource, /STUDENT_ENROLL_FACE_SESSION/);
    assert.match(endpointSource, /STUDENT_UPDATE_BIOMETRIC/);
    assert.match(endpointSource, /students\/\$\{studentId\}\/biometric/);
    assert.match(modalSource, /ADMIN_ENDPOINTS\.STUDENT_UPDATE_BIOMETRIC/);
    assert.match(modalSource, /ADMIN_ENDPOINTS\.STUDENT_ENROLL_FACE_SESSION/);
  });

  it("offers an update action for students who already have active biometrics", () => {
    assert.match(studentManagementSource, /Update biometric/);
    assert.match(studentManagementSource, /forceReenroll=\{Boolean\(enrollingStudent\?\.forceReenroll\)\}/);
    assert.match(modalSource, /isUpdate \? "PUT" : "POST"/);
  });

  it("removes the JSON content type so the browser can add the multipart boundary", () => {
    assert.match(modalSource, /key\.toLowerCase\(\) !== "content-type"/);
    assert.doesNotMatch(modalSource, /headers\s*:\s*\{[^}]*Content-Type\s*:\s*["']multipart\/form-data/i);
  });
});
