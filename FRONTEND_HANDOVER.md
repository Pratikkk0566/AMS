# AMS Frontend — Developer Handover Guide

## 1. Overview & Tech Stack
- **Framework:** React `19`, Vite `8`, Tailwind CSS `4`
- **Routing:** `react-router-dom` (`v7`) with role-based route guards (`RequireAuth` in `src/App.jsx`)
- **Maps & Biometrics:** Leaflet + Google Maps coordinate picker (`FindCoordinatesModal.jsx`), camera burst capture (20 frames) for biometric enrollment and MediaPipe Tasks Vision for face verification
- **Default Dev Server:** `http://localhost:5173`

---

## 2. Quick Start

### Prerequisites
- Node.js 18+ / npm
- Backend running on `http://localhost:8099/erp`

### Run Development Server
From `D:\AMS\AMS`:
```powershell
npm install
npm run dev
```

### Build & Test
```powershell
npm run test
npm run build
```

---

## 3. Environment Configuration
- `.env` / `.env.local`: `VITE_ERP_HOST=localhost:8099` (configured in `src/common/apiHost.js`).
- Optional Google Maps Picker key: `VITE_GOOGLE_MAPS_API_KEY` in `.env.local` (falls back cleanly if unset).
- In production builds (`vite build`), `src/common/apiHost.js` defaults to relative `/erp/` when no host env override is provided.

---

## 4. Role Portals & Structure (`src/`)

| Directory / File | Purpose |
| :--- | :--- |
| `App.jsx` | Route definitions (`/login`, `/admin`, `/college`, `/company`, `/student`, `/change-password`) and `RequireAuth` |
| `Login/` | Sign-in (`login.jsx`), forced first-login password rotation (`ChangePassword.jsx`), background (`AuthBackground.jsx`) |
| `Supersdmin/` | Super Admin portal (`superAdminEndpoints.jsx`) — platform college onboarding & status control |
| `collegeAdmin/` | College Admin portal (`CollegeAdminDashboard.jsx`, `CompanyManagement.jsx`, `StudentManagement.jsx`, `AttendanceMonitoring.jsx`, `CombinedDashboard.jsx`, `GuidedFaceEnrollmentModal.jsx` — one-click 20-frame burst enrollment) |
| `companyAdmin/` | Read-only Company Admin portal (`CompanyAdminDashboard.jsx`, `CompanyOverview.jsx`, `CompanyProfile.jsx`, `AssignedStudents.jsx`, `CompanyAttendance.jsx`) |
| `student/` | Student self-service portal (`StudentDashboard.jsx`, `FaceVerificationModal.jsx`) |
| `common/` | API URLs (`apiEndpoints.js`), host & context headers (`apiHost.js`, `apiHeader.js`), auth & storage (`authService.js`, `session.js`) |
| `utils/` | CSV export with formula-injection sanitization (`exportUtils.js`), face geometry & head-pose helpers (`faceGeometry.js`, `headPoseEstimator.js`) |

---

## 5. Key Notes for Maintenance
- **API Headers:** Protected requests use `apiHeaders()` (`Authorization`, `userid`, `collegeid`, `zoneid`).
- **CSV Exports:** All table exports route through `exportTableToCsv()` in `src/utils/exportUtils.js` (UTF-8 BOM, RFC 4180 quoting, CWE-1236 formula-injection defense).
- **Combined Dashboard:** `CombinedDashboard.jsx` consumes `GET /erp/companies/attendance/combined` with `TODAY` / `WEEK` / `MONTH` period filters and interactive charts.

## 6. Burst Biometric Enrollment
- The College Admin student enrollment modal captures 20 JPEG frames from the webcam at short intervals. The student should keep one face visible and make small, slow head movements during capture.
- Initial enrollment sends repeated multipart file parts named `images` to `POST /erp/companies/{companyId}/students/{studentId}/enroll-face-session`.
- Re-enrollment sends the same repeated `images` fields to `PUT /erp/companies/{companyId}/students/{studentId}/biometric`.
- Do not manually set the multipart `Content-Type` header. `GuidedFaceEnrollmentModal.jsx` removes the default JSON content type so the browser creates the multipart boundary.
- The backend accepts 8–20 frames, performs face-count/image checks and near-duplicate filtering, and requires at least 8 usable distinct frames. Enrollment may need to be retried if too many captured frames are duplicates or invalid.
- This client-side burst flow does not provide liveness/anti-spoofing; do not treat it as production liveness detection.
