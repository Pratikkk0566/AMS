import { useState, useEffect, useCallback } from "react";
import { clearSession, getSessionItem } from "../common/session";
import apiHeaders from "../common/apiHeader";
import { COMPANY_ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import CompanySidebar from "./CompanySidebar";
import CompanyOverview from "./CompanyOverview";
import CompanyProfile from "./CompanyProfile";
import AssignedStudents from "./AssignedStudents";
import CompanyAttendance from "./CompanyAttendance";

function getTodayString() {
  const d = new Date();
  return d.toISOString().split("T")[0];
}

export default function CompanyAdminDashboard() {
  const [activeTab, setActiveTab] = useState("dashboard");

  // Company Profile state
  const [company, setCompany] = useState(null);
  const [companyLoading, setCompanyLoading] = useState(true);
  const [companyError, setCompanyError] = useState(null);

  // Assigned Students state
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState(null);

  // Attendance state
  const [selectedDate, setSelectedDate] = useState(() => getTodayString());
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceLoading, setAttendanceLoading] = useState(true);
  const [attendanceError, setAttendanceError] = useState(null);

  // Retrieve companyId from authenticated session
  const companyId = getSessionItem("CompanyId");
  const storedCompanyName = getSessionItem("CompanyName");
  const adminName = getSessionItem("FullName") || getSessionItem("UserName") || "Company Administrator";

  // 1. Fetch Company Profile
  const fetchCompanyProfile = useCallback(async () => {
    if (!companyId) {
      setCompanyError("No company association found in session.");
      setCompanyLoading(false);
      return;
    }
    setCompanyLoading(true);
    setCompanyError(null);
    try {
      const res = await fetch(COMPANY_ADMIN_ENDPOINTS.PROFILE(companyId), {
        headers: apiHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        window.location.replace("/login");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setCompany(json.data);
      } else {
        setCompanyError(json.message || "Failed to load company details.");
      }
    } catch {
      setCompanyError("Cannot connect to server. Please try again.");
    } finally {
      setCompanyLoading(false);
    }
  }, [companyId]);

  // 2. Fetch Assigned Students
  const fetchAssignedStudents = useCallback(async () => {
    if (!companyId) {
      setStudentsError("No company association found in session.");
      setStudentsLoading(false);
      return;
    }
    setStudentsLoading(true);
    setStudentsError(null);
    try {
      const res = await fetch(COMPANY_ADMIN_ENDPOINTS.STUDENTS_LIST(companyId), {
        headers: apiHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        window.location.replace("/login");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && Array.isArray(json.data)) {
        setStudents(json.data);
      } else {
        setStudentsError(json.message || "Failed to load assigned students.");
      }
    } catch {
      setStudentsError("Cannot connect to server. Please try again.");
    } finally {
      setStudentsLoading(false);
    }
  }, [companyId]);

  // 3. Fetch Attendance for Selected Date
  const fetchAttendance = useCallback(async (dateToFetch) => {
    if (!companyId) {
      setAttendanceError("No company association found in session.");
      setAttendanceLoading(false);
      return;
    }
    setAttendanceLoading(true);
    setAttendanceError(null);
    try {
      const res = await fetch(COMPANY_ADMIN_ENDPOINTS.ATTENDANCE(companyId, dateToFetch), {
        headers: apiHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        window.location.replace("/login");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && Array.isArray(json.data)) {
        setAttendanceRecords(json.data);
      } else {
        setAttendanceError(json.message || "Failed to load attendance records.");
      }
    } catch {
      setAttendanceError("Cannot connect to server. Please try again.");
    } finally {
      setAttendanceLoading(false);
    }
  }, [companyId]);

  // Initial data loading
  useEffect(() => {
    fetchCompanyProfile();
    fetchAssignedStudents();
    fetchAttendance(selectedDate);
  }, [fetchCompanyProfile, fetchAssignedStudents, fetchAttendance, selectedDate]);

  const handleDateChange = (newDate) => {
    setSelectedDate(newDate);
  };

  const handleLogout = () => {
    clearSession();
    window.location.replace("/login");
  };

  const renderActiveTab = () => {
    if (activeTab === "dashboard") {
      return (
        <CompanyOverview
          company={company}
          students={students}
          attendance={attendanceRecords}
          onNavigate={(tab) => setActiveTab(tab)}
        />
      );
    }
    if (activeTab === "profile") {
      return (
        <CompanyProfile
          company={company}
          loading={companyLoading}
          error={companyError}
          onRetry={fetchCompanyProfile}
        />
      );
    }
    if (activeTab === "students") {
      return (
        <AssignedStudents
          students={students}
          loading={studentsLoading}
          error={studentsError}
          onRetry={fetchAssignedStudents}
          companyName={displayName}
        />
      );
    }
    if (activeTab === "attendance") {
      return (
        <CompanyAttendance
          records={attendanceRecords}
          selectedDate={selectedDate}
          onDateChange={handleDateChange}
          loading={attendanceLoading}
          error={attendanceError}
          onRetry={() => fetchAttendance(selectedDate)}
        />
      );
    }
    return null;
  };

  const displayName = company?.companyName || storedCompanyName || "Assigned Organization";

  return (
    <div className="flex min-h-screen bg-slate-50">
      <CompanySidebar active={activeTab} onSelect={setActiveTab} onLogout={handleLogout} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-8 py-4 backdrop-blur">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Company Administration Portal</p>
            <p className="text-sm font-semibold text-slate-900">{displayName}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-500">{adminName}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 space-y-6 px-8 py-8">{renderActiveTab()}</main>
      </div>
    </div>
  );
}
