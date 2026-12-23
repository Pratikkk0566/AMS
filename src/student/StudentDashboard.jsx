import { useEffect, useState, useCallback } from "react";
import { clearSession, getSessionItem } from "../common/session";
import { ATTENDANCE_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
import FaceVerificationModal from "./FaceVerificationModal";

const ALL_PAGE_SIZE = 0;

const STATUS_BADGES = {
  PRESENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
  LATE: "bg-amber-50 text-amber-700 border-amber-200",
  CHECKED_IN: "bg-indigo-50 text-indigo-700 border-indigo-200",
  WEEKLY_OFF: "bg-blue-50 text-blue-700 border-blue-200",
  HOLIDAY: "bg-purple-50 text-purple-700 border-purple-200",
  NOT_MARKED: "bg-slate-100 text-slate-600 border-slate-200",
  ABSENT: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function StudentDashboard() {
  // Student Identity from Session
  const studentName = getSessionItem("FullName") || getSessionItem("UserName") || "Student";
  const username = getSessionItem("UserName") || "";
  const collegeName = getSessionItem("CollegeName") || getSessionItem("CollegeId") || "College";

  // State
  const [todayData, setTodayData] = useState(null);
  const [historyData, setHistoryData] = useState(null);

  const companyName = todayData?.companyName || getSessionItem("CompanyName") || "Assigned Company";
  const [loadingToday, setLoadingToday] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Biometrics State
  const [biometricStatus, setBiometricStatus] = useState({
    enrolled: true,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAction, setModalAction] = useState("checkin"); // "checkin" | "checkout" | "enroll"

  // Live Timer for 6-hour countdown
  const [currentTime, setCurrentTime] = useState(new Date());

  const currentYearMonth = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentYearMonth);

  // Pagination State for Monthly Attendance Log
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [toast, setToast] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 6000);
  };

  const handleLogout = useCallback(() => {
    clearSession();
    window.location.replace("/login");
  }, []);

  // Update live clock every 5 seconds for smooth countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Check Biometrics Status (Enrollment)
  const checkBiometricStatus = useCallback(async () => {
    if (!ATTENDANCE_ENDPOINTS.BIOMETRIC_STATUS) return;
    try {
      const res = await fetch(ATTENDANCE_ENDPOINTS.BIOMETRIC_STATUS, {
        headers: apiHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setBiometricStatus({
          enrolled: Boolean(data.enrolled),
        });
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  // Synchronize Attendance Data
  const reloadData = useCallback(async () => {
    try {
      const [todayRes, histRes] = await Promise.all([
        fetch(ATTENDANCE_ENDPOINTS.TODAY, { method: "GET", headers: apiHeaders() }),
        fetch(`${ATTENDANCE_ENDPOINTS.HISTORY}?month=${selectedMonth}`, { method: "GET", headers: apiHeaders() }),
      ]);

      if (todayRes.status === 401 || histRes.status === 401) {
        handleLogout();
        return;
      }

      if (todayRes.ok) {
        const tData = await todayRes.json();
        setTodayData(tData);
      }
      if (histRes.ok) {
        const hData = await histRes.json();
        setHistoryData(hData);
      }
      await checkBiometricStatus();
    } catch {
      setErrorMsg("Failed to load attendance data.");
    } finally {
      setLoadingToday(false);
      setLoadingHistory(false);
    }
  }, [selectedMonth, handleLogout, checkBiometricStatus]);

  // Load today's attendance and the selected month's history.
  // The request runs asynchronously; state updates happen after the network response.
  useEffect(() => {
    void reloadData();
  }, [reloadData]);

  // Open Verification Modal
  const openVerificationModal = useCallback((action) => {
    setErrorMsg("");
    setModalAction(action);
    setModalOpen(true);
  }, []);

  useEffect(() => {
    window.__openAttendanceModal = openVerificationModal;
    return () => {
      delete window.__openAttendanceModal;
    };
  }, [openVerificationModal]);

  const handleModalSuccess = (result) => {
    showToast(result.message || "Verification successful!", "success");
    void reloadData();
  };

  const status = todayData?.status || "NOT_MARKED";
  const hasCheckedIn = Boolean(todayData?.checkInTime);
  const hasCheckedOut = Boolean(todayData?.checkOutTime);
  const isWeekendOrHoliday = todayData?.isHoliday || todayData?.isWeeklyOff;

  // Development-only repeat check-in access for one dedicated test student.
  // This username MUST match app.testing.unlimited-checkin-user in application-dev.properties.
  const TEST_CHECKIN_USERNAME = "ams.test.student.20261212";
  const isUnlimitedTestStudent =
      import.meta.env.DEV &&
      username.trim().toLowerCase() === TEST_CHECKIN_USERNAME.toLowerCase();
  const canCheckInAgain = !hasCheckedIn || isUnlimitedTestStudent;

  // 6-Hour Calculation Logic with timezone-safe IST parsing
  const sixHourMetrics = (() => {
    if (!todayData?.checkInTime) {
      return { elapsedMinutes: 0, remainingMinutes: 360, isEligible: false, progressPct: 0 };
    }

    try {
      const [h, m, s] = todayData.checkInTime.split(":").map(Number);

      // Get current time in Asia/Kolkata timezone
      const kolkataParts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
        hour12: false,
      }).formatToParts(currentTime);

      const nowH = parseInt(kolkataParts.find((p) => p.type === "hour")?.value || "0", 10);
      const nowM = parseInt(kolkataParts.find((p) => p.type === "minute")?.value || "0", 10);
      const nowS = parseInt(kolkataParts.find((p) => p.type === "second")?.value || "0", 10);

      const nowTotalSecs = nowH * 3600 + nowM * 60 + nowS;
      const checkInSecs = h * 3600 + m * 60 + (s || 0);

      const diffSecs = Math.max(0, nowTotalSecs - checkInSecs);
      const elapsed = Math.floor(diffSecs / 60);
      const remaining = Math.max(0, 360 - elapsed);
      const isEligible = elapsed >= 360;
      const progress = Math.min(100, Math.max(0, Math.floor((elapsed / 360) * 100)));

      return {
        elapsedMinutes: elapsed,
        remainingMinutes: remaining,
        isEligible,
        progressPct: progress,
      };
    } catch {
      return { elapsedMinutes: 0, remainingMinutes: 360, isEligible: false, progressPct: 0 };
    }
  })();

  // Pagination computations for Monthly Attendance Log.
  // Use 0 as the internal value for "All" so pageSize remains numeric.
  const records = historyData?.days || historyData?.records || [];
  const totalRecords = records.length;
  const effectivePageSize = pageSize === ALL_PAGE_SIZE
      ? (totalRecords || 1)
      : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalRecords / effectivePageSize));
  const paginatedRecords = pageSize === ALL_PAGE_SIZE
      ? records
      : records.slice(
          (currentPage - 1) * effectivePageSize,
          (currentPage - 1) * effectivePageSize + effectivePageSize
      );

  const formatTime = (timeStr) => {
    if (!timeStr) return "—";
    try {
      const parts = timeStr.split(":");
      const hours = parseInt(parts[0], 10);
      const minutes = parts[1];
      const ampm = hours >= 12 ? "PM" : "AM";
      const h12 = hours % 12 || 12;
      return `${h12}:${minutes} ${ampm}`;
    } catch {
      return timeStr;
    }
  };

  const formatDuration = (minutes) => {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hrs}h ${mins}m`;
  };

  return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <img
                  src="/ams_logo.png"
                  alt="AMS Official Logo"
                  className="h-10 w-10 object-contain drop-shadow-sm"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-tight">{studentName}</p>
                <p className="text-xs text-slate-500 leading-tight">
                  {username} • {collegeName}
                </p>
              </div>
            </div>
            <button
                onClick={handleLogout}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          {/* Toast / Alert Feedback */}
          {toast && (
              <div
                  className={`flex items-center justify-between rounded-xl border p-4 text-sm font-medium shadow-sm transition ${
                      toast.type === "success"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-blue-200 bg-blue-50 text-blue-800"
                  }`}
              >
                <span>{toast.message}</span>
                <button onClick={() => setToast(null)} className="text-sm font-bold opacity-70 hover:opacity-100">
                  ✕
                </button>
              </div>
          )}

          {errorMsg && (
              <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 shadow-sm">
                <span>{errorMsg}</span>
                <button onClick={() => setErrorMsg("")} className="text-sm font-bold opacity-70 hover:opacity-100">
                  ✕
                </button>
              </div>
          )}

          {/* Biometric Status Banner (If Enrollment Pending) */}
          {!biometricStatus.enrolled && (
              <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-base font-bold text-amber-950 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-amber-500"></span>
                      Biometric Face Enrollment Required
                    </h3>
                    <p className="mt-1 text-xs text-amber-800 max-w-xl leading-relaxed">
                      Your biometric facial attendance template is not yet registered. Institutional security policy requires a 5-pose guided biometric enrollment by your College Administrator before face check-in is enabled.
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-xl bg-amber-100 px-3.5 py-2 text-xs font-semibold text-amber-800">
                Contact College Admin
              </span>
                </div>
              </div>
          )}

          {/* HERO SECTION: Today's Attendance Card */}
          <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Daily Attendance
                </span>
                  <span
                      className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold uppercase tracking-wide ${
                          STATUS_BADGES[status] || STATUS_BADGES.NOT_MARKED
                      }`}
                  >
                  {status.replace("_", " ")}
                </span>
                </div>
                <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
                  {new Date().toLocaleDateString("en-US", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </h1>
                <p className="text-sm text-slate-500">
                  Company: <span className="font-semibold text-slate-700">{companyName}</span>
                  {todayData?.holidayName && (
                      <span className="ml-2 font-medium text-purple-600">({todayData.holidayName})</span>
                  )}
                </p>
              </div>

              {/* Check-In / Check-Out Actions */}
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                    type="button"
                    onClick={() => openVerificationModal("checkin")}
                    disabled={loadingToday || !canCheckInAgain || isWeekendOrHoliday || !biometricStatus.enrolled}
                    title={!biometricStatus.enrolled ? "Biometric face enrollment required by administrator" : undefined}
                    className="inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                >
                  {!biometricStatus.enrolled
                      ? "Enrollment Required"
                      : hasCheckedIn && !isUnlimitedTestStudent
                          ? "Checked In ✓"
                          : hasCheckedIn
                              ? "Check In Again (Test)"
                              : "Check In"}
                </button>

                <button
                    type="button"
                    onClick={() => openVerificationModal("checkout")}
                    disabled={
                        loadingToday ||
                        !hasCheckedIn ||
                        hasCheckedOut ||
                        !sixHourMetrics.isEligible ||
                        !biometricStatus.enrolled
                    }
                    title={!biometricStatus.enrolled ? "Biometric face enrollment required by administrator" : undefined}
                    className="inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                >
                  {hasCheckedOut
                      ? "Checked Out ✓"
                      : !sixHourMetrics.isEligible && hasCheckedIn
                          ? `Checkout in ${formatDuration(sixHourMetrics.remainingMinutes)}`
                          : "Check Out"}
                </button>
              </div>
            </div>

            {/* 6-Hour Policy Progress Bar (Active when Checked In and Not Checked Out) */}
            {hasCheckedIn && !hasCheckedOut && (
                <div className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                        Shift Duration & Checkout Eligibility
                      </p>
                      <p className="text-sm font-semibold text-slate-800">
                        Worked: <span className="font-bold text-indigo-600">{formatDuration(sixHourMetrics.elapsedMinutes)}</span> of 6h 00m
                      </p>
                    </div>
                    <div className="text-right">
                  <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
                          sixHourMetrics.isEligible
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                      }`}
                  >
                    {sixHourMetrics.isEligible
                        ? "Eligible for Check-out ✓"
                        : `${formatDuration(sixHourMetrics.remainingMinutes)} remaining`}
                  </span>
                    </div>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                        className={`h-full transition-all duration-500 rounded-full ${
                            sixHourMetrics.isEligible
                                ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                                : "bg-gradient-to-r from-indigo-500 to-blue-500"
                        }`}
                        style={{ width: `${sixHourMetrics.progressPct}%` }}
                    />
                  </div>
                </div>
            )}

            {/* Timestamps Grid */}
            <div className="mt-8 grid grid-cols-2 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-4">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Check In Time</p>
                <p className="mt-1 text-lg font-bold text-slate-800">
                  {formatTime(todayData?.checkInTime)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Check Out Time</p>
                <p className="mt-1 text-lg font-bold text-slate-800">
                  {formatTime(todayData?.checkOutTime)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Schedule Status</p>
                <p className="mt-1 text-lg font-bold text-slate-800">
                  {status === "LATE"
                      ? "Late Arrival"
                      : status === "PRESENT"
                          ? "On Time"
                          : status === "CHECKED_IN"
                              ? "Awaiting Check-Out"
                              : status.replace("_", " ")}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Checkout Policy</p>
                <p className="mt-1 text-xs font-medium text-slate-600 leading-relaxed">
                  Min. 6 hours (360m) required between in and out.
                </p>
              </div>
            </div>
          </section>

          {/* MONTHLY SUMMARY METRICS */}
          {historyData && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-lg font-bold text-slate-900">Monthly Summary</h2>
                  <div className="flex items-center gap-2">
                    <label htmlFor="monthSelect" className="text-xs font-semibold text-slate-500">
                      Select Month:
                    </label>
                    <input
                        id="monthSelect"
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => {
                          setSelectedMonth(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold text-slate-400 uppercase">Working Days</p>
                    <p className="mt-1 text-2xl font-black text-slate-800">{historyData.workingDays ?? 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold text-emerald-500 uppercase">Present</p>
                    <p className="mt-1 text-2xl font-black text-emerald-700">{historyData.presentDays ?? 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold text-amber-500 uppercase">Late Arrivals</p>
                    <p className="mt-1 text-2xl font-black text-amber-700">{historyData.lateDays ?? 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold text-rose-500 uppercase">Absences</p>
                    <p className="mt-1 text-2xl font-black text-rose-700">{historyData.absentDays ?? 0}</p>
                  </div>
                  <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
                    <p className="text-xs font-semibold text-indigo-500 uppercase">Attendance Rate</p>
                    <p className="mt-1 text-2xl font-black text-indigo-700">
                      {historyData.attendancePercentage != null ? `${historyData.attendancePercentage}%` : "—"}
                    </p>
                  </div>
                </div>
              </section>
          )}

          {/* ATTENDANCE HISTORY LOG */}
          <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900">Attendance Log — {selectedMonth}</h2>
              <p className="text-xs text-slate-500">Record of daily presence, shifts, and timestamps.</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Day</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">In</th>
                  <th className="px-6 py-3">Out</th>
                  <th className="px-6 py-3">Duration</th>
                  <th className="px-6 py-3">Notes</th>
                </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                {loadingHistory && (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                        Loading attendance records...
                      </td>
                    </tr>
                )}
                {!loadingHistory && paginatedRecords.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                        No records found for this period.
                      </td>
                    </tr>
                )}
                {!loadingHistory &&
                    paginatedRecords.map((day, idx) => (
                        <tr key={day.date || idx} className="transition hover:bg-slate-50">
                          <td className="px-6 py-3.5 font-medium text-slate-900">{day.date}</td>
                          <td className="px-6 py-3.5 text-xs text-slate-500">{day.dayOfWeek || day.day}</td>
                          <td className="px-6 py-3.5">
                        <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${
                                STATUS_BADGES[day.status] || STATUS_BADGES.NOT_MARKED
                            }`}
                        >
                          {day.status?.replace("_", " ")}
                        </span>
                          </td>
                          <td className="px-6 py-3.5 text-xs font-medium text-slate-800">
                            {formatTime(day.checkInTime)}
                          </td>
                          <td className="px-6 py-3.5 text-xs font-medium text-slate-800">
                            {formatTime(day.checkOutTime)}
                          </td>
                          <td className="px-6 py-3.5 text-xs text-slate-600">
                            {(day.workedMinutes ?? (day.hours ? Math.round(day.hours * 60) : 0)) > 0
                                ? `${Math.floor((day.workedMinutes ?? Math.round(day.hours * 60)) / 60)}h ${(day.workedMinutes ?? Math.round(day.hours * 60)) % 60}m`
                                : "—"}
                          </td>
                          <td className="px-6 py-3.5 text-xs text-slate-500">
                            {day.holidayName || (day.isWeeklyOff || day.weeklyOff ? "Weekly Off" : day.holiday ? "Holiday" : "—")}
                          </td>
                        </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {!loadingHistory && totalRecords > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-3 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <span>Rows per page:</span>
                    <select
                        value={pageSize === ALL_PAGE_SIZE ? "ALL" : String(pageSize)}
                        onChange={(e) => {
                          setPageSize(e.target.value === "ALL" ? ALL_PAGE_SIZE : Number(e.target.value));
                          setCurrentPage(1);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value="ALL">All ({totalRecords})</option>
                    </select>
                    <span className="text-slate-400">|</span>
                    <span>
                  Showing {pageSize === ALL_PAGE_SIZE ? 1 : Math.min((currentPage - 1) * effectivePageSize + 1, totalRecords)} -{" "}
                      {pageSize === ALL_PAGE_SIZE ? totalRecords : Math.min(currentPage * effectivePageSize, totalRecords)} of{" "}
                      {totalRecords} records
                </span>
                  </div>

                  {pageSize !== ALL_PAGE_SIZE && totalPages > 1 && (
                      <div className="flex items-center gap-1.5">
                        <button
                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Previous
                        </button>
                        <span className="px-2 font-medium text-slate-700">
                    Page {currentPage} of {totalPages}
                  </span>
                        <button
                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                  )}
                </div>
            )}
          </section>
        </main>

        {/* Face Verification Camera Modal */}
        <FaceVerificationModal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            action={modalAction}
            username={username}
            companyName={companyName}
            companyLatitude={todayData?.companyLatitude}
            companyLongitude={todayData?.companyLongitude}
            onSuccess={handleModalSuccess}
        />
      </div>
  );
}

