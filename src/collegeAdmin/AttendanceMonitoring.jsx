import { useEffect, useState, useMemo } from "react";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
import { exportTableToCsv, formatDateForFilename, sanitizeFilenamePart } from "../utils/exportUtils";

const STATUS_BADGES = {
  PRESENT: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  LATE: "bg-amber-50 text-amber-700 ring-amber-200",
  WEEKLY_OFF: "bg-blue-50 text-blue-700 ring-blue-200",
  HOLIDAY: "bg-purple-50 text-purple-700 ring-purple-200",
  ABSENT: "bg-rose-50 text-rose-700 ring-rose-200",
  NOT_MARKED: "bg-slate-100 text-slate-600 ring-slate-200",
};

const inputClass =
  "rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15";

export default function AttendanceMonitoring({ companies = [], initialCompanyId = "", readOnly = false }) {
  const [selectedCompanyId, setSelectedCompanyId] = useState(initialCompanyId || "");
  const effectiveCompanyId = selectedCompanyId || (companies[0]?.id ? String(companies[0].id) : "");

  useEffect(() => {
    if (initialCompanyId) {
      setSelectedCompanyId(String(initialCompanyId));
    }
  }, [initialCompanyId]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionLoading, setActionLoading] = useState(null);

  const loadRoster = async () => {
    if (!effectiveCompanyId) return;
    setLoading(true);
    setError("");

    const endpoint = ADMIN_ENDPOINTS.COMPANY_ATTENDANCE
      ? ADMIN_ENDPOINTS.COMPANY_ATTENDANCE(effectiveCompanyId, selectedDate)
      : ADMIN_ENDPOINTS.STUDENTS_LIST(effectiveCompanyId);

    try {
      const res = await fetch(endpoint, { headers: apiHeaders() });
      if (res.status === 422) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.error === "ROSTER_EXCEEDS_UNPAGINATED_LIMIT"
            ? `Roster exceeds unpaginated limit (${errData.totalElements} students > limit of ${errData.maxUnpaginatedLimit}). Please use paginated student management.`
            : "Roster exceeds maximum unpaginated limit."
        );
      }
      const json = await res.json().catch(() => ({}));
      if (json && json.success && Array.isArray(json.data)) {
        setStudents(json.data);
      } else {
        setStudents([]);
      }
    } catch (err) {
      setError(err.message || "Failed to load attendance roster.");
      setStudents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, [effectiveCompanyId, selectedDate]);

  const handleMarkAttendance = async (student, action) => {
    if (!effectiveCompanyId || !student?.id) return;
    setActionLoading(student.id);
    setError("");
    setActionMessage("");

    const endpoint =
      action === "checkin"
        ? ADMIN_ENDPOINTS.COMPANY_ATTENDANCE_CHECKIN(effectiveCompanyId, student.id)
        : ADMIN_ENDPOINTS.COMPANY_ATTENDANCE_CHECKOUT(effectiveCompanyId, student.id);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ date: selectedDate }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json.message ||
            json.error?.cause ||
            `Failed to record ${action === "checkin" ? "check-in" : "check-out"}.`
        );
      }

      setActionMessage(
        json.data?.message ||
          `Attendance ${action === "checkin" ? "check-in" : "check-out"} recorded successfully for ${student.fullName}.`
      );
      await loadRoster();
    } catch (err) {
      setError(err.message || `Failed to record ${action}.`);
    } finally {
      setActionLoading(null);
    }
  };

  const selectedCompany = companies.find((c) => String(c.id) === String(effectiveCompanyId));
  const selectedCompanyName = selectedCompany?.name || selectedCompany?.companyName || "Selected Company";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.fullName, s.enrollmentNumber, s.studentCode, s.email, s.username].some(
        (v) => v && String(v).toLowerCase().includes(q)
      )
    );
  }, [students, search]);

  const handleExportAttendance = () => {
    try {
      const targetList = filtered;
      if (!targetList || targetList.length === 0) {
        setError("No attendance records available to export.");
        return;
      }

      const columns = [
        { label: "Student Name", format: (v, r) => r.fullName || "" },
        { label: "Enrollment No", format: (v, r) => r.enrollmentNumber || r.studentCode || "" },
        { label: "Username", key: "username" },
        { label: "Email", key: "email" },
        { label: "Course", key: "course" },
        { label: "Company", format: () => selectedCompanyName },
        { label: "Date", format: (v, r) => r.attendanceDate || selectedDate },
        { label: "Check-In", format: (v, r) => r.checkInTime || "—" },
        { label: "Check-Out", format: (v, r) => r.checkOutTime || "—" },
        {
          label: "Duration",
          format: (v, r) =>
            r.workedMinutes > 0
              ? `${Math.floor(r.workedMinutes / 60)}h ${r.workedMinutes % 60}m`
              : "—",
        },
        { label: "Worked Minutes", format: (v, r) => r.workedMinutes ?? 0 },
        { label: "Status", format: (v, r) => r.status?.replace("_", " ") || "NOT MARKED" },
      ];

      const safeCompany = sanitizeFilenamePart(selectedCompanyName);
      const safeDate = selectedDate || formatDateForFilename();
      const filename = `AMS_Attendance_${safeCompany}_${safeDate}.csv`;

      exportTableToCsv({ filename, columns, data: targetList });
      setActionMessage(`Exported ${targetList.length} attendance records to ${filename}`);
      setError("");
    } catch (err) {
      setError(err.message || "Failed to export attendance roster.");
    }
  };

  const stats = useMemo(() => {
    const presentCount = students.filter(
      (s) => s.status === "PRESENT" || s.status === "LATE"
    ).length;
    const pendingCount = students.filter(
      (s) => s.status === "NOT_MARKED" || !s.checkInTime
    ).length;
    return {
      total: students.length,
      present: presentCount,
      pending: pendingCount,
    };
  }, [students]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Attendance Monitoring</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Institutional Attendance & Logs</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {companies.length > 0 && (
            <select
              value={effectiveCompanyId}
              onChange={(e) => {
                setSelectedCompanyId(e.target.value);
                setLoading(true);
              }}
              className={`${inputClass} font-medium`}
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || c.companyName}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className={`${inputClass} font-medium`}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {actionMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          ✓ {actionMessage}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="ams-stat rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Assigned Interns</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{stats.total}</p>
          <p className="mt-1 text-xs text-slate-500">Enrolled in {selectedCompany?.name || "company"}</p>
        </div>
        <div className="ams-stat rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Present Today</p>
          <p className="mt-2 text-3xl font-bold text-emerald-600">{stats.present}</p>
          <p className="mt-1 text-xs text-slate-500">Checked in on {selectedDate}</p>
        </div>
        <div className="ams-stat rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Pending Check-In</p>
          <p className="mt-2 text-3xl font-bold text-amber-600">{stats.pending}</p>
          <p className="mt-1 text-xs text-slate-500">Awaiting attendance</p>
        </div>
      </div>

      {/* Table Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 id="college-attendance-roster-caption" className="text-sm font-semibold text-slate-900">
            Student Attendance Roster — {selectedDate}
          </h3>
          <div className="flex flex-wrap items-center gap-3">
            <input
              className={`${inputClass} w-64`}
              placeholder="Search student..."
              aria-label="Search student attendance"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              onClick={handleExportAttendance}
              disabled={loading || filtered.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              title="Export attendance roster as CSV (Excel compatible)"
            >
              <svg className="h-4 w-4 text-slate-500" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Export CSV
            </button>
          </div>
        </div>

        <div tabIndex={0} role="region" aria-labelledby="college-attendance-roster-caption" className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Student Attendance Roster for {selectedCompanyName} on {selectedDate}</caption>
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="py-3 pr-4 font-semibold">Student Name</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Enrollment No</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Username</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Check-In</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Check-Out</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Duration</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Status</th>
                <th scope="col" className="py-3 pr-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Loading attendance roster...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No students found for this company.
                  </td>
                </tr>
              )}
              {!loading &&
                filtered.map((s) => (
                  <tr key={s.id} className="transition hover:bg-slate-50">
                    <td className="py-3 pr-4 font-medium text-slate-900">{s.fullName}</td>
                    <td className="py-3 pr-4 text-slate-600">{s.enrollmentNumber}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">@{s.username}</td>
                    <td className="py-3 pr-4 font-medium text-slate-800">{s.checkInTime || "—"}</td>
                    <td className="py-3 pr-4 font-medium text-slate-800">{s.checkOutTime || "—"}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {s.workedMinutes > 0
                        ? `${Math.floor(s.workedMinutes / 60)}h ${s.workedMinutes % 60}m`
                        : "—"}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                          STATUS_BADGES[s.status] || STATUS_BADGES.NOT_MARKED
                        }`}
                      >
                        {s.status?.replace("_", " ") || "NOT MARKED"}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {readOnly ? (
                        <span className="text-xs text-slate-400">View only</span>
                      ) : s.status === "NOT_MARKED" || !s.checkInTime ? (
                        <button
                          type="button"
                          onClick={() => handleMarkAttendance(s, "checkin")}
                          disabled={actionLoading === s.id}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {actionLoading === s.id ? "Marking..." : "Mark Check-In"}
                        </button>
                      ) : !s.checkOutTime ? (
                        <button
                          type="button"
                          onClick={() => handleMarkAttendance(s, "checkout")}
                          disabled={actionLoading === s.id}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {actionLoading === s.id ? "Processing..." : "Check Out"}
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-600">Complete ✓</span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
