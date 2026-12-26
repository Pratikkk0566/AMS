import { erpHost, generateApiUrl } from "./apiHost.js";

export const AUTH_ENDPOINTS = {
  LOGIN: generateApiUrl(erpHost, "auth/login"),
  CHANGE_PASSWORD: generateApiUrl(erpHost, "auth/change-password"),
};

export const SUPER_ADMIN_ENDPOINTS = {
  LIST_ORGANIZATIONS: generateApiUrl(erpHost, "platform/org/list"),
  REGISTER_ORGANIZATION: generateApiUrl(erpHost, "platform/org/register"),
  CHECK_ORGANIZATION_ID: (organizationId) => generateApiUrl(erpHost, `platform/org/availability/${encodeURIComponent(organizationId)}`),
  CHECK_ADMIN_USER_ID: (adminUserId) => generateApiUrl(erpHost, `platform/org/admin-userid-availability/${encodeURIComponent(adminUserId)}`),
  UPDATE_ORGANIZATION_STATUS: (collegeId) => generateApiUrl(erpHost, `platform/org/${encodeURIComponent(collegeId)}/status`),
  DELETE_ORGANIZATION: (collegeId) => generateApiUrl(erpHost, `platform/org/${encodeURIComponent(collegeId)}`),
};

export const ADMIN_ENDPOINTS = {
  COMPANIES_LIST: generateApiUrl(erpHost, "companies/list"),
  COMPANIES_ADD: generateApiUrl(erpHost, "companies/add"),
  COMPANIES_UPDATE: (companyId) => generateApiUrl(erpHost, `companies/${companyId}`),
  COMPANIES_SUSPEND: (companyId) => generateApiUrl(erpHost, `organization/companies/${companyId}/suspend`),
  COMPANIES_REACTIVATE: (companyId) => generateApiUrl(erpHost, `organization/companies/${companyId}/reactivate`),
  COMPANIES_DELETE: (companyId) => generateApiUrl(erpHost, `organization/companies/${companyId}`),
  LIST_ORGANIZATIONS: generateApiUrl(erpHost, "companies/add"),
  
  // Organization-level student management
  ORG_STUDENTS_LIST: generateApiUrl(erpHost, "organization/students"),
  ORG_STUDENT_SWITCH_COMPANY: (studentId) => generateApiUrl(erpHost, `organization/students/${studentId}/company`),
  ORG_STUDENT_ATTENDANCE_HISTORY: (studentId) => generateApiUrl(erpHost, `organization/students/${studentId}/attendance/history`),
  ORG_ATTENDANCE_HISTORY: generateApiUrl(erpHost, "organization/attendance/history"),
  
  // Company-level student management (existing)
  STUDENTS_LIST: (companyId) => generateApiUrl(erpHost, `companies/${companyId}/students/list`),
  STUDENT_CREATE: (companyId) => generateApiUrl(erpHost, `companies/${companyId}/students`),
  STUDENT_UPDATE: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}`),
  STUDENT_STATUS: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/status`),
  STUDENT_ARCHIVE: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/archive`),
  STUDENT_RESTORE: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/restore`),
  STUDENT_REISSUE_CREDENTIALS: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/reissue-credentials`),
  STUDENT_RECONCILE: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/reconcile`),
  STUDENT_ENROLL_FACE: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/enroll-face`),
  STUDENT_ENROLL_FACE_SESSION: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/enroll-face-session`),
  STUDENT_UPDATE_BIOMETRIC: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/biometric`),
  STUDENT_VALIDATE_POSE: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/validate-pose`),
  STUDENT_FACE_STATUS: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/face-status`),
  COMPANY_ATTENDANCE: (companyId, date) => generateApiUrl(erpHost, date ? `companies/${companyId}/attendance?date=${date}` : `companies/${companyId}/attendance`),
  COMBINED_ATTENDANCE: (date, period) => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (period) params.set("period", period);
    const qs = params.toString();
    return generateApiUrl(erpHost, qs ? `companies/attendance/combined?${qs}` : "companies/attendance/combined");
  },
  COMPANY_ATTENDANCE_CHECKIN: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/attendance/checkin`),
  COMPANY_ATTENDANCE_CHECKOUT: (companyId, studentId) => generateApiUrl(erpHost, `companies/${companyId}/students/${studentId}/attendance/checkout`),
};

export const ATTENDANCE_ENDPOINTS = {
  TODAY: generateApiUrl(erpHost, "student/attendance/today"),
  CHECKIN: generateApiUrl(erpHost, "student/attendance/checkin"),
  CHECKOUT: generateApiUrl(erpHost, "student/attendance/checkout"),
  CHECKIN_FACE: generateApiUrl(erpHost, "student/attendance/checkin-face"),
  CHECKOUT_FACE: generateApiUrl(erpHost, "student/attendance/checkout-face"),
  ENROLL_FACE: generateApiUrl(erpHost, "student/attendance/enroll-face"),
  BIOMETRIC_STATUS: generateApiUrl(erpHost, "student/attendance/biometric-status"),
  HISTORY: generateApiUrl(erpHost, "student/attendance/history"),
};

export const COMPANY_ADMIN_ENDPOINTS = {
  PROFILE: (companyId) => generateApiUrl(erpHost, `companies/${companyId}`),
  STUDENTS_LIST: (companyId, search) =>
    generateApiUrl(erpHost, search ? `companies/${companyId}/students/list?search=${encodeURIComponent(search)}` : `companies/${companyId}/students/list`),
  ATTENDANCE: (companyId, date) =>
    generateApiUrl(erpHost, date ? `companies/${companyId}/attendance?date=${date}` : `companies/${companyId}/attendance`),
};
