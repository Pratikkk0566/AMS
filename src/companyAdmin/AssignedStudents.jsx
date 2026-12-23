import { useState, useMemo } from "react";
import { exportTableToCsv, formatDateForFilename, sanitizeFilenamePart } from "../utils/exportUtils";

export default function AssignedStudents({ students, loading, error, onRetry, companyName = "Organization" }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [exportNotice, setExportNotice] = useState("");

  const handleExportStudents = () => {
    try {
      if (!Array.isArray(filtered) || filtered.length === 0) {
        setExportNotice("No students available to export.");
        return;
      }

      const columns = [
        { label: "Student Name", format: (v, r) => r.fullName || r.studentName || "" },
        { label: "Username", key: "username" },
        { label: "Enrollment #", format: (v, r) => r.enrollmentNumber || r.studentCode || "" },
        { label: "Course", format: (v, r) => r.course || "General" },
        {
          label: "Internship Period",
          format: (v, r) =>
            r.internshipStartDate && r.internshipEndDate
              ? `${r.internshipStartDate} to ${r.internshipEndDate}`
              : "Full Term",
        },
        { label: "Biometric Status", format: (v, r) => (r.faceEnrolled ? "Enrolled" : "Pending") },
        { label: "Status", format: (v, r) => r.status || "ACTIVE" },
      ];

      const safeCompany = sanitizeFilenamePart(companyName || "Organization");
      const filename = `AMS_Assigned_Students_${safeCompany}_${formatDateForFilename()}.csv`;

      exportTableToCsv({ filename, columns, data: filtered });
      setExportNotice(`Exported ${filtered.length} students to ${filename}`);
    } catch (err) {
      setExportNotice(err.message || "Failed to export students.");
    }
  };

  const filtered = useMemo(() => {
    if (!Array.isArray(students)) return [];
    return students.filter((s) => {
      // Status filter
      if (statusFilter !== "ALL" && (s.status || "ACTIVE") !== statusFilter) {
        return false;
      }
      // Search filter
      if (search.trim()) {
        const query = search.toLowerCase().trim();
        const name = (s.fullName || "").toLowerCase();
        const username = (s.username || "").toLowerCase();
        const enr = (s.enrollmentNumber || "").toLowerCase();
        const code = (s.studentCode || "").toLowerCase();
        const course = (s.course || "").toLowerCase();
        return (
          name.includes(query) ||
          username.includes(query) ||
          enr.includes(query) ||
          code.includes(query) ||
          course.includes(query)
        );
      }
      return true;
    });
  }, [students, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Student Supervision</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Assigned Interns</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Students currently allocated to your organization for training and attendance tracking
          </p>
        </div>
        <div className="text-right">
          <span className="inline-block rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
            Total Assigned: {Array.isArray(students) ? students.length : 0}
          </span>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-1 items-center gap-2 sm:max-w-md">
          <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, username, roll number, course..."
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Status:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportStudents}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title="Export assigned students as CSV (Excel compatible)"
          >
            <svg className="h-3.5 w-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export CSV
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex justify-between items-center">
          <span>{exportNotice}</span>
          <button onClick={() => setExportNotice("")} className="font-bold hover:text-emerald-950">✕</button>
        </div>
      )}

      {/* Content Area */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-500">Loading assigned students...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-sm font-semibold text-rose-800">Unable to load assigned students</p>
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
          <p className="font-semibold text-slate-800">No assigned students found</p>
          <p className="mt-1 text-xs text-slate-500">
            {search.trim() || statusFilter !== "ALL"
              ? "No student matches the specified filter criteria."
              : "No interns have been allocated to your organization yet by the college."}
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
                  <th className="px-3.5 py-3">Internship Window</th>
                  <th className="px-3.5 py-3">Biometrics</th>
                  <th className="px-3.5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((student) => (
                  <tr key={student.id} className="transition hover:bg-slate-50/80">
                    <td className="px-3.5 py-3">
                      <p className="font-semibold text-slate-900">{student.fullName}</p>
                      <p className="font-mono text-slate-400">@{student.username}</p>
                    </td>
                    <td className="px-3.5 py-3 font-mono text-slate-700 whitespace-nowrap">
                      {student.enrollmentNumber || student.studentCode || "—"}
                    </td>
                    <td className="px-3.5 py-3 text-slate-600">
                      {student.course || "General"}
                    </td>
                    <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                      {student.internshipStartDate && student.internshipEndDate
                        ? `${student.internshipStartDate} to ${student.internshipEndDate}`
                        : "Full Term"}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      {student.faceEnrolled ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          ✓ Face Enrolled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                          Pending Setup
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                          student.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-slate-100 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {student.status || "ACTIVE"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-right text-xs text-slate-500">
            Showing {filtered.length} of {students.length} assigned interns
          </div>
        </div>
      )}
    </div>
  );
}
