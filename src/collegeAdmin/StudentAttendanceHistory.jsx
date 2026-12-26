import { useEffect, useState } from "react";
import { fetchAttendanceSummaries, fetchStudentHistory } from "../common/collegeAdminApi";
import { exportTableToCsv, sanitizeFilenamePart } from "../utils/exportUtils";

const field =
  "h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500";
const button =
  "h-8 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const statusStyle = {
  PRESENT: "bg-emerald-50 text-emerald-700",
  LATE: "bg-amber-50 text-amber-700",
  ABSENT: "bg-rose-50 text-rose-700",
  HOLIDAY: "bg-violet-50 text-violet-700",
  WEEKLY_OFF: "bg-slate-100 text-slate-600",
  NOT_MARKED: "bg-blue-50 text-blue-700",
};

function Status({ value }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        statusStyle[value] || "bg-slate-100 text-slate-700"
      }`}
    >
      {value?.replaceAll("_", " ") || "—"}
    </span>
  );
}

function Metrics({ summary }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {[
        ["Attendance", `${summary.attendancePercentage}%`],
        ["Overall days", summary.overallDays],
        ["Working days", summary.workingDays],
        ["Present", summary.presentDays],
        ["Absent", summary.absentDays],
      ].map(([name, val]) => (
        <div
          key={name}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
        >
          <p className="text-[11px] text-slate-500">{name}</p>
          <p className="mt-0.5 text-lg font-bold leading-tight tabular-nums text-slate-900">
            {val}
          </p>
        </div>
      ))}
    </div>
  );
}

function DetailModal({ student, filters, onClose }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetchStudentHistory(
      student.studentId,
      { startDate: filters.startDate, endDate: filters.endDate },
      abort.signal
    )
      .then((data) => {
        if (!abort.signal.aborted) setDetail(data);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(e.message);
      });
    return () => abort.abort();
  }, [student.studentId, filters.startDate, filters.endDate]);

  const exportDetail = () =>
    exportTableToCsv({
      filename: `AMS_History_${sanitizeFilenamePart(student.enrollmentNumber)}.csv`,
      columns: [
        { label: "Date", key: "date" },
        { label: "Company", key: "companyName" },
        { label: "Status", key: "status" },
        { label: "Check-in", key: "checkInTime" },
        { label: "Check-out", key: "checkOutTime" },
        { label: "Worked minutes", key: "workedMinutes" },
        { label: "Holiday", key: "holidayName" },
      ],
      data: detail.records,
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-detail"
        className="max-h-[92vh] w-full max-w-5xl space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="history-detail" className="text-lg font-bold leading-tight text-slate-900">
              {student.studentName}
            </h2>
            <p className="text-xs text-slate-500">
              {student.enrollmentNumber} · Current company: {student.companyName || "—"}
            </p>
          </div>
          <button type="button" className={button} onClick={onClose}>
            Close
          </button>
        </header>

        {error ? (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        ) : !detail ? (
          <p className="py-6 text-center text-xs text-slate-500">Loading student history…</p>
        ) : (
          <>
            <Metrics summary={detail.summary} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Holidays: {detail.summary.holidays} · Weekly offs: {detail.summary.weeklyOffs} · Not marked:{" "}
                {detail.summary.notMarkedDays}
              </span>
              <button
                type="button"
                disabled={!detail.records.length}
                onClick={exportDetail}
                className={button}
              >
                Export CSV
              </button>
            </div>
            <div className="max-h-[55vh] overflow-auto rounded-lg border border-slate-100">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    {["Date", "Company", "Status", "Check-in", "Check-out", "Worked (min)", "Holiday"].map((h) => (
                      <th key={h} className="whitespace-nowrap px-2.5 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.records.map((row) => (
                    <tr key={row.date}>
                      <td className="whitespace-nowrap px-2.5 py-1.5 tabular-nums">{row.date}</td>
                      <td className="px-2.5 py-1.5">{row.companyName}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5">
                        <Status value={row.status} />
                      </td>
                      <td className="px-2.5 py-1.5 tabular-nums">{row.checkInTime?.slice(0, 5) || "—"}</td>
                      <td className="px-2.5 py-1.5 tabular-nums">{row.checkOutTime?.slice(0, 5) || "—"}</td>
                      <td className="px-2.5 py-1.5 tabular-nums">{row.workedMinutes ?? "—"}</td>
                      <td className="px-2.5 py-1.5">{row.holidayName || "—"}</td>
                    </tr>
                  ))}
                  {!detail.records.length && (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-xs text-slate-500">
                        No attendance days in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default function StudentAttendanceHistory() {
  const [draft, setDraft] = useState({ search: "", startDate: "", endDate: "" });
  const [filters, setFilters] = useState(draft);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError("");
    fetchAttendanceSummaries({ ...filters, page, size: 20 }, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setResult(data);
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setError(e.message);
          setResult(null);
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [filters, page]);

  const apply = (e) => {
    e.preventDefault();
    if (
      Boolean(draft.startDate) !== Boolean(draft.endDate) ||
      (draft.startDate && draft.endDate < draft.startDate)
    ) {
      setError("Provide both dates in the correct order.");
      return;
    }
    setFilters({ ...draft });
    setPage(0);
  };

  const update = (e) => setDraft((old) => ({ ...old, [e.target.name]: e.target.value }));

  return (
    <div className="space-y-3.5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Reports & Analytics
          </p>
          <h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900">
            Student Attendance History
          </h1>
        </div>
        <p className="text-xs text-slate-500">
          {filters.startDate ? `${filters.startDate} – ${filters.endDate}` : "Full internship period"} ·{" "}
          <span className="font-semibold text-slate-700">{result?.pagination?.totalElements ?? 0}</span> students
        </p>
      </header>

      <form
        className="flex flex-wrap items-end gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm"
        onSubmit={apply}
      >
        <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[11px] font-medium text-slate-600 sm:max-w-xs">
          Search
          <input
            name="search"
            value={draft.search}
            onChange={update}
            placeholder="Name or enrollment"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          From
          <input
            name="startDate"
            type="date"
            value={draft.startDate}
            onChange={update}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
          To
          <input
            name="endDate"
            type="date"
            value={draft.endDate}
            onChange={update}
            className={field}
          />
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            className="h-9 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            Apply
          </button>
          <button
            type="button"
            className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => {
              const empty = { search: "", startDate: "", endDate: "" };
              setDraft(empty);
              setFilters(empty);
              setPage(0);
            }}
          >
            Reset
          </button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700"
        >
          {error}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <tr>
                {["Student", "Company", "Overall", "Working", "Present", "Absent", "Attendance %", "Action"].map(
                  (h) => (
                    <th key={h} className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-xs text-slate-500">
                    Loading history…
                  </td>
                </tr>
              ) : (
                (result?.students || []).map((s) => (
                  <tr key={s.studentId} className="hover:bg-slate-50">
                    <td className="px-2.5 py-2">
                      <p className="font-semibold leading-snug text-slate-900">{s.studentName}</p>
                      <p className="text-[11px] leading-tight text-slate-500">
                        {s.enrollmentNumber} · {s.studentStatus}
                      </p>
                    </td>
                    <td className="px-2.5 py-2 text-slate-700">{s.companyName || "—"}</td>
                    <td className="px-2.5 py-2 tabular-nums">{s.overallDays}</td>
                    <td className="px-2.5 py-2 tabular-nums">{s.workingDays}</td>
                    <td className="px-2.5 py-2 font-semibold tabular-nums text-emerald-700">
                      {s.presentDays}
                    </td>
                    <td className="px-2.5 py-2 font-semibold tabular-nums text-rose-700">
                      {s.absentDays}
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-10 font-semibold tabular-nums">{s.attendancePercentage}%</span>
                        <div className="h-1.5 w-16 rounded bg-slate-100">
                          <div
                            className="h-full rounded bg-indigo-500"
                            style={{ width: `${Math.max(0, Math.min(100, s.attendancePercentage))}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-2">
                      <button type="button" className={button} onClick={() => setSelected(s)}>
                        View history
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {!loading && !result?.students?.length && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-xs text-slate-500">
                    No matching students.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
          <span>
            Page {page + 1} of {Math.max(1, result?.pagination?.totalPages || 1)}
          </span>
          <div className="flex gap-1.5">
            <button
              className={button}
              disabled={loading || page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              className={button}
              disabled={loading || page + 1 >= (result?.pagination?.totalPages || 0)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {selected && (
        <DetailModal student={selected} filters={filters} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
