import { useState, useMemo } from "react";
import { exportTableToCsv, formatDateForFilename } from "../utils/exportUtils";

function formatMinutes(min) {
  if (min == null || isNaN(min)) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

function getTodayString() {
  const d = new Date();
  return d.toISOString().split("T")[0];
}

function getYesterdayString() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split("T")[0];
}

export default function CompanyAttendance({
  records,
  selectedDate,
  onDateChange,
  loading,
  error,
  onRetry,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [exportNotice, setExportNotice] = useState("");

  const todayStr = useMemo(() => getTodayString(), []);
  const yesterdayStr = useMemo(() => getYesterdayString(), []);

  // Compute summary metrics for current date's records
  const stats = useMemo(() => {
    if (!Array.isArray(records)) {
      return { total: 0, present: 0, late: 0, absent: 0, weeklyOff: 0, pending: 0 };
    }
    return records.reduce(
      (acc, r) => {
        acc.total++;
        const s = (r.status || "").toUpperCase();
        if (s === "PRESENT") acc.present++;
        else if (s === "LATE") acc.late++;
        else if (s === "ABSENT") acc.absent++;
        else if (s === "WEEKLY_OFF" || s === "HOLIDAY") acc.weeklyOff++;
        else acc.pending++;
        return acc;
      },
      { total: 0, present: 0, late: 0, absent: 0, weeklyOff: 0, pending: 0 }
    );
  }, [records]);

  // Filtered rows
  const filtered = useMemo(() => {
    if (!Array.isArray(records)) return [];
    return records.filter((r) => {
      // Status
      const rowStatus = (r.status || "").toUpperCase();
      if (statusFilter === "PENDING") {
        if (!['CHECKED_IN', 'NOT_MARKED'].includes(rowStatus)) return false;
      } else if (statusFilter !== "ALL" && rowStatus !== statusFilter) {
        return false;
      }
      // Search
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const name = (r.fullName || "").toLowerCase();
        const username = (r.username || "").toLowerCase();
        const roll = (r.enrollmentNumber || "").toLowerCase();
        const course = (r.course || "").toLowerCase();
        return (
          name.includes(q) ||
          username.includes(q) ||
          roll.includes(q) ||
          course.includes(q)
        );
      }
      return true;
    });
  }, [records, search, statusFilter]);

  const handleExportAttendance = () => {
    if (!filtered || filtered.length === 0) return;
    const columns = [
      { label: "Student", format: (v, r) => r.fullName || "" },
      { label: "Username", key: "username" },
      { label: "Enrollment #", format: (v, r) => r.enrollmentNumber || r.studentCode || "" },
      { label: "Course", format: (v, r) => r.course || "General" },
      { label: "Date", format: (v, r) => r.attendanceDate || selectedDate },
      { label: "Status", format: (v, r) => (r.status || "PENDING").toUpperCase() },
      { label: "Check-In", format: (v, r) => r.checkInTime || "—" },
      { label: "Check-Out", format: (v, r) => r.checkOutTime || "—" },
      { label: "Worked Time", format: (v, r) => formatMinutes(r.workedMinutes) },
    ];
    const filename = `AMS_Company_Attendance_${selectedDate || formatDateForFilename()}.csv`;
    exportTableToCsv({ filename, columns, data: filtered });
    setExportNotice(`Exported ${filtered.length} records to ${filename}`);
    setTimeout(() => setExportNotice(""), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Attendance Monitoring</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Intern Attendance Roster</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily check-in, checkout, and shift compliance for assigned students
          </p>
        </div>
      </div>

      {/* Date Selector & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-slate-700">Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => onDateChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={() => onDateChange(todayStr)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              selectedDate === todayStr
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => onDateChange(yesterdayStr)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              selectedDate === yesterdayStr
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            Yesterday
          </button>
        </div>

        {/* Search & Status filter */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or roll #..."
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 sm:w-56"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Statuses ({stats.total})</option>
            <option value="PRESENT">Present ({stats.present})</option>
            <option value="LATE">Late ({stats.late})</option>
            <option value="ABSENT">Absent ({stats.absent})</option>
            <option value="WEEKLY_OFF">Weekly Off ({stats.weeklyOff})</option>
            <option value="PENDING">Pending ({stats.pending})</option>
          </select>
          <button
            type="button"
            onClick={handleExportAttendance}
            disabled={loading || filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title="Export attendance roster as CSV (Excel compatible)"
          >
            <svg className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export CSV
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
          ✓ {exportNotice}
        </div>
      )}

      {/* Date Metrics Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm">
          <p className="text-xs text-slate-500">Total Interns</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 text-center">
          <p className="text-xs font-medium text-emerald-800">Present (On Time)</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">{stats.present}</p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3 text-center">
          <p className="text-xs font-medium text-amber-800">Late Check-ins</p>
          <p className="mt-1 text-xl font-bold text-amber-700">{stats.late}</p>
        </div>
        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3 text-center">
          <p className="text-xs font-medium text-rose-800">Absent</p>
          <p className="mt-1 text-xl font-bold text-rose-700">{stats.absent}</p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-center">
          <p className="text-xs text-slate-600">Weekly Off / Holiday</p>
          <p className="mt-1 text-xl font-bold text-slate-800">{stats.weeklyOff}</p>
        </div>
      </div>

      {/* Table Content */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-500">Loading attendance roster for {selectedDate}...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-sm font-semibold text-rose-800">Unable to load attendance records</p>
          <p className="mt-1 text-xs text-rose-600">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-sm">
          <p className="font-semibold text-slate-800">No attendance records found</p>
          <p className="mt-1 text-xs text-slate-500">
            {search.trim() || statusFilter !== "ALL"
              ? "No records match your search or filter on this date."
              : `No attendance activity recorded for ${selectedDate}.`}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3.5 py-3">Student</th>
                  <th className="px-3.5 py-3">Enrollment #</th>
                  <th className="px-3.5 py-3">Course</th>
                  <th className="px-3.5 py-3">Status</th>
                  <th className="px-3.5 py-3">Check-In</th>
                  <th className="px-3.5 py-3">Check-Out</th>
                  <th className="px-3.5 py-3 text-right">Worked Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((item) => {
                  const status = (item.status || "PENDING").toUpperCase();
                  let badgeClass = "bg-slate-100 text-slate-700 ring-slate-200";
                  if (status === "PRESENT") {
                    badgeClass = "bg-emerald-50 text-emerald-700 ring-emerald-200";
                  } else if (status === "LATE") {
                    badgeClass = "bg-amber-50 text-amber-700 ring-amber-200";
                  } else if (status === "CHECKED_IN") {
                    badgeClass = "bg-indigo-50 text-indigo-700 ring-indigo-200";
                  } else if (status === "ABSENT") {
                    badgeClass = "bg-rose-50 text-rose-700 ring-rose-200";
                  } else if (status === "WEEKLY_OFF") {
                    badgeClass = "bg-slate-100 text-slate-600 ring-slate-200";
                  }

                  return (
                    <tr key={item.id || item.studentCode} className="transition hover:bg-slate-50/80">
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-slate-900">{item.fullName}</p>
                        <p className="font-mono text-slate-400">@{item.username}</p>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {item.enrollmentNumber || item.studentCode || "—"}
                      </td>
                      <td className="px-3.5 py-3 text-slate-600">
                        {item.course || "General"}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${badgeClass}`}>
                          {status === "CHECKED_IN"
                            ? "AWAITING CHECK-OUT"
                            : item.holidayName
                            ? `${status} (${item.holidayName})`
                            : status}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {item.checkInTime || "—"}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {item.checkOutTime || "—"}
                      </td>
                      <td className="px-3.5 py-3 text-right font-medium text-slate-700 whitespace-nowrap">
                        {formatMinutes(item.workedMinutes)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-right text-xs text-slate-500">
            Showing {filtered.length} of {records.length} records for {selectedDate}
          </div>
        </div>
      )}
    </div>
  );
}
