import { useEffect, useState, useCallback } from "react";
import { clearSession, getSessionItem } from "../common/session";
import { ATTENDANCE_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
import FaceVerificationModal from "./FaceVerificationModal";
import AmsLogo from "../components/AmsLogo";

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
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 lg:h-screen lg:overflow-hidden">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex min-h-[56px] max-w-7xl items-center justify-between px-4 py-2 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <AmsLogo className="h-9 w-auto shrink-0 object-contain drop-shadow-sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight text-slate-900">{studentName}</p>
                <p className="truncate text-[11px] leading-tight text-slate-500">
                  {username} • {collegeName}
                </p>
              </div>
            </div>
            <button
                onClick={handleLogout}
                className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 px-4 py-3 sm:px-5 lg:min-h-0 lg:overflow-hidden">
          {/* Toast / Alert Feedback */}
          {(toast || errorMsg || !biometricStatus.enrolled) && (
              <div className="shrink-0 space-y-2">
                {toast && (
                    <div
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium shadow-sm transition ${
                            toast.type === "success"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-blue-200 bg-blue-50 text-blue-800"
                        }`}
                    >
                      <span>{toast.message}</span>
                      <button onClick={() => setToast(null)} className="ml-3 font-bold opacity-70 hover:opacity-100">
                        ✕
                      </button>
                    </div>
                )}

                {errorMsg && (
                    <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 shadow-sm">
                      <span>{errorMsg}</span>
                      <button onClick={() => setErrorMsg("")} className="ml-3 font-bold opacity-70 hover:opacity-100">
                        ✕
                      </button>
                    </div>
                )}

                {!biometricStatus.enrolled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 shadow-sm">
                      <p className="flex items-center gap-2 text-xs text-amber-900">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500"></span>
                        <span>
                          <strong className="font-semibold">Biometric Enrollment Required:</strong> Contact your College Admin to complete the 5-pose face registration before checking in.
                        </span>
                      </p>
                      <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                        Pending Admin
                      </span>
                    </div>
                )}
              </div>
          )}

          {/* Single-Page Split Workspace */}
          <div className="grid flex-1 gap-3 lg:min-h-0 lg:grid-cols-[360px_minmax(0,1fr)]">
            {/* LEFT COLUMN: Today's Attendance Control Card */}
            <section className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:min-h-0 lg:overflow-y-auto">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Daily Attendance
                  </span>
                  <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          STATUS_BADGES[status] || STATUS_BADGES.NOT_MARKED
                      }`}
                  >
                    {status.replace("_", " ")}
                  </span>
                </div>

                <div>
                  <h1 className="text-xl font-black leading-tight text-slate-900">
                    {new Date().toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Company: <span className="font-semibold text-slate-700">{companyName}</span>
                    {todayData?.holidayName && (
                        <span className="ml-1.5 font-medium text-purple-600">({todayData.holidayName})</span>
                    )}
                  </p>
                </div>

                {/* Primary Actions */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                      type="button"
                      onClick={() => openVerificationModal("checkin")}
                      disabled={loadingToday || !canCheckInAgain || isWeekendOrHoliday || !biometricStatus.enrolled}
                      title={!biometricStatus.enrolled ? "Biometric face enrollment required by administrator" : undefined}
                      className="inline-flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {!biometricStatus.enrolled
                        ? "Enroll First"
                        : hasCheckedIn && !isUnlimitedTestStudent
                            ? "Checked In ✓"
                            : hasCheckedIn
                                ? "Check In (Test)"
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
                      className="inline-flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-3 text-xs font-bold text-white shadow-md shadow-indigo-600/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {hasCheckedOut
                        ? "Checked Out ✓"
                        : !sixHourMetrics.isEligible && hasCheckedIn
                            ? `In ${formatDuration(sixHourMetrics.remainingMinutes)}`
                            : "Check Out"}
                  </button>
                </div>

                {/* 6-Hour Shift Progress Bar */}
                {hasCheckedIn && !hasCheckedOut && (
                    <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-indigo-800">
                          Shift: <span className="font-bold tabular-nums">{formatDuration(sixHourMetrics.elapsedMinutes)}</span> / 6h 00m
                        </span>
                        <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                sixHourMetrics.isEligible
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                            }`}
                        >
                          {sixHourMetrics.isEligible
                              ? "Eligible ✓"
                              : `${formatDuration(sixHourMetrics.remainingMinutes)} left`}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                            className={`h-full rounded-full transition-all duration-500 ${
                                sixHourMetrics.isEligible
                                    ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                                    : "bg-gradient-to-r from-indigo-500 to-blue-500"
                            }`}
                            style={{ width: `${sixHourMetrics.progressPct}%` }}
                        />
                      </div>
                    </div>
                )}

                {/* Compact 2x2 Timestamps & Status */}
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Check In</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-800">
                      {formatTime(todayData?.checkInTime)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Check Out</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-800">
                      {formatTime(todayData?.checkOutTime)}
                    </p>
                  </div>
                  <div className="col-span-2 rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Schedule Status</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-800">
                      {status === "LATE"
                          ? "Late Arrival"
                          : status === "PRESENT"
                              ? "On Time"
                              : status === "CHECKED_IN"
                                  ? "Awaiting Check-Out"
                                  : status.replace("_", " ")}
                    </p>
                  </div>
                </div>
              </div>

              {/* Compact Policy Note anchored cleanly at card bottom */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
                <strong className="font-semibold text-slate-700">Checkout Policy:</strong> Minimum 6 hours (360m) required between check-in and check-out.
              </div>
            </section>

            {/* RIGHT COLUMN: Monthly Summary + Scrollable Attendance Log */}
            <div className="flex flex-col gap-3 lg:min-h-0">
              {/* Monthly Summary Strip */}
              <section className="shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">Monthly Summary</h2>
                  <div className="flex items-center gap-2">
                    <label htmlFor="monthSelect" className="text-[11px] font-semibold text-slate-500">
                      Month:
                    </label>
                    <input
                        id="monthSelect"
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => {
                          setSelectedMonth(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Working</p>
                    <p className="mt-0.5 text-xl font-black tabular-nums leading-tight text-slate-800">{historyData?.workingDays ?? 0}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Present</p>
                    <p className="mt-0.5 text-xl font-black tabular-nums leading-tight text-emerald-700">{historyData?.presentDays ?? 0}</p>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">Late</p>
                    <p className="mt-0.5 text-xl font-black tabular-nums leading-tight text-amber-700">{historyData?.lateDays ?? 0}</p>
                  </div>
                  <div className="rounded-xl border border-rose-100 bg-rose-50/60 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Absent</p>
                    <p className="mt-0.5 text-xl font-black tabular-nums leading-tight text-rose-700">{historyData?.absentDays ?? 0}</p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2 sm:col-span-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">Rate</p>
                    <p className="mt-0.5 text-xl font-black tabular-nums leading-tight text-indigo-700">
                      {historyData?.attendancePercentage != null ? `${historyData.attendancePercentage}%` : "—"}
                    </p>
                  </div>
                </div>
              </section>

              {/* Attendance Log (fills remaining height & scrolls internally) */}
              <section className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:min-h-0">
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                  <div>
                    <h2 className="text-sm font-bold leading-tight text-slate-900">Attendance Log — {selectedMonth}</h2>
                    <p className="text-[11px] text-slate-500">Daily presence, shifts, and timestamps</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {totalRecords} days
                  </span>
                </div>

                <div className="flex-1 overflow-auto lg:min-h-0">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-2">Date</th>
                        <th className="px-3 py-2">Day</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">In</th>
                        <th className="px-3 py-2">Out</th>
                        <th className="px-3 py-2">Duration</th>
                        <th className="px-4 py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {loadingHistory && (
                          <tr>
                            <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                              Loading attendance records...
                            </td>
                          </tr>
                      )}
                      {!loadingHistory && paginatedRecords.length === 0 && (
                          <tr>
                            <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                              No records found for this period.
                            </td>
                          </tr>
                      )}
                      {!loadingHistory &&
                          paginatedRecords.map((day, idx) => (
                              <tr key={day.date || idx} className="transition hover:bg-slate-50">
                                <td className="whitespace-nowrap px-4 py-2 font-medium tabular-nums text-slate-900">{day.date}</td>
                                <td className="px-3 py-2 text-[11px] text-slate-500">{day.dayOfWeek || day.day}</td>
                                <td className="px-3 py-2">
                                  <span
                                      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                          STATUS_BADGES[day.status] || STATUS_BADGES.NOT_MARKED
                                      }`}
                                  >
                                    {day.status?.replace("_", " ")}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums text-slate-800">
                                  {formatTime(day.checkInTime)}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums text-slate-800">
                                  {formatTime(day.checkOutTime)}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-600">
                                  {(day.workedMinutes ?? (day.hours ? Math.round(day.hours * 60) : 0)) > 0
                                      ? `${Math.floor((day.workedMinutes ?? Math.round(day.hours * 60)) / 60)}h ${(day.workedMinutes ?? Math.round(day.hours * 60)) % 60}m`
                                      : "—"}
                                </td>
                                <td className="px-4 py-2 text-[11px] text-slate-500">
                                  {day.holidayName || (day.isWeeklyOff || day.weeklyOff ? "Weekly Off" : day.holiday ? "Holiday" : "—")}
                                </td>
                              </tr>
                          ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {!loadingHistory && totalRecords > 0 && (
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-2 text-[11px] text-slate-600">
                      <div className="flex items-center gap-2">
                        <span>Rows:</span>
                        <select
                            value={pageSize === ALL_PAGE_SIZE ? "ALL" : String(pageSize)}
                            onChange={(e) => {
                              setPageSize(e.target.value === "ALL" ? ALL_PAGE_SIZE : Number(e.target.value));
                              setCurrentPage(1);
                            }}
                            className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                        >
                          <option value={10}>10</option>
                          <option value={20}>20</option>
                          <option value="ALL">All ({totalRecords})</option>
                        </select>
                        <span className="text-slate-400">|</span>
                        <span>
                          {pageSize === ALL_PAGE_SIZE ? 1 : Math.min((currentPage - 1) * effectivePageSize + 1, totalRecords)}–
                          {pageSize === ALL_PAGE_SIZE ? totalRecords : Math.min(currentPage * effectivePageSize, totalRecords)} of {totalRecords}
                        </span>
                      </div>

                      {pageSize !== ALL_PAGE_SIZE && totalPages > 1 && (
                          <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Prev
                            </button>
                            <span className="px-1.5 font-medium text-slate-700">
                              {currentPage} / {totalPages}
                            </span>
                            <button
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Next
                            </button>
                          </div>
                      )}
                    </div>
                )}
              </section>
            </div>
          </div>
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

