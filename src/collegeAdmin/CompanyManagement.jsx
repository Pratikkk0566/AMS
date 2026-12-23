import { useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import { getSessionItem } from "../common/session";
import apiHeaders from "../common/apiHeader";
import { exportTableToCsv, formatDateForFilename } from "../utils/exportUtils";
import FindCoordinatesModal from "../components/FindCoordinatesModal";

const WEEK_DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

const EMPTY_FORM = {
  companyName: "",
  companyCode: "",
  username: "",
  password: "",
  fullAddress: "",
  location: "",
  latitude: "",
  longitude: "",
  contactPerson: "",
  contactEmail: "",
  contactNumber: "",
  checkInTime: "09:30",
  checkOutTime: "18:00",
  workingDays: ["MON", "TUE", "WED", "THU", "FRI"],
  status: "ACTIVE",
};

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15";

const STATUS_STYLE = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  INACTIVE: "bg-slate-100 text-slate-600 ring-slate-200",
};

// Weekly off days are whatever days are not working days.
const getWeeklyOffDays = (workingDays) =>
  WEEK_DAYS.filter((day) => !workingDays.includes(day));

const toTimeInput = (value, fallback) => {
  if (!value) return fallback;
  const [hours, minutes] = String(value).split(":");
  return `${String(hours || "").padStart(2, "0")}:${String(minutes || "00").padStart(2, "0")}`;
};

function DayPicker({ label, value, onChange }) {
  const toggle = (day) =>
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day]);

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-700">{label}</label>
      <div className="flex flex-wrap gap-2">
        {WEEK_DAYS.map((day) => {
          const selected = value.includes(day);
          return (
            <button
              type="button"
              key={day}
              onClick={() => toggle(day)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition ${
                selected
                  ? "bg-indigo-600 text-white ring-indigo-600"
                  : "bg-white text-slate-600 ring-slate-200 hover:ring-indigo-300"
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

async function createCompany(payload) {
  const res = await fetch(ADMIN_ENDPOINTS.COMPANIES_ADD, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data.data;
}

async function updateCompany(companyId, payload) {
  const url = ADMIN_ENDPOINTS.COMPANIES_UPDATE
    ? ADMIN_ENDPOINTS.COMPANIES_UPDATE(companyId)
    : `${ADMIN_ENDPOINTS.COMPANIES_ADD.replace(/\/add$/, "")}/${companyId}`;
  const res = await fetch(url, {
    method: "PUT",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data.data;
}

async function updateCompanyStatus(companyId, status) {
  const baseUrl = ADMIN_ENDPOINTS.COMPANIES_UPDATE
    ? ADMIN_ENDPOINTS.COMPANIES_UPDATE(companyId)
    : `${ADMIN_ENDPOINTS.COMPANIES_ADD.replace(/\/add$/, "")}/${companyId}`;
  const res = await fetch(`${baseUrl}/status`, {
    method: "PATCH",
    headers: apiHeaders(),
    body: JSON.stringify({ status }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Could not update company status (${res.status})`);
  }
  return data.data;
}

export default function CompanyManagement({
  companies,
  onCompanyAdded,
  onCompanyUpdated,
  readOnly = false,
  allowCompanyManagement = false,
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const modalContentRef = useRef(null);
  const companyNameRef = useRef(null);
  const companyCodeRef = useRef(null);
  const usernameRef = useRef(null);
  const passwordRef = useRef(null);
  const contactEmailRef = useRef(null);
  const latitudeRef = useRef(null);
  const longitudeRef = useRef(null);

  // Client-side filter over the companies already loaded.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((c) =>
      [c.name, c.companyName, c.code, c.companyCode, c.location, c.contactPerson, c.contactEmail]
        .some((v) => v && String(v).toLowerCase().includes(q))
    );
  }, [companies, search]);

  const weeklyOffDays = getWeeklyOffDays(form.workingDays);
  // Super Admin support view is read-only for the wider college workspace,
  // but explicitly permits company create/edit/status operations.
  const canManageCompanies = !readOnly || allowCompanyManagement;

  const setFormField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleCoordinatesSelected = ({ latitude, longitude, address }) => {
    setForm((prev) => ({
      ...prev,
      latitude: latitude != null ? latitude.toString() : "",
      longitude: longitude != null ? longitude.toString() : "",
      location: prev.location || (latitude && longitude ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` : prev.location),
      fullAddress: address || prev.fullAddress,
    }));
  };

  const openModal = () => {
    setError("");
    setSuccess("");
    setEditingCompany(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditModal = (c) => {
    setError("");
    setSuccess("");
    setEditingCompany(c);

    let days = ["MON", "TUE", "WED", "THU", "FRI"];
    if (c.workingDays) {
      if (Array.isArray(c.workingDays)) {
        days = c.workingDays;
      } else if (typeof c.workingDays === "string") {
        days = c.workingDays.split(",").map((d) => d.trim()).filter((d) => WEEK_DAYS.includes(d));
      }
    }

    const checkInTime = toTimeInput(c.checkInTime, "09:30");
    const checkOutTime = toTimeInput(c.checkOutTime, "18:00");

    setForm({
      companyName: c.name || c.companyName || "",
      companyCode: c.code || c.companyCode || "",
      username: c.username || "",
      password: "",
      fullAddress: c.fullAddress || "",
      location: c.location || "",
      latitude: c.latitude != null ? String(c.latitude) : "",
      longitude: c.longitude != null ? String(c.longitude) : "",
      contactPerson: c.contactPerson || "",
      contactEmail: c.contactEmail || "",
      contactNumber: c.contactNumber || "",
      checkInTime,
      checkOutTime,
      workingDays: days.length > 0 ? days : ["MON", "TUE", "WED", "THU", "FRI"],
      status: c.status || "ACTIVE",
    });

    setShowForm(true);
  };

  const closeModal = () => {
    setShowForm(false);
    setIsMapOpen(false);
    setEditingCompany(null);
    setError("");
    setForm(EMPTY_FORM);
  };

  // Close the modal with the Escape key.
  useEffect(() => {
    if (!showForm) return;
    const onKey = (e) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showForm]);

  const validate = () => {
    if (!form.companyName.trim()) return { message: "Company name is required.", ref: companyNameRef };
    if (!editingCompany) {
      if (!form.companyCode.trim()) return { message: "Company code is required.", ref: companyCodeRef };
      if (!form.username.trim()) return { message: "Username is required.", ref: usernameRef };
      if (!form.password) return { message: "Password is required.", ref: passwordRef };
    }
    if (!form.contactEmail.trim()) return { message: "Contact email is required.", ref: contactEmailRef };
    if (form.workingDays.length === 0) return { message: "Select at least one working day.", ref: null };
    if (!form.checkInTime || !form.checkOutTime) {
      return { message: "Both check-in and check-out times are required.", ref: null };
    }
    if (form.checkOutTime <= form.checkInTime) {
      return { message: "Check-out time must be later than check-in time.", ref: null };
    }

    if ((form.latitude && !form.longitude) || (!form.latitude && form.longitude)) {
      return { message: "Both latitude and longitude must be provided together.", ref: !form.latitude ? latitudeRef : longitudeRef };
    }
    if (form.latitude) {
      const lat = parseFloat(form.latitude);
      if (isNaN(lat) || lat < -90 || lat > 90) {
        return { message: "Latitude must be between -90 and 90 degrees.", ref: latitudeRef };
      }
    }
    if (form.longitude) {
      const lon = parseFloat(form.longitude);
      if (isNaN(lon) || lon < -180 || lon > 180) {
        return { message: "Longitude must be between -180 and 180 degrees.", ref: longitudeRef };
      }
    }

    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const validation = validate();
    if (validation) {
      setError(validation.message);
      // Auto-scroll modal to top so error summary is in full view
      if (modalContentRef.current) {
        modalContentRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
      // Focus the first invalid field
      if (validation.ref && validation.ref.current) {
        validation.ref.current.focus();
      }
      return;
    }

    setSubmitting(true);
    try {
      if (!getSessionItem("UserId") && !getSessionItem("AUTHTOKEN")) {
        throw new Error("Session expired. Please log in again.");
      }

      if (!editingCompany) {
        const payload = {
          companyName: form.companyName.trim(),
          companyCode: form.companyCode.trim(),
          username: form.username.trim(),
          fullAddress: (form.fullAddress || form.location || "Company Address").trim(),
          location: (form.location || form.fullAddress || "Company Location").trim(),
          latitude: form.latitude ? parseFloat(form.latitude) : null,
          longitude: form.longitude ? parseFloat(form.longitude) : null,
          password: form.password,
          contactPerson: (form.contactPerson || "Contact Person").trim(),
          contactEmail: form.contactEmail.trim(),
          contactNumber: form.contactNumber.trim(),
          checkInTime: form.checkInTime,
          checkOutTime: form.checkOutTime,
          workingDays: form.workingDays.join(","),
          weeklyOffDays: weeklyOffDays.join(","),
          status: form.status,
        };

        const data = await createCompany(payload);

        const newId = data?.id ?? 0;
        let savedCompany = data;
        if (newId && payload.status && payload.status !== "ACTIVE") {
          savedCompany = await updateCompanyStatus(newId, payload.status);
        }
        onCompanyAdded({
          companyName: payload.companyName,
          companyCode: payload.companyCode,
          username: payload.username,
          fullAddress: payload.fullAddress,
          location: payload.location,
          latitude: payload.latitude,
          longitude: payload.longitude,
          contactPerson: payload.contactPerson,
          contactEmail: payload.contactEmail,
          contactNumber: payload.contactNumber,
          checkInTime: payload.checkInTime,
          checkOutTime: payload.checkOutTime,
          workingDays: payload.workingDays,
          weeklyOffDays: payload.weeklyOffDays,
          status: savedCompany?.status || payload.status,
          id: newId,
          name: payload.companyName,
          code: payload.companyCode,
          interns: 0,
        });

        setForm(EMPTY_FORM);
        setShowForm(false);
        setSuccess(`${payload.companyName} was added.`);
      } else {
        const updatePayload = {
          companyName: form.companyName.trim(),
          checkInTime: form.checkInTime,
          checkOutTime: form.checkOutTime,
          location: (form.location || form.fullAddress || "Company Location").trim(),
          fullAddress: (form.fullAddress || form.location || "Company Address").trim(),
          latitude: form.latitude ? parseFloat(form.latitude) : null,
          longitude: form.longitude ? parseFloat(form.longitude) : null,
          contactPerson: (form.contactPerson || "Contact Person").trim(),
          contactEmail: form.contactEmail.trim(),
          contactNumber: form.contactNumber.trim(),
          workingDays: form.workingDays.join(","),
          weeklyOffDays: weeklyOffDays.join(","),
        };

        const updatedData = await updateCompany(editingCompany.id, updatePayload);
        let statusData = updatedData;
        const previousStatus = String(editingCompany.status || "ACTIVE").toUpperCase();
        const nextStatus = String(form.status || "ACTIVE").toUpperCase();
        if (previousStatus !== nextStatus) {
          statusData = await updateCompanyStatus(editingCompany.id, nextStatus);
        }
        const resolved = {
          ...editingCompany,
          ...updatedData,
          ...(statusData || {}),
          name: updatePayload.companyName,
          companyName: updatePayload.companyName,
          code: editingCompany.code || editingCompany.companyCode,
          companyCode: editingCompany.code || editingCompany.companyCode,
          location: updatePayload.location,
          fullAddress: updatePayload.fullAddress,
          latitude: updatePayload.latitude,
          longitude: updatePayload.longitude,
          contactPerson: updatePayload.contactPerson,
          contactEmail: updatePayload.contactEmail,
          contactNumber: updatePayload.contactNumber,
          checkInTime: updatePayload.checkInTime,
          checkOutTime: updatePayload.checkOutTime,
          workingDays: updatePayload.workingDays,
          weeklyOffDays: updatePayload.weeklyOffDays,
          status: statusData?.status || nextStatus,
        };

        if (typeof onCompanyUpdated === "function") {
          onCompanyUpdated(resolved);
        }

        setForm(EMPTY_FORM);
        setEditingCompany(null);
        setShowForm(false);
        setSuccess(`${updatePayload.companyName} was updated successfully.`);
      }
    } catch (err) {
      setError(err.message || (editingCompany ? "Could not update company." : "Could not add company."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCompanies = () => {
    try {
      const targetList = filtered.length > 0 ? filtered : companies;
      if (!targetList || targetList.length === 0) {
        setError("No companies available to export.");
        return;
      }

      const columns = [
        { label: "Company Name", format: (v, r) => r.name || r.companyName || "" },
        { label: "Company Code", format: (v, r) => r.code || r.companyCode || "" },
        { label: "Username", key: "username" },
        { label: "Contact Person", key: "contactPerson" },
        { label: "Contact Email", key: "contactEmail" },
        { label: "Contact Number", key: "contactNumber" },
        { label: "Location", key: "location" },
        { label: "Latitude", format: (v, r) => r.latitude ?? "" },
        { label: "Longitude", format: (v, r) => r.longitude ?? "" },
        { label: "Check-in Time", key: "checkInTime" },
        { label: "Check-out Time", key: "checkOutTime" },
        { label: "Working Days", key: "workingDays" },
        { label: "Weekly Off Days", key: "weeklyOffDays" },
        { label: "Full Address", key: "fullAddress" },
        { label: "Status", format: (v, r) => r.status || "ACTIVE" },
        { label: "Intern Count", format: (v, r) => r.interns ?? 0 },
      ];

      const filename = `AMS_Companies_${formatDateForFilename()}.csv`;
      exportTableToCsv({ filename, columns, data: targetList });
      setSuccess(`Exported ${targetList.length} companies to ${filename}`);
      setError("");
    } catch (err) {
      setError(err.message || "Failed to export companies.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Management</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Companies</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            className={`${inputClass} w-64`}
            placeholder="Search companies..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            onClick={handleExportCompanies}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title="Export companies as CSV (Excel compatible)"
          >
            <svg className="h-4 w-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export CSV
          </button>
          {canManageCompanies && (
            <button
              type="button"
              onClick={openModal}
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              + Add company
            </button>
          )}
        </div>
      </div>

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {/* Add company modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={modalContentRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-company-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="add-company-title" className="text-base font-semibold text-slate-900">
                  {editingCompany ? "Edit company" : "Add company"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingCompany
                    ? `Update details for ${editingCompany.name || editingCompany.companyName}.`
                    : "Register a company that students can be placed in."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="rounded-lg px-2 py-1 text-lg leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 grid gap-4 md:grid-cols-2">
              {error && (
                <div
                  id="add-company-error"
                  role="alert"
                  className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Company name *</label>
                <input ref={companyNameRef} className={inputClass} value={form.companyName} onChange={setFormField("companyName")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Company code {editingCompany ? "(Immutable)" : "*"}
                </label>
                <input
                  ref={companyCodeRef}
                  className={`${inputClass} ${editingCompany ? "bg-slate-100 text-slate-500 cursor-not-allowed" : ""}`}
                  value={form.companyCode}
                  onChange={setFormField("companyCode")}
                  placeholder="CMP-2026-AUR001"
                  disabled={Boolean(editingCompany)}
                  title={editingCompany ? "Company code cannot be modified." : ""}
                />
              </div>
              {!editingCompany && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Username *</label>
                    <input ref={usernameRef} className={inputClass} value={form.username} onChange={setFormField("username")} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Password *</label>
                    <input ref={passwordRef} type="password" className={inputClass} value={form.password} onChange={setFormField("password")} />
                  </div>
                </>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Contact person</label>
                <input className={inputClass} value={form.contactPerson} onChange={setFormField("contactPerson")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Contact email *</label>
                <input ref={contactEmailRef} type="email" className={inputClass} value={form.contactEmail} onChange={setFormField("contactEmail")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Contact number</label>
                <input type="tel" className={inputClass} value={form.contactNumber} onChange={setFormField("contactNumber")} />
              </div>
              <div className="md:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Location & GPS Coordinates
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsMapOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#007bff] transition hover:bg-blue-100"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span>Find Coordinates</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <input
                      className={inputClass}
                      placeholder="Area / City (e.g. Salt Lake)"
                      value={form.location}
                      onChange={setFormField("location")}
                    />
                  </div>
                  <div>
                    <input
                      ref={latitudeRef}
                      className={inputClass}
                      placeholder="Latitude (e.g. 21.1400288)"
                      value={form.latitude}
                      onChange={setFormField("latitude")}
                    />
                  </div>
                  <div>
                    <input
                      ref={longitudeRef}
                      className={inputClass}
                      placeholder="Longitude (e.g. 79.0574409)"
                      value={form.longitude}
                      onChange={setFormField("longitude")}
                    />
                  </div>
                </div>
                {form.latitude && form.longitude && (
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-emerald-700">
                    <span>Geofence center:</span>
                    <span className="font-mono font-semibold">
                      {parseFloat(form.latitude).toFixed(7)}, {parseFloat(form.longitude).toFixed(7)}
                    </span>
                    <span className="text-slate-500">(50-metre attendance geofence enabled)</span>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Check-in time *</label>
                <input
                  type="time"
                  required
                  className={inputClass}
                  value={form.checkInTime}
                  onChange={setFormField("checkInTime")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Check-out time *</label>
                <input
                  type="time"
                  required
                  className={inputClass}
                  value={form.checkOutTime}
                  onChange={setFormField("checkOutTime")}
                />
                <p className="mt-1 text-[11px] text-slate-500">Expected end of the company's workday.</p>
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                <select className={inputClass} value={form.status} onChange={setFormField("status")}>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <DayPicker
                  label="Working days"
                  value={form.workingDays}
                  onChange={(days) => setForm((f) => ({ ...f, workingDays: days }))}
                />
                <p className="mt-2 text-xs text-slate-500">
                  Weekly off: {weeklyOffDays.length ? weeklyOffDays.join(", ") : "None"}
                </p>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Full address</label>
                <textarea rows={1} className={inputClass} value={form.fullAddress} onChange={setFormField("fullAddress")} />
              </div>

              {error && (
                <div
                  id="add-company-bottom-error"
                  role="alert"
                  className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 flex items-center gap-2"
                >
                  <svg className="h-4 w-4 shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{error}</span>
                </div>
              )}

              <div className="md:col-span-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting
                    ? editingCompany
                      ? "Updating..."
                      : "Saving..."
                    : editingCompany
                    ? "Update company"
                    : "Save company"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Companies table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Companies list</h3>
          <span className="text-xs text-slate-500">{filtered.length} of {companies.length}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 pr-4 font-semibold">Company</th>
                <th className="py-3 pr-4 font-semibold">Code</th>
                <th className="py-3 pr-4 font-semibold">Location</th>
                <th className="py-3 pr-4 font-semibold">Contact</th>
                <th className="py-3 pr-4 font-semibold">Check-in</th>
                <th className="py-3 pr-4 font-semibold">Check-out</th>
                <th className="py-3 pr-4 font-semibold">Working days</th>
                <th className="py-3 pr-4 font-semibold">Status</th>
                <th className="py-3 pr-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-sm text-slate-500">
                    No companies found.
                  </td>
                </tr>
              )}
              {filtered.map((c) => (
                <tr key={c.id} className="transition hover:bg-slate-50">
                  <td className="py-3 pr-4 font-medium text-slate-900">{c.name || c.companyName}</td>
                  <td className="py-3 pr-4 text-slate-600">{c.code || c.companyCode || "—"}</td>
                  <td className="py-3 pr-4 text-slate-600">
                    <p>{c.location || "—"}</p>
                    {c.latitude != null && c.longitude != null && (
                      <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-emerald-600" title="50m GPS geofence enabled">
                        <span>{Number(c.latitude).toFixed(5)}, {Number(c.longitude).toFixed(5)}</span>
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <p className="text-slate-900">{c.contactPerson || "—"}</p>
                    <p className="text-xs text-slate-500">{c.contactEmail || ""}</p>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{c.checkInTime ? toTimeInput(c.checkInTime, "—") : "—"}</td>
                  <td className="py-3 pr-4 text-slate-600">{c.checkOutTime ? toTimeInput(c.checkOutTime, "—") : "—"}</td>
                  <td className="py-3 pr-4 text-slate-600">{c.workingDays || "—"}</td>
                  <td className="py-3 pr-4">
                    {c.status ? (
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${STATUS_STYLE[c.status]}`}>
                        {c.status}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    {canManageCompanies ? (
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
                        title={`Edit ${c.name || c.companyName}`}
                      >
                        <svg className="h-3.5 w-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        <span>Edit</span>
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Read-only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {/* Interactive Map Coordinates Modal */}
      <FindCoordinatesModal
        isOpen={isMapOpen}
        onClose={() => setIsMapOpen(false)}
        onSelectCoordinates={handleCoordinatesSelected}
        initialLatitude={form.latitude}
        initialLongitude={form.longitude}
        initialAddress={form.fullAddress || form.location}
      />
    </div>
  );
}
