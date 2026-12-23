function StatCard({ label, value, sub, tone = "text-slate-900" }) {
  return (
    <div className="ams-stat rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export default function CompanyOverview({ company, students, attendance, onNavigate }) {
  const studentCount = students ? students.length : (company?.assignedStudents ?? 0);

  // Compute attendance stats for today
  const attendanceStats = attendance.reduce(
    (acc, row) => {
      const status = (row.status || "").toUpperCase();
      if (status === "PRESENT") acc.present++;
      else if (status === "LATE") acc.late++;
      else if (status === "CHECKED_IN") acc.awaitingCheckout++;
      else if (status === "ABSENT") acc.absent++;
      else if (status === "WEEKLY_OFF" || status === "HOLIDAY") acc.weeklyOff++;
      else acc.pending++;
      return acc;
    },
    { present: 0, late: 0, awaitingCheckout: 0, absent: 0, weeklyOff: 0, pending: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Supervisory Dashboard</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {company?.companyName || "Company Overview"}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Code: <span className="font-semibold text-slate-700">{company?.companyCode || "N/A"}</span> • Location:{" "}
            <span className="font-semibold text-slate-700">{company?.location || "On-site"}</span>
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onNavigate("students")}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600 shadow-sm"
          >
            View Assigned Students
          </button>
          <button
            type="button"
            onClick={() => onNavigate("attendance")}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            Attendance Roster
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Assigned Interns"
          value={studentCount}
          sub="Students mapped to company"
        />
        <StatCard
          label="Confirmed Present"
          value={attendanceStats.present + attendanceStats.late}
          tone="text-emerald-600"
          sub={`${attendanceStats.present} on time, ${attendanceStats.late} late`}
        />
        <StatCard
          label="Not Confirmed"
          value={attendanceStats.absent + attendanceStats.pending + attendanceStats.awaitingCheckout}
          tone={attendanceStats.absent > 0 ? "text-amber-600" : "text-slate-900"}
          sub={`${attendanceStats.absent} absent, ${attendanceStats.pending} pending check-in, ${attendanceStats.awaitingCheckout} awaiting checkout`}
        />
        <StatCard
          label="Shift Status"
          value={company?.status || "ACTIVE"}
          tone="text-indigo-600"
          sub={`Check-in: ${company?.checkInTime || "09:00:00"}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Today's Attendance Overview</h2>
          <p className="mt-0.5 text-xs text-slate-500">Live check-in and presence tracking for assigned students</p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
              <p className="text-xs font-medium text-emerald-800">Confirmed Present</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{attendanceStats.present + attendanceStats.late}</p>
              <p className="mt-0.5 text-xs text-emerald-600">Check-in and check-out completed</p>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4">
              <p className="text-xs font-medium text-amber-800">Late Check-ins</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">{attendanceStats.late}</p>
              <p className="mt-0.5 text-xs text-amber-600">Past {company?.checkInTime || "shift start"}</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-700">Weekly Off / Holiday</p>
              <p className="mt-1 text-2xl font-bold text-slate-800">{attendanceStats.weeklyOff}</p>
              <p className="mt-0.5 text-xs text-slate-500">Non-working schedule</p>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Attendance Engine: Asia/Kolkata (IST)</span>
              <button
                type="button"
                onClick={() => onNavigate("attendance")}
                className="font-medium text-indigo-600 hover:text-indigo-800"
              >
                Inspect Full Today's Roster →
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Shift Schedule & Policy</h2>
          <p className="mt-0.5 text-xs text-slate-500">Company operating window</p>

          <dl className="mt-4 space-y-3 text-xs">
            <div>
              <dt className="text-slate-500">Standard Check-In Time</dt>
              <dd className="font-semibold text-slate-800">{company?.checkInTime || "09:00:00"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Working Days</dt>
              <dd className="font-semibold text-slate-800">{company?.workingDays || "Monday to Friday"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Weekly Off Days</dt>
              <dd className="font-semibold text-slate-800">{company?.weeklyOffDays || "Saturday, Sunday"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Minimum Shift Duration</dt>
              <dd className="font-semibold text-slate-800">6 Hours (360 minutes)</dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              Supervisory access is strictly <span className="font-medium text-slate-700">Read-Only</span>. Student enrollment and biometric registrations are managed by institutional staff.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
