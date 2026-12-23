import { useEffect, useId, useMemo, useState } from "react";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
import { exportTableToCsv, formatDateForFilename } from "../utils/exportUtils";

const CHART_PALETTE = [
  "#4347F8",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#06B6D4",
  "#8B5CF6",
  "#F97316",
  "#14B8A6",
  "#6366F1",
  "#84CC16",
];

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const FALLBACK_GRADIENT_CSS = `
:root {
  --in-oklab: ;
}
@supports (background: linear-gradient(in oklab, white, black)) {
  :root {
    --in-oklab: in oklab;
  }
}
.ams-hero-banner {
  background: linear-gradient(135deg var(--in-oklab), #172554, #1e1b4b, #312e81);
}
.ams-primary-btn {
  background: linear-gradient(135deg var(--in-oklab), #4347F8, #2563EB);
}
`;

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function getYesterdayIso() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function getRateBadgeStyle(rate) {
  if (rate >= 80) return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (rate >= 50) return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-rose-50 text-rose-700 ring-rose-200";
}

function getRateBarColor(rate) {
  if (rate >= 80) return "#10B981";
  if (rate >= 50) return "#F59E0B";
  return "#F43F5E";
}

export default function CombinedDashboard({
  companies: fallbackCompanies = [],
  collegeName = "Institutional",
  onInspectCompany,
}) {
  const [viewMode, setViewMode] = useState("SUMMARY");
  const [period, setPeriod] = useState("TODAY");
  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [chartType, setChartType] = useState("DISTRIBUTION");

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showWelcome, setShowWelcome] = useState(true);

  const [hoveredCompanyId, setHoveredCompanyId] = useState(null);
  const [focusedCompanyId, setFocusedCompanyId] = useState(null);
  const [hoveredTrendIndex, setHoveredTrendIndex] = useState(null);
  const [search, setSearch] = useState("");
  const [sortConfig, setSortConfig] = useState({ key: "companyName", direction: "ascending" });
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const viewSelectId = useId();
  const periodSelectId = useId();
  const dateInputId = useId();
  const searchInputId = useId();
  const tableCaptionId = useId();

  const loadCombinedDashboard = async (dateVal = selectedDate, periodVal = period) => {
    setLoading(true);
    setError("");
    try {
      const url = ADMIN_ENDPOINTS.COMBINED_ATTENDANCE(dateVal, periodVal);
      const res = await fetch(url, { headers: apiHeaders() });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || `Failed to load combined dashboard (${res.status})`);
      }
      setDashboardData(json.data);
    } catch (err) {
      setError(err.message || "Unable to load combined dashboard statistics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCombinedDashboard(selectedDate, period);
  }, [selectedDate, period]);

  const handlePeriodChange = (newPeriod) => {
    setPeriod(newPeriod);
    if (newPeriod === "YESTERDAY") {
      setSelectedDate(getYesterdayIso());
    } else if (newPeriod === "TODAY") {
      setSelectedDate(getTodayIso());
    }
  };

  const companyRows = useMemo(() => {
    if (dashboardData && Array.isArray(dashboardData.companies)) {
      return dashboardData.companies;
    }
    return fallbackCompanies.map((c) => {
      const total = c.totalStudents ?? c.interns ?? 0;
      return {
        companyId: c.id,
        companyName: c.companyName || c.name || "Unnamed Company",
        companyCode: c.companyCode || c.code || "",
        location: c.location || "",
        status: c.status || "ACTIVE",
        totalStudents: total,
        presentToday: 0,
        onTimeToday: 0,
        lateToday: 0,
        awaitingCheckoutToday: 0,
        absentToday: total,
        attendanceRate: 0,
        weeklyAverage: 0,
        monthlyAverage: 0,
        periodAttendanceRate: 0,
        isHoliday: false,
        isWeeklyOff: false,
      };
    });
  }, [dashboardData, fallbackCompanies]);

  const summary = useMemo(() => {
    if (dashboardData && dashboardData.summary) {
      return dashboardData.summary;
    }
    const totalStudents = companyRows.reduce((acc, r) => acc + (r.totalStudents || 0), 0);
    return {
      totalCompanies: companyRows.length,
      activeCompanies: companyRows.filter((r) => (r.status || "ACTIVE") === "ACTIVE").length,
      totalStudents,
      presentToday: 0,
      onTimeToday: 0,
      lateToday: 0,
      awaitingCheckoutToday: 0,
      absentToday: totalStudents,
      overallAttendanceRate: 0,
      overallMonthlyAverage: 0,
    };
  }, [dashboardData, companyRows]);

  const dailyTrends = useMemo(() => {
    if (dashboardData && Array.isArray(dashboardData.dailyTrends)) {
      return dashboardData.dailyTrends;
    }
    return [];
  }, [dashboardData]);

  // Donut slice geometry calculation
  const donutSlices = useMemo(() => {
    const totalStudents = companyRows.reduce((acc, r) => acc + (r.totalStudents || 0), 0);
    const radius = 84;
    const circumference = 2 * Math.PI * radius;
    let cumulativeFraction = 0;

    return companyRows.map((row, index) => {
      const color = CHART_PALETTE[index % CHART_PALETTE.length];
      const count = row.totalStudents || 0;
      const fraction = totalStudents > 0 ? count / totalStudents : 0;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;

      return {
        ...row,
        color,
        sharePct: totalStudents > 0 ? Math.round(fraction * 1000) / 10 : 0,
        dashLength,
        dashOffset,
        circumference,
        radius,
      };
    });
  }, [companyRows]);

  const activeDonutTarget = useMemo(() => {
    const targetId = hoveredCompanyId ?? focusedCompanyId;
    if (targetId == null) return null;
    return donutSlices.find((s) => String(s.companyId) === String(targetId)) || null;
  }, [donutSlices, hoveredCompanyId, focusedCompanyId]);

  const handleSort = (key) => {
    setSortConfig((prev) => {
      const nextDir = prev.key === key && prev.direction === "ascending" ? "descending" : "ascending";
      const labelMap = {
        companyName: "Company Name",
        totalStudents: "Total Students",
        presentToday: "Present Today",
        awaitingCheckoutToday: "Awaiting Check-Out",
        absentToday: "Absent Today",
        attendanceRate: "Attendance Rate",
        monthlyAverage: "Monthly Average",
      };
      setSortAnnouncement(`Sorted by ${labelMap[key] || key}, ${nextDir}`);
      return { key, direction: nextDir };
    });
  };

  const filteredAndSortedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = companyRows.filter((row) => {
      if (focusedCompanyId != null && String(row.companyId) !== String(focusedCompanyId)) {
        return false;
      }
      if (!q) return true;
      return (
        (row.companyName || "").toLowerCase().includes(q) ||
        (row.companyCode || "").toLowerCase().includes(q) ||
        (row.location || "").toLowerCase().includes(q)
      );
    });

    const factor = sortConfig.direction === "ascending" ? 1 : -1;
    const key = sortConfig.key;
    return [...list].sort((a, b) => {
      if (key === "companyName") {
        return factor * COLLATOR.compare(a.companyName || "", b.companyName || "");
      }
      const valA = Number(a[key] ?? 0);
      const valB = Number(b[key] ?? 0);
      return factor * (valA - valB);
    });
  }, [companyRows, search, focusedCompanyId, sortConfig]);

  const topPerformers = useMemo(() => {
    return [...companyRows]
      .filter((r) => (r.totalStudents || 0) > 0)
      .sort((a, b) => (b.attendanceRate || 0) - (a.attendanceRate || 0) || (b.presentToday || 0) - (a.presentToday || 0))
      .slice(0, 4);
  }, [companyRows]);

  const handleExportCombinedCsv = () => {
    try {
      const exportRows = filteredAndSortedRows.length > 0 ? filteredAndSortedRows : companyRows;
      if (!exportRows || exportRows.length === 0) {
        setError("No company attendance summary records available to export.");
        return;
      }

      const columns = [
        { label: "Company Name", key: "companyName" },
        { label: "Company Code", key: "companyCode" },
        { label: "Total Students", key: "totalStudents" },
        { label: "Present Today", key: "presentToday" },
        { label: "On Time", key: "onTimeToday" },
        { label: "Late", key: "lateToday" },
        { label: "Awaiting Check-Out", key: "awaitingCheckoutToday" },
        { label: "Absent Today", key: "absentToday" },
        { label: "Attendance Rate (%)", format: (v, r) => `${Number(r.attendanceRate ?? 0).toFixed(1)}%` },
        { label: "Monthly Average (%)", format: (v, r) => `${Number(r.monthlyAverage ?? 0).toFixed(1)}%` },
        { label: "Status", key: "status" },
      ];

      const filename = `AMS_Combined_Dashboard_${selectedDate || formatDateForFilename()}.csv`;
      exportTableToCsv({ filename, columns, data: exportRows });
      setNotice(`Exported ${exportRows.length} company summaries to ${filename}`);
      setError("");
      setTimeout(() => setNotice(""), 5000);
    } catch (err) {
      setError(err.message || "Failed to export combined summary.");
    }
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <span aria-hidden="true" className="ml-1 text-slate-300">↕</span>;
    }
    return (
      <span aria-hidden="true" className="ml-1 text-[#4347F8]">
        {sortConfig.direction === "ascending" ? "↑" : "↓"}
      </span>
    );
  };

  const presentSharePct =
    summary.totalStudents > 0 ? Math.round((summary.onTimeToday / summary.totalStudents) * 1000) / 10 : 0;
  const lateSharePct =
    summary.totalStudents > 0 ? Math.round((summary.lateToday / summary.totalStudents) * 1000) / 10 : 0;
  const absentSharePct =
    summary.totalStudents > 0 ? Math.max(0, Math.round((100 - presentSharePct - lateSharePct) * 10) / 10) : 0;

  return (
    <div className="space-y-6">
      <style>{FALLBACK_GRADIENT_CSS}</style>

      {/* Live region for table sort announcements */}
      <div role="status" aria-live="polite" className="sr-only">
        {sortAnnouncement}
      </div>

      {/* Welcome Banner (dismissible) */}
      {showWelcome && (
        <div className="ams-hero-banner flex items-center justify-between gap-4 rounded-2xl px-6 py-4 text-white shadow-lg shadow-indigo-950/15">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-100 ring-1 ring-white/20">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Live Analytics
            </span>
            <p className="text-sm font-medium text-white">
              Welcome to the <span className="font-bold">{collegeName}</span> Combined Dashboard!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowWelcome(false)}
            aria-label="Dismiss welcome banner"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-indigo-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Institutional Overview
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Combined Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Overview of all companies and their attendance
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCombinedCsv}
          disabled={loading || companyRows.length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          title="Export all companies attendance summary as CSV (Excel compatible)"
        >
          <svg className="h-4 w-4 text-slate-500" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Export CSV
        </button>
      </div>

      {/* Dashboard Filters Card */}
      <section aria-label="Dashboard Filters" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Dashboard Filters</h2>
          <span className="text-xs text-slate-400">
            Target Date: <span className="font-semibold text-slate-600">{selectedDate}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor={viewSelectId} className="text-xs font-semibold text-slate-600">
              View:
            </label>
            <select
              id={viewSelectId}
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none transition focus:border-[#4347F8] focus:bg-white focus:ring-4 focus:ring-[#4347F8]/15"
            >
              <option value="SUMMARY">Summary</option>
              <option value="ANALYTICS">Analytics Charts</option>
              <option value="TABLE">Company Summary Only</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor={periodSelectId} className="text-xs font-semibold text-slate-600">
              Period:
            </label>
            <select
              id={periodSelectId}
              value={period}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none transition focus:border-[#4347F8] focus:bg-white focus:ring-4 focus:ring-[#4347F8]/15"
            >
              <option value="TODAY">Today</option>
              <option value="YESTERDAY">Yesterday</option>
              <option value="WEEK">Last 7 Days</option>
              <option value="MONTH">This Month</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor={dateInputId} className="text-xs font-semibold text-slate-600">
              Date:
            </label>
            <input
              id={dateInputId}
              type="date"
              max={getTodayIso()}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none transition focus:border-[#4347F8] focus:bg-white focus:ring-4 focus:ring-[#4347F8]/15"
            />
          </div>

          <button
            type="button"
            onClick={() => loadCombinedDashboard(selectedDate, period)}
            disabled={loading}
            className="ams-primary-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[#4347F8]/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            {loading ? "Refreshing..." : "Refresh Data"}
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          ✓ {notice}
        </div>
      )}

      {/* Summary Statistics (KPI Cards) */}
      <section aria-labelledby="summary-stats-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="summary-stats-heading" className="text-sm font-semibold text-slate-900">
            Summary Statistics
          </h2>
          <span className="text-xs text-slate-400">
            Monthly College Average: <strong className="text-slate-700">{Number(summary.overallMonthlyAverage ?? 0).toFixed(1)}%</strong>
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <article className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Companies</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{summary.totalCompanies}</p>
            <p className="mt-1 text-xs text-slate-500">{summary.activeCompanies} active hosts</p>
          </article>

          <article className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Students</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{summary.totalStudents}</p>
            <p className="mt-1 text-xs text-slate-500">Enrolled interns</p>
          </article>

          <article className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4 transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Present Today</p>
            <p className="mt-2 text-3xl font-bold text-emerald-700">{summary.presentToday}</p>
            <p className="mt-1 text-xs text-emerald-700">
              {summary.onTimeToday} on time • {summary.lateToday} late
            </p>
          </article>

          <article className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">Awaiting Check-Out</p>
            <p className="mt-2 text-3xl font-bold text-indigo-700">{summary.awaitingCheckoutToday ?? 0}</p>
            <p className="mt-1 text-xs text-indigo-700">Checked in, not yet confirmed</p>
          </article>

          <article className="rounded-xl border border-rose-100 bg-rose-50/60 p-4 transition hover:-translate-y-0.5 hover:border-rose-200 hover:shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-rose-800">Absent Today</p>
            <p className="mt-2 text-3xl font-bold text-rose-700">{summary.absentToday}</p>
            <p className="mt-1 text-xs text-rose-600">Not checked in</p>
          </article>

          <article className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-900">Overall Attendance</p>
            <p className="mt-2 text-3xl font-bold text-[#4347F8]">
              {Number(summary.overallAttendanceRate ?? 0).toFixed(1)}%
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
              <div
                className="h-full rounded-full bg-[#4347F8] transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, summary.overallAttendanceRate || 0))}%` }}
              />
            </div>
          </article>
        </div>
      </section>

      {/* Interactive Statistics Graphs */}
      {viewMode !== "TABLE" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Primary Chart Card */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {chartType === "DISTRIBUTION"
                    ? "Company Distribution"
                    : chartType === "COMPARISON"
                    ? "Company Attendance Comparison"
                    : "7-Day Attendance Trend"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {chartType === "DISTRIBUTION"
                    ? "Hover slices to inspect metrics or click to filter the Company Summary"
                    : chartType === "COMPARISON"
                    ? "Present, Late, and Absent breakdown across companies"
                    : "Daily check-in volume and attendance rate over the past 7 days"}
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {[
                  { key: "DISTRIBUTION", label: "Distribution" },
                  { key: "COMPARISON", label: "Comparison Bars" },
                  { key: "TREND", label: "7-Day Trend" },
                ].map((tab) => {
                  const isActive = chartType === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setChartType(tab.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "bg-white text-[#4347F8] shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chart Body */}
            <div className="pt-5">
              {chartType === "DISTRIBUTION" && (
                <div className="grid items-center gap-6 md:grid-cols-5">
                  {/* Interactive SVG Donut */}
                  <div className="relative mx-auto flex items-center justify-center md:col-span-2">
                    <svg
                      role="img"
                      aria-label={`Company student distribution donut chart covering ${summary.totalStudents} students across ${summary.totalCompanies} companies`}
                      viewBox="0 0 220 220"
                      className="h-56 w-56 -rotate-90 drop-shadow-sm"
                    >
                      <title>Company Distribution Chart</title>
                      <circle
                        cx="110"
                        cy="110"
                        r="84"
                        fill="transparent"
                        stroke="#F1F5F9"
                        strokeWidth="26"
                      />
                      {donutSlices.map((slice) => {
                        if (slice.totalStudents <= 0) return null;
                        const isHovered = String(hoveredCompanyId) === String(slice.companyId);
                        const isFocused = String(focusedCompanyId) === String(slice.companyId);
                        const hasFilter = hoveredCompanyId != null || focusedCompanyId != null;
                        const dimmed = hasFilter && !isHovered && !isFocused;

                        return (
                          <circle
                            key={slice.companyId}
                            cx="110"
                            cy="110"
                            r={slice.radius}
                            fill="transparent"
                            stroke={slice.color}
                            strokeWidth={isHovered || isFocused ? 31 : 26}
                            strokeDasharray={`${Math.max(0, slice.dashLength - 1.5)} ${slice.circumference}`}
                            strokeDashoffset={slice.dashOffset}
                            className="cursor-pointer transition-all duration-300"
                            style={{ opacity: dimmed ? 0.3 : 1 }}
                            onMouseEnter={() => setHoveredCompanyId(slice.companyId)}
                            onMouseLeave={() => setHoveredCompanyId(null)}
                            onClick={() =>
                              setFocusedCompanyId((prev) =>
                                String(prev) === String(slice.companyId) ? null : slice.companyId
                              )
                            }
                          />
                        );
                      })}
                    </svg>

                    {/* Center Interactive Readout */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                      {activeDonutTarget ? (
                        <>
                          <span className="max-w-[115px] truncate text-xs font-bold text-slate-900">
                            {activeDonutTarget.companyName}
                          </span>
                          <span className="mt-0.5 text-2xl font-extrabold text-[#4347F8]">
                            {activeDonutTarget.totalStudents}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {activeDonutTarget.sharePct}% share • {activeDonutTarget.attendanceRate}% present
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Enrolled
                          </span>
                          <span className="text-3xl font-extrabold text-slate-900">
                            {summary.totalStudents}
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {summary.totalCompanies} companies
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Interactive Legend */}
                  <div className="md:col-span-3">
                    {companyRows.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-500">No companies available.</p>
                    ) : (
                      <ul
                        aria-label="Company distribution legend"
                        className="max-h-60 space-y-2 overflow-y-auto pr-1"
                      >
                        {donutSlices.map((slice) => {
                          const isSelected = String(focusedCompanyId) === String(slice.companyId);
                          return (
                            <li key={slice.companyId}>
                              <button
                                type="button"
                                onMouseEnter={() => setHoveredCompanyId(slice.companyId)}
                                onMouseLeave={() => setHoveredCompanyId(null)}
                                onClick={() =>
                                  setFocusedCompanyId((prev) =>
                                    String(prev) === String(slice.companyId) ? null : slice.companyId
                                  )
                                }
                                aria-pressed={isSelected}
                                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                                  isSelected
                                    ? "border-[#4347F8] bg-indigo-50/70 ring-1 ring-[#4347F8]"
                                    : "border-slate-100 bg-slate-50/60 hover:border-slate-200 hover:bg-slate-100/70"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    aria-hidden="true"
                                    className="h-3 w-3 shrink-0 rounded-full"
                                    style={{ backgroundColor: slice.color }}
                                  />
                                  <span className="truncate font-semibold text-slate-800">
                                    {slice.companyName}
                                  </span>
                                </span>
                                <span className="ml-3 flex shrink-0 items-center gap-2">
                                  <span className="font-mono font-semibold text-slate-700">
                                    {slice.totalStudents} ({slice.sharePct}%)
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${getRateBadgeStyle(
                                      slice.attendanceRate
                                    )}`}
                                  >
                                    {slice.attendanceRate}%
                                  </span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {chartType === "COMPARISON" && (
                <div className="space-y-3.5 max-h-72 overflow-y-auto pr-1">
                  {companyRows.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">No company attendance data available.</p>
                  ) : (
                    companyRows.map((row, idx) => {
                      const total = Math.max(1, row.totalStudents || 0);
                      const onTimeW = row.totalStudents > 0 ? ((row.onTimeToday || 0) / total) * 100 : 0;
                      const lateW = row.totalStudents > 0 ? ((row.lateToday || 0) / total) * 100 : 0;
                      const absentW = row.totalStudents > 0 ? Math.max(0, 100 - onTimeW - lateW) : 0;

                      return (
                        <div
                          key={row.companyId || idx}
                          className="group rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition hover:border-indigo-200 hover:bg-white"
                        >
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <button
                              type="button"
                              onClick={() => onInspectCompany && onInspectCompany(row.companyId)}
                              className="font-semibold text-slate-800 hover:text-[#4347F8] hover:underline"
                            >
                              {row.companyName}
                            </button>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500">
                              <span>
                                <strong className="text-emerald-700">{row.onTimeToday}</strong> on-time
                              </span>
                              <span>•</span>
                              <span>
                                <strong className="text-amber-600">{row.lateToday}</strong> late
                              </span>
                              <span>•</span>
                              <span>
                                <strong className="text-rose-600">{row.absentToday}</strong> absent
                              </span>
                              <span
                                className={`ml-1 rounded-full px-2 py-0.5 font-bold ring-1 ${getRateBadgeStyle(
                                  row.attendanceRate
                                )}`}
                              >
                                {row.attendanceRate}%
                              </span>
                            </div>
                          </div>
                          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
                            {row.totalStudents > 0 && (
                              <>
                                <div
                                  className="h-full bg-emerald-500 transition-all duration-500"
                                  style={{ width: `${onTimeW}%` }}
                                  title={`On Time: ${row.onTimeToday}`}
                                />
                                <div
                                  className="h-full bg-amber-400 transition-all duration-500"
                                  style={{ width: `${lateW}%` }}
                                  title={`Late: ${row.lateToday}`}
                                />
                                <div
                                  className="h-full bg-rose-400 transition-all duration-500"
                                  style={{ width: `${absentW}%` }}
                                  title={`Absent: ${row.absentToday}`}
                                />
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {chartType === "TREND" && (
                <div className="space-y-4">
                  {dailyTrends.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">No 7-day trend data available.</p>
                  ) : (
                    <>
                      <div className="flex h-52 items-end justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-4 pb-3 pt-6">
                        {dailyTrends.map((point, i) => {
                          const barHeight = Math.max(6, Math.min(100, point.rate || 0));
                          const isHovered = hoveredTrendIndex === i;
                          return (
                            <div
                              key={point.date}
                              className="relative flex h-full flex-1 flex-col items-center justify-end"
                              onMouseEnter={() => setHoveredTrendIndex(i)}
                              onMouseLeave={() => setHoveredTrendIndex(null)}
                            >
                              {isHovered && (
                                <div className="absolute -top-3 z-10 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-lg">
                                  {point.date}: {point.present} present ({point.rate}%)
                                </div>
                              )}
                              <span className="mb-1 text-[11px] font-bold text-slate-600">
                                {point.rate}%
                              </span>
                              <div className="flex w-full max-w-[38px] flex-1 items-end justify-center">
                                <div
                                  className="ams-primary-btn w-full rounded-t-lg transition-all duration-500"
                                  style={{
                                    height: `${barHeight}%`,
                                    opacity: point.rate > 0 ? 1 : 0.25,
                                  }}
                                />
                              </div>
                              <span className="mt-2 text-[11px] font-medium text-slate-500">
                                {point.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <dl className="grid grid-cols-3 gap-3 text-center text-xs">
                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <dt className="text-slate-500">7-Day Peak Rate</dt>
                          <dd className="mt-0.5 font-bold text-[#4347F8]">
                            {Math.max(...dailyTrends.map((d) => d.rate || 0)).toFixed(1)}%
                          </dd>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <dt className="text-slate-500">Total Weekly Check-Ins</dt>
                          <dd className="mt-0.5 font-bold text-emerald-700">
                            {dailyTrends.reduce((sum, d) => sum + (d.present || 0), 0)}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <dt className="text-slate-500">Total Weekly Late</dt>
                          <dd className="mt-0.5 font-bold text-amber-600">
                            {dailyTrends.reduce((sum, d) => sum + (d.late || 0), 0)}
                          </dd>
                        </div>
                      </dl>
                    </>
                  )}
                </div>
              )}
            </div>
          </article>

          {/* Secondary Card: Live Presence Breakdown & Highlights */}
          <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Institutional Attendance Health
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Proportional status distribution across {summary.totalStudents} assigned interns
              </p>

              {/* Multi-segment bar */}
              <div className="mt-4">
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200/70">
                  {summary.totalStudents > 0 && (
                    <>
                      <div
                        className="h-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${presentSharePct}%` }}
                        title={`On Time: ${presentSharePct}%`}
                      />
                      <div
                        className="h-full bg-amber-400 transition-all duration-500"
                        style={{ width: `${lateSharePct}%` }}
                        title={`Late: ${lateSharePct}%`}
                      />
                      <div
                        className="h-full bg-rose-400 transition-all duration-500"
                        style={{ width: `${absentSharePct}%` }}
                        title={`Absent: ${absentSharePct}%`}
                      />
                    </>
                  )}
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-emerald-50/70 p-2.5">
                    <dt className="flex items-center gap-1.5 font-medium text-emerald-800">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      On Time
                    </dt>
                    <dd className="mt-1 text-base font-bold text-emerald-700">
                      {summary.onTimeToday} <span className="text-xs font-medium">({presentSharePct}%)</span>
                    </dd>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 p-2.5">
                    <dt className="flex items-center gap-1.5 font-medium text-amber-800">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      Late
                    </dt>
                    <dd className="mt-1 text-base font-bold text-amber-700">
                      {summary.lateToday} <span className="text-xs font-medium">({lateSharePct}%)</span>
                    </dd>
                  </div>
                  <div className="rounded-xl bg-rose-50/70 p-2.5">
                    <dt className="flex items-center gap-1.5 font-medium text-rose-800">
                      <span className="h-2 w-2 rounded-full bg-rose-400" />
                      Absent
                    </dt>
                    <dd className="mt-1 text-base font-bold text-rose-700">
                      {summary.absentToday} <span className="text-xs font-medium">({absentSharePct}%)</span>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Quick Company Highlights */}
            <div className="mt-6 border-t border-slate-100 pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Top Participating Companies
                </h3>
                <span className="text-[11px] text-slate-400">Click to inspect roster</span>
              </div>

              {topPerformers.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No companies have enrolled interns yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {topPerformers.map((comp) => (
                    <button
                      key={comp.companyId}
                      type="button"
                      onClick={() => onInspectCompany && onInspectCompany(comp.companyId)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate text-xs font-semibold text-slate-800">{comp.companyName}</p>
                        <p className="text-[11px] text-slate-500">
                          {comp.presentToday} / {comp.totalStudents} present
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${getRateBadgeStyle(
                          comp.attendanceRate
                        )}`}
                      >
                        {comp.attendanceRate}%
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </article>
        </div>
      )}

      {/* Company Summary Table */}
      {viewMode !== "ANALYTICS" && (
        <section aria-labelledby="company-summary-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="company-summary-heading" className="text-sm font-semibold text-slate-900">
                Company Summary
              </h2>
              {focusedCompanyId != null && (
                <button
                  type="button"
                  onClick={() => setFocusedCompanyId(null)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-[#4347F8] ring-1 ring-indigo-200 hover:bg-indigo-100"
                >
                  Filtered by selected company
                  <span aria-hidden="true">✕</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor={searchInputId} className="sr-only">
                Search companies in summary table
              </label>
              <input
                id={searchInputId}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company name or code..."
                className="w-64 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#4347F8] focus:bg-white focus:ring-4 focus:ring-[#4347F8]/15"
              />
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableCaptionId}
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <caption id={tableCaptionId} className="sr-only">
                Combined attendance summary across all companies for {selectedDate}
              </caption>
              <thead className="border-b border-slate-200 bg-slate-50/75 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "companyName" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("companyName")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Company Name {renderSortIcon("companyName")}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "totalStudents" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("totalStudents")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Total Students {renderSortIcon("totalStudents")}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "presentToday" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("presentToday")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Present Today {renderSortIcon("presentToday")}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "awaitingCheckoutToday" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("awaitingCheckoutToday")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Awaiting Check-Out {renderSortIcon("awaitingCheckoutToday")}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "absentToday" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("absentToday")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Absent Today {renderSortIcon("absentToday")}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "attendanceRate" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("attendanceRate")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Attendance Rate {renderSortIcon("attendanceRate")}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortConfig.key === "monthlyAverage" ? sortConfig.direction : undefined}
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("monthlyAverage")}
                      className="flex w-full items-center px-4 py-3 text-left font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#4347F8]"
                    >
                      Monthly Average {renderSortIcon("monthlyAverage")}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && companyRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Loading company attendance summary...
                    </td>
                  </tr>
                ) : filteredAndSortedRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No companies match your current search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedRows.map((row) => {
                    const rate = Number(row.attendanceRate ?? 0);
                    const monthlyAvg = Number(row.monthlyAverage ?? 0);
                    return (
                      <tr key={row.companyId} className="transition hover:bg-slate-50/90">
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onInspectCompany && onInspectCompany(row.companyId)}
                              className="text-left font-semibold text-[#4347F8] hover:underline"
                              title={`Inspect ${row.companyName} attendance roster`}
                            >
                              {row.companyName}
                            </button>
                            {row.isHoliday && (
                              <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700 ring-1 ring-purple-200">
                                Holiday
                              </span>
                            )}
                            {!row.isHoliday && row.isWeeklyOff && (
                              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 ring-1 ring-blue-200">
                                Weekly Off
                              </span>
                            )}
                          </div>
                          {row.companyCode && (
                            <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                              {row.companyCode}{row.location ? ` • ${row.location}` : ""}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800">
                          {row.totalStudents}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                            {row.presentToday}
                          </span>
                          {row.lateToday > 0 && (
                            <span className="ml-1.5 text-[11px] font-medium text-amber-600">
                              ({row.lateToday} late)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200">
                            {row.awaitingCheckoutToday ?? 0}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                            {row.absentToday}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${Math.min(100, Math.max(0, rate))}%`,
                                  backgroundColor: getRateBarColor(rate),
                                }}
                              />
                            </div>
                            <span className="font-semibold text-slate-800">{rate.toFixed(1)}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-700">
                          {monthlyAvg.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
