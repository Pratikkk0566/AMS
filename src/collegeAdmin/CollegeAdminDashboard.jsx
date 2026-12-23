import { useEffect, useMemo, useState } from "react";
import { clearSession, getSessionItem } from "../common/session";
import Sidebar from "./Sidebar";
import CompanyManagement from "./CompanyManagement";
import StudentManagement from "./StudentManagement";
import AttendanceMonitoring from "./AttendanceMonitoring";
import CombinedDashboard from "./CombinedDashboard";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";

function Card({ title, subtitle, children, className = "" }) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
      {title && <h3 className="text-sm font-semibold text-slate-900">{title}</h3>}
      {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      <div className={title || subtitle ? "mt-4" : ""}>{children}</div>
    </div>
  );
}

function StatCard({ label, value, sub, tone = "text-slate-900" }) {
  return (
    <div className="ams-stat rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function DashboardOverview({ companies, stats, onNavigate, readOnly = false, canManageCompanies = false }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Overview</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Institutional Dashboard</h1>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onNavigate("companies")}
            className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:shadow-xl"
          >
            {canManageCompanies ? "Manage Companies" : readOnly ? "View Companies" : "+ Add Company"}
          </button>
          <button
            type="button"
            onClick={() => onNavigate("students")}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600"
          >
            {readOnly ? "View Students" : "Manage Students"}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Partner Companies" value={stats.companies} sub="Active internship hosts" />
        <StatCard label="Enrolled Students" value={stats.totalStudents} sub="Mapped to companies" />
        <StatCard label="Active Status" value={stats.activeCompanies} tone="text-emerald-600" sub="Operational companies" />
        <StatCard label="Attendance Engine" value="LIVE" tone="text-indigo-600" sub="Asia/Kolkata (IST)" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Partner Companies" subtitle="Active institutional affiliations" className="lg:col-span-2">
          {companies.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <p className="font-medium text-slate-700">No partner companies onboarded yet.</p>
              <p className="mt-1 text-xs text-slate-500">{readOnly ? "No partner companies have been registered by this organization." : 'Click "+ Add Company" to register your first partner industry.'}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {companies.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-none">
                  <div>
                    <p className="font-semibold text-slate-800">{c.name || c.companyName}</p>
                    <p className="text-xs text-slate-500">{c.code || c.companyCode || "Code: " + c.id} • {c.location || "On-site"}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      {c.status || "ACTIVE"}
                    </span>
                    <p className="mt-1 text-xs text-slate-500">Work: {c.workingDays || "Mon - Fri"}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Quick Management" subtitle="Administrative Shortcuts">
          <div className="space-y-3 pt-2">
            <button
              onClick={() => onNavigate("companies")}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 transition text-left"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">Company Management</p>
                <p className="text-xs text-slate-500">{canManageCompanies ? "Create and update company records" : readOnly ? "Review registered companies and working days" : "Register companies and working days"}</p>
              </div>
              <span className="text-indigo-600 font-bold">→</span>
            </button>
            <button
              onClick={() => onNavigate("students")}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 transition text-left"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">Student Directory</p>
                <p className="text-xs text-slate-500">{readOnly ? "Review student records and credentials status" : "Enroll students and issue credentials"}</p>
              </div>
              <span className="text-indigo-600 font-bold">→</span>
            </button>
            <button
              onClick={() => onNavigate("attendance")}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 transition text-left"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">Attendance Roster</p>
                <p className="text-xs text-slate-500">Monitor daily student presence</p>
              </div>
              <span className="text-indigo-600 font-bold">→</span>
            </button>
          </div>
        </Card>
      </div>

      <Card title="Today's Attendance Stream" subtitle="Live student presence verification">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 pr-4 font-semibold">Student Name</th>
                <th className="py-3 pr-4 font-semibold">Company</th>
                <th className="py-3 pr-4 font-semibold">Status</th>
                <th className="py-3 pr-4 font-semibold">Verification Channel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td colSpan={4} className="py-8 text-center text-sm text-slate-500 space-y-1">
                  <p className="font-medium text-slate-700">Attendance Stream Active</p>
                  <p className="text-xs text-slate-500">Real-time attendance events logged via the Student Portal are verified and recorded under the Attendance tab.</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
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

  const renderMain = () => {
    if (active === "dashboard") {
      return (
        <DashboardOverview
          companies={companies}
          stats={stats}
          onNavigate={(target) => setActive(target)}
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
        />
      );
    }
    if (active === "students") {
      return <StudentManagement companies={companies} readOnly={readOnly} />;
    }
    if (active === "attendance" || active === "records" || active === "history") {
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
      <Sidebar active={active} onSelect={setActive} onLogout={handleLogout} readOnly={readOnly} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 px-8 py-4 backdrop-blur flex justify-between items-center">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {readOnly ? "Super Admin · Organization support mode" : "College Administration Portal"}
            </p>
            <p className="text-sm font-semibold text-slate-900">{collegeName}</p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            {readOnly ? "Back to Super Admin" : "Sign out"}
          </button>
        </header>

        {readOnly && (
          <div className="mx-8 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
            <div>
              <p className="font-semibold">Super Admin support mode</p>
              <p className="text-xs text-indigo-700">
                {allowCompanyManagement
                  ? "Company creation, editing and status changes are enabled for this organization. Student, biometric and attendance write actions remain restricted."
                  : "You are viewing this organization's College Admin workspace in read-only mode."}
              </p>
            </div>
            <button type="button" onClick={handleLogout} className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
              Return to organizations
            </button>
          </div>
        )}

        <main className="flex-1 space-y-6 px-8 py-8">{renderMain()}</main>
      </div>
    </div>
  );
}
