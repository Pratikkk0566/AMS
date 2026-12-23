# AMS Burst Biometric Frontend Changes

## Included behavior
- Student biometric enrollment captures 20 JPEG frames over a short burst from the webcam.
- The frontend submits repeated multipart fields named `images`, matching the backend burst contract (8-20 image files).
- The JSON `Content-Type` header is removed for this request so the browser adds the multipart boundary. Authorization and tenant headers are retained.
- Existing enrolled students now have an `Update biometric` action. It uses `PUT /erp/companies/{companyId}/students/{studentId}/biometric`.
- First-time enrollment uses `POST /erp/companies/{companyId}/students/{studentId}/enroll-face-session`.
- The capture UI shows frame progress, surfaces backend validation errors, and stops the camera when done or closed.

## Install and run on Windows
1. Extract this ZIP.
2. Open a terminal in the folder containing `package.json`.
3. Run `npm install` (the ZIP intentionally does not include `node_modules`).
4. Configure the backend URL in `.env.local` if required. Copy `.env.example` as a starting point.
5. Start the frontend with `npm run dev`.

## Backend contract required
The backend must contain the burst enrollment patch that accepts 8-20 repeated multipart image parts under the exact field name `images` on the two endpoints above. The update endpoint must support `PUT` and force replacement.

## Verification
- All 155 existing frontend tests passed in the available Node test run.
- The changed modal and endpoint files passed ESLint.
- Vite production build could not be verified in this Linux packaging environment because the uploaded `node_modules` contained Windows-only Rolldown native bindings. Install dependencies on the Windows development machine before running `npm run build`.

## Limitations
The frontend captures the burst; the backend does the face-count validation and near-duplicate filtering. This is not liveness or anti-spoofing detection. The student must remain the only face in the camera view and move their head gently during capture so the backend can find at least 8 distinct usable frames.
