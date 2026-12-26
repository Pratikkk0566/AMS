import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fetchHolidays, saveHoliday, editHoliday, deleteHoliday } from "../common/collegeAdminApi";
import { monthRange, shiftMonth, datesBetween, groupHolidays, formatHolidayDates } from "./holidayCalendar.js";

const field =
  "w-full h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs sm:text-sm text-slate-900 outline-none focus:border-indigo-500";
const compactField =
  "h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-900 outline-none focus:border-indigo-500";
const panel =
  "rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm";

const todayISO = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

export default function HolidayManagement({ companies = [], readOnly = false }) {
  const today = todayISO();
  const [form, setForm] = useState({
    startDate: today,
    endDate: today,
    name: "",
    allCompanies: true,
    companyIds: [],
  });
  const [month, setMonth] = useState(today.slice(0, 7));
  const [rows, setRows] = useState([]);
  const [todayRows, setTodayRows] = useState([]);
  const [scope, setScope] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [companyPickerOpen, setCompanyPickerOpen] = useState(false);
  const [companySearch, setCompanySearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [action, setAction] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const [hoveredDay, setHoveredDay] = useState(null);

  useEffect(() => {
    if (!action) return;
    const close = () => setAction(null);
    const outside = (e) => {
      if (!e.target.closest("[data-holiday-action]")) close();
    };
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [action]);

  useEffect(() => {
    if (!companyPickerOpen) return;
    const outside = (e) => {
      if (!e.target.closest("[data-company-picker]")) setCompanyPickerOpen(false);
    };
    const key = (e) => {
      if (e.key === "Escape") setCompanyPickerOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [companyPickerOpen]);

  useEffect(() => {
    if (!hoveredDay) return;
    const close = () => setHoveredDay(null);
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", key);
    };
  }, [hoveredDay]);

  const selection = (g) => ({
    name: g.name,
    startDate: g.startDate,
    endDate: g.endDate,
    companyId: g.companyId ?? null,
  });

  const companyName = (id) =>
    id == null
      ? "Entire college"
      : companies.find((c) => String(c.id) === String(id))?.name ||
        companies.find((c) => String(c.id) === String(id))?.companyName ||
        `Company #${id}`;

  const beginEdit = (g) => {
    setEditing(selection(g));
    setForm({
      name: g.name,
      startDate: g.startDate,
      endDate: g.endDate,
      allCompanies: g.companyId == null,
      companyIds: g.companyId == null ? [] : [String(g.companyId)],
    });
    setAction(null);
    setError("");
    setSuccess("");
    setCompanyPickerOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditing(null);
    setForm({
      name: "",
      startDate: today,
      endDate: today,
      allCompanies: true,
      companyIds: [],
    });
  };

  const remove = async (g) => {
    if (
      readOnly ||
      saving ||
      !window.confirm(
        `Delete ${g.name} (${g.startDate} to ${g.endDate}) for ${companyName(g.companyId)}?`
      )
    )
      return;
    setSaving(true);
    setAction(null);
    setError("");
    setSuccess("");
    try {
      await deleteHoliday(selection(g));
      setSuccess("Holiday deleted.");
      cancelEdit();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
      setRevision((v) => v + 1);
    }
  };

  const range = monthRange(month);
  const eligible = companies.filter(
    (c) => String(c.status).toUpperCase() !== "ARCHIVED"
  );
  const selectedIds = form.companyIds.filter((id) =>
    eligible.some((c) => String(c.id) === id)
  );
  const toggleCompany = (id, checked) =>
    setForm((old) => ({
      ...old,
      companyIds: checked
        ? [...new Set([...old.companyIds, id])]
        : old.companyIds.filter((x) => x !== id),
    }));

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setRows([]);
    setTodayRows([]);
    Promise.all([
      fetchHolidays(monthRange(month), abort.signal),
      fetchHolidays({ startDate: today, endDate: today }, abort.signal),
    ])
      .then(([data, current]) => {
        if (!abort.signal.aborted) {
          setRows(Array.isArray(data) ? data : []);
          setTodayRows(Array.isArray(current) ? current : []);
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [month, today, revision]);

  const update = (key, value) =>
    setForm((old) => ({
      ...old,
      [key]: value,
      ...(key === "startDate" && value > old.endDate ? { endDate: value } : {}),
    }));

  const submit = async (e) => {
    e.preventDefault();
    if (readOnly || saving) return;
    setError("");
    setSuccess("");
    const dates = datesBetween(form.startDate, form.endDate);
    if (!form.name.trim() || !dates.length || dates.length > 366) {
      setError("Enter a name and a valid date range of up to 366 days.");
      return;
    }

    const targets = form.allCompanies ? [""] : selectedIds;
    if (!targets.length) {
      setError("Select at least one company or all companies.");
      return;
    }

    if (editing) {
      setSaving(true);
      try {
        const payload = {
          original: {
            name: editing.name,
            startDate: editing.startDate,
            endDate: editing.endDate,
            companyId: editing.companyId ?? null,
          },
          name: form.name.trim(),
          startDate: form.startDate,
          endDate: form.endDate,
          allCompanies: form.allCompanies,
          companyIds: form.allCompanies ? [] : selectedIds.map((id) => Number(id)),
        };
        await editHoliday(payload);
        setSuccess("Holiday updated.");
        cancelEdit();
      } catch (err) {
        setError(err.message);
      } finally {
        setSaving(false);
        setMonth(form.startDate.slice(0, 7));
        setRevision((v) => v + 1);
      }
      return;
    }

    const total = dates.length * targets.length;
    setSaving(true);
    let completed = 0;
    try {
      for (const date of dates) {
        for (const companyId of targets) {
          await saveHoliday({ date, name: form.name, companyId });
          completed++;
        }
      }
      setSuccess(`${completed} holiday date/scope record(s) saved.`);
      setForm((old) => ({ ...old, name: "" }));
    } catch (err) {
      setError(
        `${completed} of ${total} date/scope records saved. ${err.message} Retry the range to complete it.`
      );
    } finally {
      setMonth(form.startDate.slice(0, 7));
      setRevision((v) => v + 1);
      setSaving(false);
    }
  };

  const visible = (list) =>
    list.filter((r) => !scope || r.companyId == null || String(r.companyId) === scope);
  const filtered = visible(rows);
  const current = visible(todayRows);
  const groups = groupHolidays(filtered);
  const days = datesBetween(range.startDate, range.endDate);
  const offset = new Date(`${range.startDate}T00:00:00Z`).getUTCDay();
  const filteredEligible = eligible.filter((c) =>
    companyName(c.id).toLowerCase().includes(companySearch.trim().toLowerCase())
  );

  const groupDayHolidays = (list) => {
    const map = new Map();
    for (const r of list) {
      const label = companyName(r.companyId);
      if (!map.has(r.name)) map.set(r.name, []);
      const companiesForName = map.get(r.name);
      if (!companiesForName.includes(label)) companiesForName.push(label);
    }
    return [...map.entries()].map(([name, names]) => ({
      name,
      companies: names,
    }));
  };

  const positionHoverCard = (clientX, clientY) => {
    const cardW = 248;
    const offsetX = 14;
    const offsetY = 14;
    const left =
      clientX + offsetX + cardW > window.innerWidth - 12
        ? Math.max(8, clientX - cardW - offsetX)
        : clientX + offsetX;
    const estH = 160;
    const top =
      clientY + offsetY + estH > window.innerHeight - 12
        ? Math.max(8, clientY - estH - offsetY)
        : clientY + offsetY;
    return { left, top };
  };

  const handleDayHover = (e, date, entries) => {
    if (!entries.length) {
      setHoveredDay(null);
      return;
    }
    const { left, top } = positionHoverCard(e.clientX, e.clientY);
    setHoveredDay({
      date,
      entries,
      left,
      top,
      dark: document.documentElement.classList.contains("dark"),
    });
  };

  return (
    <div className="ams-holidays space-y-3">
      {/* Compact Header + Inline Today Banner */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight text-slate-900">
            Holiday Management
          </h1>
          <p className="text-xs text-slate-500">
            {readOnly
              ? "View college and company holidays."
              : "Manage college and company holidays."}
          </p>
        </div>

        {!loading && current.length > 0 && (
          <div className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
            <span className="font-semibold">Today:</span>
            <span className="truncate">
              {current
                .map((r) => `${r.name} (${companyName(r.companyId)})`)
                .join(" · ")}
            </span>
          </div>
        )}
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
        >
          {success}
        </p>
      )}

      {/* Compact Single-Row Add / Edit Form */}
      {!readOnly && (
        <form onSubmit={submit} className={`${panel} space-y-2.5`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {editing ? "Edit holiday" : "Add holiday"}
            </h2>
            <p className="text-[11px] text-slate-500">
              Inclusive dates · existing date/scope updates its name
            </p>
          </div>

          <fieldset
            disabled={saving}
            className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1.5fr)_140px_140px_minmax(170px,1.15fr)_auto] lg:items-end"
          >
            <label className="block text-[11px] font-medium text-slate-600">
              <span className="mb-1 block">Holiday name</span>
              <input
                required
                maxLength={150}
                className={field}
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="e.g. Diwali"
              />
            </label>

            <label className="block text-[11px] font-medium text-slate-600">
              <span className="mb-1 block">Start date</span>
              <input
                required
                type="date"
                className={field}
                value={form.startDate}
                onChange={(e) => update("startDate", e.target.value)}
              />
            </label>

            <label className="block text-[11px] font-medium text-slate-600">
              <span className="mb-1 block">End date</span>
              <input
                required
                type="date"
                min={form.startDate}
                className={field}
                value={form.endDate}
                onChange={(e) => update("endDate", e.target.value)}
              />
            </label>

            {/* Floating Company Picker (never pushes calendar down) */}
            <div className="relative" data-company-picker>
              <span className="mb-1 block text-[11px] font-medium text-slate-600">
                Applies to
              </span>
              <button
                type="button"
                aria-expanded={companyPickerOpen}
                aria-controls="holiday-company-picker"
                className={`${field} flex items-center justify-between gap-2 text-left`}
                onClick={() => {
                  setCompanyPickerOpen((v) => !v);
                  setCompanySearch("");
                }}
              >
                <span className="truncate">
                  {form.allCompanies
                    ? "All companies"
                    : selectedIds.length
                      ? `${selectedIds.length} selected`
                      : "Select companies"}
                </span>
                <span aria-hidden="true" className="shrink-0 text-slate-400">
                  {companyPickerOpen ? "▴" : "▾"}
                </span>
              </button>

              {companyPickerOpen && (
                <div
                  id="holiday-company-picker"
                  className="absolute right-0 z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setCompanyPickerOpen(false);
                    }
                  }}
                >
                  <input
                    type="search"
                    aria-label="Search companies"
                    placeholder="Search companies..."
                    className={`${compactField} w-full`}
                    value={companySearch}
                    onChange={(e) => setCompanySearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                  />

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0 accent-indigo-600"
                      checked={form.allCompanies}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm((old) => ({
                          ...old,
                          allCompanies: checked,
                          companyIds: [],
                        }));
                      }}
                    />
                    All companies (Entire org)
                  </label>

                  <div className="max-h-44 space-y-1 overflow-y-auto overscroll-contain border-t border-slate-100 pt-1.5">
                    {filteredEligible.map((c) => (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 accent-indigo-600"
                          checked={
                            form.allCompanies || selectedIds.includes(String(c.id))
                          }
                          onChange={(e) => {
                            const checked = e.target.checked;
                            const id = String(c.id);
                            if (form.allCompanies) {
                              setForm((old) => ({
                                ...old,
                                allCompanies: false,
                                companyIds: eligible
                                  .map((x) => String(x.id))
                                  .filter((x) => x !== id),
                              }));
                            } else {
                              toggleCompany(id, checked);
                            }
                          }}
                        />
                        <span className="truncate">{companyName(c.id)}</span>
                      </label>
                    ))}
                    {!filteredEligible.length && (
                      <p className="px-2 py-1 text-xs text-slate-500">
                        No matching companies.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <p className="text-[11px] text-slate-500">
                      {form.allCompanies
                        ? "Entire organization"
                        : `${selectedIds.length} of ${eligible.length} selected`}
                    </p>
                    <button
                      type="button"
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white"
                      onClick={() => setCompanyPickerOpen(false)}
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-1">
              <button
                disabled={saving || (!form.allCompanies && !selectedIds.length)}
                className="h-9 flex-1 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white disabled:opacity-50 lg:flex-none"
              >
                {saving ? "Saving…" : editing ? "Update" : "Save"}
              </button>
              {editing && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={cancelEdit}
                  className="h-9 whitespace-nowrap rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </fieldset>
        </form>
      )}

      {/* Side-by-Side Workspace: Calendar (left) + Saved Holidays (right) */}
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        {/* Compact Calendar */}
        <section className={`${panel} space-y-2.5 p-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Calendar</h2>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="ams-month-controls flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm text-slate-600 hover:bg-slate-50"
                  onClick={() => setMonth(shiftMonth(month, -1))}
                >
                  ‹
                </button>
                <input
                  aria-label="Calendar month"
                  type="month"
                  className={`${compactField} w-[138px]`}
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) setMonth(e.target.value);
                  }}
                />
                <button
                  type="button"
                  aria-label="Next month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm text-slate-600 hover:bg-slate-50"
                  onClick={() => setMonth(shiftMonth(month, 1))}
                >
                  ›
                </button>
                <button
                  type="button"
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  onClick={() => setMonth(today.slice(0, 7))}
                >
                  Today
                </button>
              </div>

              <select
                aria-label="Filter by scope"
                className={`${compactField} max-w-[155px]`}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                <option value="">All scopes</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {companyName(c.id)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <p role="status" className="py-8 text-center text-xs text-slate-500">
              Loading holidays…
            </p>
          ) : (
            <div className="overflow-x-auto">
              <div className="ams-holiday-grid grid min-w-[420px] grid-cols-7 gap-1">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div
                    key={d}
                    className="py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    {d}
                  </div>
                ))}
                {Array.from({ length: offset }, (_, i) => (
                  <div key={`blank-${i}`} />
                ))}
                {days.map((date) => {
                  const holidays = filtered.filter((r) => r.date === date);
                  const entries = holidays.length ? groupDayHolidays(holidays) : [];
                  const weekend = [0, 6].includes(
                    new Date(`${date}T00:00:00Z`).getUTCDay()
                  );
                  return (
                    <div
                      key={date}
                      onMouseEnter={
                        entries.length
                          ? (e) => handleDayHover(e, date, entries)
                          : undefined
                      }
                      onMouseMove={
                        entries.length
                          ? (e) => handleDayHover(e, date, entries)
                          : undefined
                      }
                      onMouseLeave={
                        entries.length ? () => setHoveredDay(null) : undefined
                      }
                      className={`ams-holiday-day min-h-[58px] rounded-lg border p-1.5 text-xs transition-colors ${
                        holidays.length
                          ? "cursor-default border-amber-300 bg-amber-50 hover:border-amber-400"
                          : weekend
                            ? "border-slate-100 bg-slate-50"
                            : "border-slate-200 bg-white"
                      } ${date === today ? "ring-2 ring-indigo-500" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold leading-none text-slate-900">
                          {Number(date.slice(-2))}
                        </span>
                        {holidays.length > 0 && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                            aria-label="Holiday"
                          />
                        )}
                      </div>
                      {entries.length > 0 && (
                        <div className="mt-1 space-y-0.5">
                          {entries.slice(0, 2).map((entry) => (
                            <div
                              key={entry.name}
                              className="flex items-center justify-between gap-1 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium leading-tight text-amber-800"
                            >
                              <span className="truncate">{entry.name}</span>
                              {entry.companies.length > 1 && (
                                <span className="shrink-0 text-[9px] font-semibold opacity-80">
                                  ×{entry.companies.length}
                                </span>
                              )}
                            </div>
                          ))}
                          {entries.length > 2 && (
                            <div className="text-[10px] font-medium text-amber-700">
                              +{entries.length - 2} more
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Compact Saved Holidays List */}
        <section className={`${panel} space-y-2 p-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Saved holidays
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {groups.length}
              </span>
            </div>
            <span className="text-[11px] text-slate-500">This month</span>
          </div>

          <div className="max-h-[430px] overflow-x-auto overflow-y-auto rounded-lg border border-slate-100">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-2.5 py-2">Holiday</th>
                  <th className="px-2 py-2">Applies to</th>
                  {!readOnly && <th className="w-10 px-2 py-2 text-right" aria-label="Actions" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groups.map((g) => {
                  const key = JSON.stringify(selection(g));
                  const dateRangeTitle =
                    g.endDate !== g.startDate
                      ? `${g.startDate} → ${g.endDate}`
                      : g.startDate;
                  return (
                    <tr key={JSON.stringify([g.name, g.companyId, g.startDate])}>
                      <td className="px-2.5 py-2">
                        <div className="font-medium leading-snug text-slate-900">
                          {g.name}
                        </div>
                        <div
                          className="mt-0.5 text-[11px] tabular-nums text-slate-500"
                          title={dateRangeTitle}
                        >
                          {formatHolidayDates(g.startDate, g.endDate)}
                        </div>
                      </td>
                      <td
                        className="max-w-[140px] truncate px-2 py-2 text-slate-600"
                        title={companyName(g.companyId)}
                      >
                        {companyName(g.companyId)}
                      </td>
                      {!readOnly && (
                        <td className="px-2 py-2">
                          <div className="flex justify-end" data-holiday-action>
                            <button
                              type="button"
                              disabled={saving}
                              aria-label={`Actions for ${g.name}`}
                              aria-haspopup="true"
                              aria-expanded={action === key}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-500"
                              onClick={(e) => {
                                const r = e.currentTarget.getBoundingClientRect();
                                setMenuPosition({
                                  left: Math.max(
                                    8,
                                    Math.min(r.right - 168, window.innerWidth - 176)
                                  ),
                                  top:
                                    r.bottom + 98 > window.innerHeight
                                      ? Math.max(8, r.top - 98)
                                      : r.bottom + 4,
                                  dark: document.documentElement.classList.contains(
                                    "dark"
                                  ),
                                });
                                setAction((old) => (old === key ? null : key));
                              }}
                            >
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                                aria-hidden="true"
                              >
                                <circle cx="5" cy="12" r="2" />
                                <circle cx="12" cy="12" r="2" />
                                <circle cx="19" cy="12" r="2" />
                              </svg>
                            </button>
                            {action === key &&
                              menuPosition &&
                              createPortal(
                                <div
                                  data-holiday-action
                                  style={{
                                    position: "fixed",
                                    left: menuPosition.left,
                                    top: menuPosition.top,
                                    width: 168,
                                    zIndex: 10000,
                                    background: menuPosition.dark
                                      ? "#172235"
                                      : "#ffffff",
                                    color: menuPosition.dark
                                      ? "#e2e8f0"
                                      : "#334155",
                                    border: `1px solid ${
                                      menuPosition.dark ? "#475569" : "#e2e8f0"
                                    }`,
                                    boxShadow: "0 8px 24px #0003",
                                    borderRadius: 10,
                                    padding: 4,
                                  }}
                                >
                                  <button
                                    type="button"
                                    disabled={saving}
                                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium hover:bg-indigo-500/10 focus-visible:ring-2 focus-visible:ring-indigo-500"
                                    onClick={() => beginEdit(g)}
                                  >
                                    <svg
                                      width="14"
                                      height="14"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      aria-hidden="true"
                                    >
                                      <path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15z" />
                                    </svg>
                                    Edit holiday
                                  </button>
                                  <div
                                    style={{
                                      height: 1,
                                      background: "currentColor",
                                      opacity: 0.12,
                                      margin: "2px 4px",
                                    }}
                                  />
                                  <button
                                    type="button"
                                    disabled={saving}
                                    style={{
                                      color: menuPosition.dark
                                        ? "#fda4af"
                                        : "#be123c",
                                    }}
                                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium hover:bg-rose-500/10 focus-visible:ring-2 focus-visible:ring-rose-500"
                                    onClick={() => {
                                      setAction(null);
                                      remove(g);
                                    }}
                                  >
                                    <svg
                                      width="14"
                                      height="14"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      aria-hidden="true"
                                    >
                                      <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
                                    </svg>
                                    Delete holiday
                                  </button>
                                </div>,
                                document.body
                              )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {!groups.length && (
                  <tr>
                    <td
                      colSpan={readOnly ? 2 : 3}
                      className="px-3 py-8 text-center text-xs text-slate-500"
                    >
                      {loading ? "Loading…" : "No holidays this month."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Actions apply to the displayed date range and company only.
          </p>
        </section>
      </div>

      {/* Floating day-hover popover showing holiday names & affected companies */}
      {hoveredDay &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: "fixed",
              left: hoveredDay.left,
              top: hoveredDay.top,
              width: 248,
              maxWidth: "calc(100vw - 16px)",
              zIndex: 10001,
              pointerEvents: "none",
              background: hoveredDay.dark ? "#172235" : "#ffffff",
              color: hoveredDay.dark ? "#e2e8f0" : "#0f172a",
              border: `1px solid ${hoveredDay.dark ? "#334155" : "#e2e8f0"}`,
              boxShadow: hoveredDay.dark
                ? "0 12px 28px rgba(0,0,0,0.45)"
                : "0 12px 28px rgba(15,23,42,0.14)",
              borderRadius: 12,
              padding: "9px 11px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                paddingBottom: 6,
                marginBottom: 6,
                borderBottom: `1px solid ${hoveredDay.dark ? "#2b3a50" : "#f1f5f9"}`,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                {formatHolidayDates(hoveredDay.date, hoveredDay.date)}
                <span
                  style={{
                    marginLeft: 5,
                    fontWeight: 500,
                    fontSize: 11,
                    color: hoveredDay.dark ? "#94a3b8" : "#64748b",
                  }}
                >
                  {hoveredDay.date.slice(0, 4)}
                </span>
              </span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: hoveredDay.dark ? "#fcd34d" : "#92400e",
                  background: hoveredDay.dark ? "#3d3020" : "#fef3c7",
                  padding: "1px 6px",
                  borderRadius: 999,
                }}
              >
                {hoveredDay.entries.length}{" "}
                {hoveredDay.entries.length === 1 ? "holiday" : "holidays"}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {hoveredDay.entries.map((entry) => (
                <div key={entry.name}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1.25,
                      color: hoveredDay.dark ? "#f8fafc" : "#0f172a",
                    }}
                  >
                    {entry.name}
                  </div>
                  <div
                    style={{
                      marginTop: 3,
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 4,
                    }}
                  >
                    {entry.companies.map((label) => (
                      <span
                        key={label}
                        style={{
                          fontSize: 10,
                          fontWeight: 500,
                          lineHeight: 1.3,
                          padding: "2px 6px",
                          borderRadius: 6,
                          background: hoveredDay.dark ? "#202b49" : "#f1f5f9",
                          color: hoveredDay.dark ? "#c7d2fe" : "#334155",
                          wordBreak: "break-word",
                        }}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
