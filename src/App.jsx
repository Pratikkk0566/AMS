import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams, useNavigate } from "react-router-dom";
import LoginPage from "./Login/login.jsx";
import ChangePassword from "./Login/ChangePassword.jsx";
import SuperAdminDashboard from "./Supersdmin/superAdminEndpoints.jsx";
import CollegeAdminDashboard from "./collegeAdmin/CollegeAdminDashboard.jsx";
import StudentDashboard from "./student/StudentDashboard.jsx";
import CompanyAdminDashboard from "./companyAdmin/CompanyAdminDashboard.jsx";
import { getSessionItem, clearSession } from "./common/session";
import { getHomeRoute } from "./common/authService";


// A persistent application-wide theme switch. The selected theme is shared by
// every route (Super Admin, College Admin, Company Admin, Student and Login).
function ThemeToggle() {
  const { pathname } = useLocation();
  const isAuthScreen = pathname === "/login" || pathname === "/change-password";
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem("ams-theme") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onExternalChange = (e) => {
      if (typeof e.detail?.isDark === "boolean") {
        setIsDark(e.detail.isDark);
      }
    };
    window.addEventListener("ams-theme-change", onExternalChange);
    return () => window.removeEventListener("ams-theme-change", onExternalChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", isDark);
    root.dataset.theme = isDark ? "dark" : "light";
    root.style.colorScheme = isDark ? "dark" : "light";
    try {
      localStorage.setItem("ams-theme", isDark ? "dark" : "light");
    } catch {
      // Theme still works for this session when storage is unavailable.
    }
  }, [isDark]);

  if (isAuthScreen) return null;

  return (
    <button
      type="button"
      className="ams-theme-toggle"
      onClick={() => setIsDark((current) => !current)}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.9 13.1A8.5 8.5 0 0 1 10.9 3.1 8.7 8.7 0 1 0 20.9 13.1Z" />
        </svg>
      )}
      <span>{isDark ? "Light mode" : "Night mode"}</span>
    </button>
  );
}

// Reads the saved session. Remember-me uses localStorage, otherwise sessionStorage.
const getAuth = () => ({
  token: getSessionItem("AUTHTOKEN"),
  role: getSessionItem("Role"),
  mustChangePassword: getSessionItem("MustChangePassword"),
});

// Blocks pages for signed-out users and for users with the wrong role.
function RequireAuth({ allowedRole, children }) {
  const { token, role, mustChangePassword } = getAuth();
  const location = useLocation();

  if (!token || !role) {
    return <Navigate to="/login" replace />;
  }

  // Force mandatory first-login password rotation
  if (mustChangePassword === "true" && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  if (allowedRole && role !== allowedRole) {
    const home = getHomeRoute(role);
    if (home === "/") {
      clearSession();
      return <Navigate to="/login" replace />;
    }
    return <Navigate to={home} replace />;
  }

  return children;
}


function SuperAdminOrganizationViewRoute() {
  const { collegeId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const exitView = () => navigate("/admin", { replace: true });

  return (
    <CollegeAdminDashboard
      readOnly
      allowCompanyManagement
      superAdminOrganizationId={collegeId}
      superAdminOrganizationName={location.state?.organizationName || collegeId}
      onExitSuperAdminView={exitView}
    />
  );
}

// Placeholder until the forgot-password endpoint is ready.
const handleForgotPassword = async (email) => {
  if (!email) throw new Error("Please enter your email.");
  await new Promise((resolve) => setTimeout(resolve, 500));
};

// Signed-in users who open /login go straight to their home page.
function LoginRoute() {
  const { token, role, mustChangePassword } = getAuth();
  if (token && role) {
    if (mustChangePassword === "true") {
      return <Navigate to="/change-password" replace />;
    }
    const home = getHomeRoute(role);
    if (home !== "/") return <Navigate to={home} replace />;
  }
  return <LoginPage onForgotPassword={handleForgotPassword} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeToggle />
      <Routes>
        <Route path="/login" element={<LoginRoute />} />

        <Route
          path="/admin/organizations/:collegeId/view"
          element={
            <RequireAuth allowedRole="SUPER_ADMIN">
              <SuperAdminOrganizationViewRoute />
            </RequireAuth>
          }
        />

        <Route
          path="/admin"
          element={
            <RequireAuth allowedRole="SUPER_ADMIN">
              <SuperAdminDashboard />
            </RequireAuth>
          }
        />

        <Route
          path="/college"
          element={
            <RequireAuth allowedRole="COLLEGE_ADMIN">
              <CollegeAdminDashboard />
            </RequireAuth>
          }
        />

        <Route
          path="/student"
          element={
            <RequireAuth allowedRole="STUDENT">
              <StudentDashboard />
            </RequireAuth>
          }
        />

        <Route
          path="/company"
          element={
            <RequireAuth allowedRole="COMPANY_ADMIN">
              <CompanyAdminDashboard />
            </RequireAuth>
          }
        />

        <Route
          path="/change-password"
          element={
            <RequireAuth>
              <ChangePassword />
            </RequireAuth>
          }
        />

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
