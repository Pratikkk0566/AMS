import { useEffect, useMemo, useState } from "react";
import { clearSession, getSessionItem } from "../common/session";
import Sidebar from "./Sidebar";
import CompanyManagement from "./CompanyManagement";
import StudentManagement from "./StudentManagement";
import AttendanceMonitoring from "./AttendanceMonitoring";
import CombinedDashboard from "./CombinedDashboard";
import HolidayManagement from "./HolidayManagement";
import StudentAttendanceHistory from "./StudentAttendanceHistory";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";

function Card({ title, subtitle, action, children, className = "" }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm ${className}`}>
      {(title || subtitle || action) && (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold leading-tight text-slate-900">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={title || subtitle || action ? "mt-2.5" : ""}>{children}</div>
    </div>
  );
}

function StatCard({ label, value, sub, tone = "text-slate-900" }) {
  return (
    <div className="ams-stat rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <p className={`text-2xl font-bold leading-none ${tone}`}>{value}</p>
        {sub && <p className="truncate text-[11px] text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

function DashboardOverview({ companies, stats, onNavigate, onNavigateWithAction, readOnly = false, canManageCompanies = false }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Overview</p>
          <h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900">Institutional Dashboard</h1>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onNavigateWithAction ? onNavigateWithAction("companies", "add") : onNavigate("companies")}
            className="rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:brightness-105"
          >
            {canManageCompanies ? "Manage Companies" : readOnly ? "View Companies" : "+ Add Company"}
          </button>
          <button
            type="button"
            onClick={() => onNavigate("students")}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600"
          >
            {readOnly ? "View Students" : "Manage Students"}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Partner Companies" value={stats.companies} sub="Active hosts" />
        <StatCard label="Enrolled Students" value={stats.totalStudents} sub="Mapped" />
        <StatCard label="Active Status" value={stats.activeCompanies} tone="text-emerald-600" sub="Operational" />
        <StatCard label="Attendance Engine" value="LIVE" tone="text-indigo-600" sub="IST" />
      </div>

      <div className="grid items-start gap-3.5 lg:grid-cols-3">
        <Card
          title="Partner Companies"
          subtitle="Active institutional affiliations"
          className="lg:col-span-2"
          action={
            companies.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate("companies")}
                className="shrink-0 text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                View all ({companies.length}) →
              </button>
            )
          }
        >
          {companies.length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              <p className="text-sm font-medium text-slate-700">No partner companies onboarded yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                {readOnly
                  ? "No partner companies have been registered by this organization."
                  : 'Click "+ Add Company" to register your first partner industry.'}
              </p>
            </div>
          ) : (
            <div className="max-h-[268px] overflow-y-auto divide-y divide-slate-100">
              {companies.slice(0, 8).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {c.name || c.companyName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {c.code || c.companyCode || `Code: ${c.id}`} · {c.location || "On-site"} · Work: {c.workingDays || "Mon - Fri"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[11px] font-medium tabular-nums text-slate-500">
                      {c.interns || 0} stu
                    </span>
                    <span className="inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      {c.status || "ACTIVE"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Quick Management" subtitle="Administrative shortcuts">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => onNavigate("companies")}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Company Management</p>
                <p className="truncate text-[11px] text-slate-500">
                  {canManageCompanies
                    ? "Create and update company records"
                    : readOnly
                      ? "Review companies and working days"
                      : "Register companies and working days"}
                </p>
              </div>
              <span className="shrink-0 pl-2 text-xs font-bold text-indigo-600">→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("students")}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Student Directory</p>
                <p className="truncate text-[11px] text-slate-500">
                  {readOnly ? "Review student records and status" : "Enroll students and credentials"}
                </p>
              </div>
              <span className="shrink-0 pl-2 text-xs font-bold text-indigo-600">→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("attendance")}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Attendance Roster</p>
                <p className="truncate text-[11px] text-slate-500">Monitor daily student presence</p>
              </div>
              <span className="shrink-0 pl-2 text-xs font-bold text-indigo-600">→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("holidays")}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-indigo-200 hover:bg-indigo-50"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Holiday Calendar</p>
                <p className="truncate text-[11px] text-slate-500">
                  {readOnly ? "View college & company holidays" : "Manage college & company holidays"}
                </p>
              </div>
              <span className="shrink-0 pl-2 text-xs font-bold text-indigo-600">→</span>
            </button>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <p className="text-xs font-semibold text-slate-900">Today&apos;s Attendance Stream Active</p>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Real-time attendance events logged via the Student Portal are verified under the Attendance tab.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("attendance")}
          className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600"
        >
          Open Attendance →
        </button>
      </div>
    </>
  );
}

export default function CollegeAdminDashboard({
  readOnly = false,
  allowCompanyManagement = false,
  superAdminOrganizationId = null,
  superAdminOrganizationName = null,
  onExitSuperAdminView,
}) {
  const [active, setActive] = useState("dashboard");
  const [companies, setCompanies] = useState([]);
  const [combinedStudentTotal, setCombinedStudentTotal] = useState(null);
  const [selectedAttendanceCompanyId, setSelectedAttendanceCompanyId] = useState("");
  const [companyAction, setCompanyAction] = useState(null); // "add" to auto-open add form

  // Clear companyAction when leaving companies page
  useEffect(() => {
    if (active !== "companies") {
      setCompanyAction(null);
    }
  }, [active]);

  useEffect(() => {
    let ignore = false;
    const fetchDashboardData = async () => {
      try {
        const [companiesRes, combinedRes] = await Promise.all([
          fetch(ADMIN_ENDPOINTS.COMPANIES_LIST, { headers: apiHeaders() }),
          fetch(ADMIN_ENDPOINTS.COMBINED_ATTENDANCE(), { headers: apiHeaders() }).catch(() => null),
        ]);
        if (companiesRes.status === 401) {
          clearSession();
          window.location.replace("/login");
          return;
        }
        const companiesJson = await companiesRes.json().catch(() => ({}));
        const combinedJson = combinedRes && combinedRes.ok ? await combinedRes.json().catch(() => ({})) : {};

        const studentCountsByCompany = new Map();
        if (combinedJson.success && Array.isArray(combinedJson.data?.companies)) {
          combinedJson.data.companies.forEach((item) => {
            if (item.companyId != null) {
              studentCountsByCompany.set(item.companyId, item.totalStudents || 0);
            }
          });
        }

        if (companiesRes.ok && companiesJson.success && Array.isArray(companiesJson.data)) {
          if (!ignore) {
            setCompanies(
              companiesJson.data.map((c) => ({
                id: c.id,
                name: c.companyName,
                code: c.companyCode,
                interns: studentCountsByCompany.get(c.id) ?? c.totalStudents ?? 0,
                ...c,
              }))
            );
            if (combinedJson.success && combinedJson.data?.summary?.totalStudents != null) {
              setCombinedStudentTotal(combinedJson.data.summary.totalStudents);
            }
          }
        }
      } catch {
        // Fallback to empty list
      }
    };
    fetchDashboardData();
    return () => {
      ignore = true;
    };
  }, []);

  const stats = useMemo(() => {
    const companySum = companies.reduce((sum, c) => sum + (c.interns || 0), 0);
    const totalStudents = combinedStudentTotal ?? companySum;
    const activeCompanies = companies.filter((c) => c.status === "ACTIVE").length;
    return {
      companies: companies.length,
      totalStudents,
      activeCompanies,
    };
  }, [companies, combinedStudentTotal]);

  const handleLogout = () => {
    if (readOnly && typeof onExitSuperAdminView === "function") {
      onExitSuperAdminView();
      return;
    }
    clearSession();
    window.location.replace("/login");
  };

  const addCompany = (c) => {
    setCompanies((list) => [...list, c]);
  };

  const updateCompany = (updated) => {
    setCompanies((list) =>
      list.map((c) =>
        c.id === updated.id
          ? {
              ...c,
              ...updated,
              name: updated.name || updated.companyName || c.name || c.companyName,
              companyName: updated.companyName || updated.name || c.companyName || c.name,
              code: updated.code || updated.companyCode || c.code || c.companyCode,
              companyCode: updated.companyCode || updated.code || c.companyCode || c.code,
            }
          : c
      )
    );
  };

  const collegeName = readOnly
    ? (superAdminOrganizationName || superAdminOrganizationId || "Selected organization")
    : (getSessionItem("FullName") || getSessionItem("CollegeId") || "College Administrator");

  const handleNavigateWithAction = (target, action) => {
    setActive(target);
    if (target === "companies") {
      setCompanyAction(action);
    }
  };

  const renderMain = () => {
    if (active === "dashboard") {
      return (
        <DashboardOverview
          companies={companies}
          stats={stats}
          onNavigate={(target) => setActive(target)}
          onNavigateWithAction={handleNavigateWithAction}
          readOnly={readOnly}
          canManageCompanies={allowCompanyManagement}
        />
      );
    }
    if (active === "companies") {
      return (
        <CompanyManagement
          companies={companies}
          onCompanyAdded={addCompany}
          onCompanyUpdated={updateCompany}
          readOnly={readOnly}
          allowCompanyManagement={allowCompanyManagement}
          initialAction={companyAction}
        />
      );
    }
    if (active === "students") {
      return <StudentManagement companies={companies} readOnly={readOnly} />;
    }
    if (active === "holidays") {
      return <HolidayManagement companies={companies} readOnly={readOnly} />;
    }
    if (active === "student-history") {
      return <StudentAttendanceHistory readOnly={readOnly} />;
    }
    if (active === "attendance") {
      return <AttendanceMonitoring companies={companies} initialCompanyId={selectedAttendanceCompanyId} readOnly={readOnly} />;
    }
    if (active === "combined-dashboard") {
      return (
        <CombinedDashboard
          companies={companies}
          collegeName={collegeName}
          onInspectCompany={(companyId) => {
            setSelectedAttendanceCompanyId(String(companyId));
            setActive("attendance");
          }}
        />
      );
    }
    return (
      <DashboardOverview
        companies={companies}
        stats={stats}
        onNavigate={(target) => setActive(target)}
        readOnly={readOnly}
        canManageCompanies={allowCompanyManagement}
      />
    );
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="ams-sidebar-wrapper">
        <Sidebar active={active} onSelect={setActive} onLogout={handleLogout} readOnly={readOnly} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex min-h-[56px] items-center justify-between border-b border-slate-200 bg-white/90 px-5 py-2 backdrop-blur">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              {readOnly ? "Super Admin · Organization support mode" : "College Administration Portal"}
            </p>
            <p className="text-sm font-semibold leading-tight text-slate-900">{collegeName}</p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            {readOnly ? "Back to Super Admin" : "Sign out"}
          </button>
        </header>

        {readOnly && (
          <div className="mx-5 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-900">
            <div>
              <p className="font-semibold">Super Admin support mode</p>
              <p className="text-[11px] text-indigo-700">
                {allowCompanyManagement
                  ? "Company creation, editing and status changes are enabled for this organization. Student, biometric and attendance write actions remain restricted."
                  : "You are viewing this organization's College Admin workspace in read-only mode."}
              </p>
            </div>
            <button type="button" onClick={handleLogout} className="rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
              Return to organizations
            </button>
          </div>
        )}

        <main className="flex-1 space-y-4 px-5 py-4">{renderMain()}</main>
      </div>
    </div>
  );
}
