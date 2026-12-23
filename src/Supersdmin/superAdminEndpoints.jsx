import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
// import { SUPER_ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import { clearSession } from "../common/session";
import { SUPER_ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\-\s]{7,15}$/;
const ORGANIZATION_ID_RE = /^[a-z][a-z0-9_]{2,39}$/;
const ADMIN_USER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$/;

const EMPTY_FORM = {
  name: "",
  organizationId: "",
  type: "COLLEGE",
  email: "",
  contactNumber: "",
  status: "ACTIVE",
  address: "",
  adminFullName: "",
  adminUsername: "",
  adminEmail: "",
  adminContactNumber: "",
  adminPassword: "",
};

async function copyTextToClipboard(value) {
  const text = String(value ?? "");
  if (!text) {
    throw new Error("There is no credential available to copy.");
  }

  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback for browsers where the Clipboard API is unavailable.
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  textarea.select();

  try {
    if (!document.execCommand("copy")) {
      throw new Error("Clipboard access was blocked by the browser.");
    }
  } finally {
    document.body.removeChild(textarea);
  }
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15";


function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = "Required";
  if (!form.organizationId.trim()) errors.organizationId = "Required";
  else if (!ORGANIZATION_ID_RE.test(form.organizationId.trim()))
    errors.organizationId = "Use 3–40 lowercase letters, numbers or underscores; start with a letter.";
  if (!EMAIL_RE.test(form.email)) errors.email = "Enter a valid email";
  if (!PHONE_RE.test(form.contactNumber)) errors.contactNumber = "Enter a valid number";
  if (!form.address.trim()) errors.address = "Required";
  if (!form.adminFullName.trim()) errors.adminFullName = "Required";
  if (!form.adminUsername.trim()) errors.adminUsername = "Required";
  else if (!ADMIN_USER_ID_RE.test(form.adminUsername.trim()))
    errors.adminUsername = "Use 3–40 letters, numbers, dots, hyphens or underscores; start with a letter or number.";
  if (!EMAIL_RE.test(form.adminEmail)) errors.adminEmail = "Enter a valid email";
  if (form.adminContactNumber && !PHONE_RE.test(form.adminContactNumber))
    errors.adminContactNumber = "Enter a valid number";
  // if (form.adminPassword.length < 8) errors.adminPassword = "At least 8 characters";
  return errors;
}

function Field({ label, error, required, children }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

function StatCard({ label, value, tone }) {
  return (
    <div className="ams-stat rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [organizationIdAvailability, setOrganizationIdAvailability] = useState({ status: "idle", message: "" });
  const [adminUserIdAvailability, setAdminUserIdAvailability] = useState({ status: "idle", message: "" });
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState("");
  const [togglingId, setTogglingId] = useState(null);

  const [credentials, setCredentials] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState("");
  const [actionOrganization, setActionOrganization] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const handleCopyValue = async (label, value) => {
    try {
      await copyTextToClipboard(value);
      setCopyFeedback(`${label} copied to clipboard.`);
    } catch (error) {
      setCopyFeedback(error?.message || `Could not copy ${label.toLowerCase()}.`);
    }
  };

  const handleCopyCredentials = async () => {
    if (!credentials?.adminUsername || !credentials?.temporaryPassword) {
      setCopyFeedback("The temporary password was not returned. Check the administrator email.");
      return;
    }

    const content = [
      `Admin User ID: ${credentials.adminUsername}`,
      `Temporary Password: ${credentials.temporaryPassword}`,
    ].join("\\n");

    await handleCopyValue("Admin credentials", content);
  };

  const handleViewOrganization = (org) => {
    const organizationId = org.collegeId || org.id;
    if (!organizationId || org.status !== "ACTIVE") return;
    navigate(`/admin/organizations/${encodeURIComponent(organizationId)}/view`, {
      state: { organizationName: org.organizationName || org.collegeName || organizationId },
    });
  };

  const loadOrganizations = async () => {
    setLoading(true);
    setPageError("");
    try {
      const res = await fetch(SUPER_ADMIN_ENDPOINTS.LIST_ORGANIZATIONS, {
        headers: apiHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Failed to load Organizations.");
      }
      setOrganizations(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      setPageError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const fetchOrgs = async () => {
      try {
        const res = await fetch(SUPER_ADMIN_ENDPOINTS.LIST_ORGANIZATIONS, {
          headers: apiHeaders(),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) {
          throw new Error(json.message || "Failed to load Organizations.");
        }
        if (!ignore) {
          setOrganizations(Array.isArray(json.data) ? json.data : []);
        }
      } catch (err) {
        if (!ignore) {
          setPageError(err.message);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchOrgs();
    return () => {
      ignore = true;
    };
  }, []);

  const stats = useMemo(() => {
    const active = organizations.filter((o) => o.status === "ACTIVE").length;
     const colleges = organizations.filter((o) => o.organizationType === "COLLEGE").length;
    return { total: organizations.length, active, colleges };
  }, [organizations]);

  const updateField = (key, value) => {
    const nextValue = key === "organizationId"
      ? String(value).toLowerCase().replace(/\s+/g, "_")
      : value;
    setForm((f) => ({ ...f, [key]: nextValue }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
    if (key === "organizationId") {
      setOrganizationIdAvailability({ status: "idle", message: "" });
    }
    if (key === "adminUsername") {
      setAdminUserIdAvailability({ status: "idle", message: "" });
    }
  };

  const checkOrganizationIdAvailability = async () => {
    const organizationId = form.organizationId.trim().toLowerCase();
    if (!ORGANIZATION_ID_RE.test(organizationId)) return;

    setOrganizationIdAvailability({ status: "checking", message: "Checking availability…" });
    try {
      const res = await fetch(
        SUPER_ADMIN_ENDPOINTS.CHECK_ORGANIZATION_ID(organizationId),
        { headers: apiHeaders() }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Could not check organization ID availability.");
      }
      const available = Boolean(json.data?.available);
      setOrganizationIdAvailability({
        status: available ? "available" : "taken",
        message: available
          ? `“${organizationId}” is available.`
          : `“${organizationId}” is already in use or the database name already exists.`,
      });
    } catch (err) {
      setOrganizationIdAvailability({ status: "error", message: err.message || "Availability could not be checked. The server will validate it during creation." });
    }
  };

  const checkAdminUserIdAvailability = async () => {
    const adminUserId = form.adminUsername.trim();
    if (!ADMIN_USER_ID_RE.test(adminUserId)) return;

    setAdminUserIdAvailability({ status: "checking", message: "Checking availability…" });
    try {
      const res = await fetch(
        SUPER_ADMIN_ENDPOINTS.CHECK_ADMIN_USER_ID(adminUserId),
        { headers: apiHeaders() }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Could not check Admin User ID availability.");
      }
      const available = Boolean(json.data?.available);
      setAdminUserIdAvailability({
        status: available ? "available" : "taken",
        message: available
          ? `“${adminUserId}” is available.`
          : `“${adminUserId}” is already assigned to another account.`,
      });
    } catch (err) {
      setAdminUserIdAvailability({
        status: "error",
        message: err.message || "Availability could not be checked. The server will validate it during creation.",
      });
    }
  };

  const openModal = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setOrganizationIdAvailability({ status: "idle", message: "" });
    setAdminUserIdAvailability({ status: "idle", message: "" });
    setSubmitError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (!submitting) setShowModal(false);
  };

  const handleToggleStatus = async (org) => {
    const orgId = org.collegeId || org.id;
    if (!orgId) return;
    const nextStatus = org.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const confirmMsg = `Are you sure you want to change status of "${org.organizationName || org.collegeName || orgId}" to ${nextStatus}?`;
    if (!window.confirm(confirmMsg)) return;

    setTogglingId(orgId);
    setPageError("");
    try {
      const res = await fetch(SUPER_ADMIN_ENDPOINTS.UPDATE_ORGANIZATION_STATUS(orgId), {
        method: "PUT",
        headers: apiHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Failed to update organization status.");
      }
      setToast(`Organization ${orgId} status updated to ${nextStatus}.`);
      setTimeout(() => setToast(""), 3000);
      await loadOrganizations();
    } catch (err) {
      setPageError(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteOrganization = async () => {
    if (!deleteTarget) return;

    const organizationId = deleteTarget.collegeId || deleteTarget.id;
    const requiredCode = deleteTarget.collegeCode || deleteTarget.collegeId;
    if (!organizationId || !requiredCode) {
      setDeleteError("The organization ID or confirmation code is missing. Refresh the list and try again.");
      return;
    }
    if (deleteTarget.status !== "SUSPENDED") {
      setDeleteError("Suspend this organization before permanently deleting it.");
      return;
    }
    if (deleteConfirmation.trim().toUpperCase() !== String(requiredCode).trim().toUpperCase()) {
      setDeleteError("The organization code does not match.");
      return;
    }

    setDeletingId(organizationId);
    setDeleteError("");
    setPageError("");
    try {
      const res = await fetch(SUPER_ADMIN_ENDPOINTS.DELETE_ORGANIZATION(organizationId), {
        method: "DELETE",
        headers: apiHeaders(),
        body: JSON.stringify({ confirmationCode: deleteConfirmation.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Failed to delete organization.");
      }

      setDeleteTarget(null);
      setDeleteConfirmation("");
      setToast(`Organization ${requiredCode} and its tenant database were permanently deleted.`);
      setTimeout(() => setToast(""), 5000);
      await loadOrganizations();
    } catch (err) {
      setDeleteError(err.message || "Failed to delete organization.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch(SUPER_ADMIN_ENDPOINTS.REGISTER_ORGANIZATION, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          organizationId: form.organizationId.trim().toLowerCase(),
          organizationName: form.name.trim(),
          organizationType: form.type,
          email: form.email.trim(),
          contactNumber: form.contactNumber.trim(),
          status: form.status,
          address: form.address.trim(),
          logoUrl: null,
          adminFullName: form.adminFullName.trim(),
          adminUsername: form.adminUsername.trim(),
          adminEmail: form.adminEmail.trim(),
          adminContactNumber: form.adminContactNumber.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Could not create Organization.");
      }
      setShowModal(false);
      setToast(
        json.data?.credentialEmailStatus === "SENT"
          ? `Organization created. Login credentials emailed to ${json.data?.adminEmail || form.adminEmail}.`
          : "Organization created, but the credential email was not sent. Check the email status below."
      );
      setTimeout(() => setToast(""), 3000);
      setCopyFeedback("");
      setCredentials(json.data);
      loadOrganizations();
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearSession();
    window.location.replace("/login");
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/ams_logo.png"
              alt="AMS Official Logo"
              className="h-9 w-9 object-contain drop-shadow-sm"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">Super Admin</p>
              <p className="text-xs text-slate-500">Academy Management System</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        {toast && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {toast}
          </div>
        )}

        {/* Heading + action */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Organizations</h1>
            <p className="mt-1 text-sm text-slate-500">Create Organizations and their first admin account.</p>
          </div>
          <button
            onClick={openModal}
            className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:shadow-xl"
          >
            + Add Organization
          </button>
        </div>

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Total Organizations" value={stats.total} tone="text-slate-900" />
          <StatCard label="Active" value={stats.active} tone="text-emerald-600" />
           <StatCard label="Colleges" value={stats.colleges} tone="text-indigo-600" />
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {pageError && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {pageError}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Organization</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Contact</th>
                  <th className="px-5 py-3 font-semibold">Admin</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading...</td>
                  </tr>
                )}
                {!loading && organizations.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      No Organizations yet. Click "Add Organization" to create one.
                    </td>
                  </tr>
                )}
                {!loading &&
                  organizations.map((org, idx) => (
                    <tr key={org.id || org.collegeId || org.collegeCode || idx} className="transition hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{org.organizationName || org.collegeName}</p>
                        <p className="text-xs text-slate-500">Organization ID: {org.collegeId}</p>
                        {org.collegeCode && <p className="text-xs text-slate-400">Organization code: {org.collegeCode}</p>}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{org.email}</td>
                      <td className="px-5 py-3">
                         <p className="text-slate-900">{org.contactNumber}</p>
                        <p className="text-xs text-slate-500">{org.organizationType}</p>
                      </td>
                      <td className="px-5 py-3">
                         <p className="text-slate-900">{org.adminFullName || org.adminUsername}</p>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            org.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {org.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => setActionOrganization(org)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                          aria-haspopup="dialog"
                          aria-label={`Options for ${org.organizationName || org.collegeName || org.collegeId}`}
                        >
                          Options <span aria-hidden="true">▾</span>
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Organization actions popup */}
      {actionOrganization && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActionOrganization(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="organization-actions-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="organization-actions-title" className="text-lg font-bold text-slate-900">Organization options</h2>
                <p className="mt-1 text-sm text-slate-500">{actionOrganization.organizationName || actionOrganization.collegeName}</p>
                <p className="text-xs text-slate-500">{actionOrganization.collegeCode || actionOrganization.collegeId}</p>
              </div>
              <button
                type="button"
                onClick={() => setActionOrganization(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close organization options"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={actionOrganization.status !== "ACTIVE"}
                onClick={() => {
                  const selected = actionOrganization;
                  setActionOrganization(null);
                  handleViewOrganization(selected);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>View organization</span><span aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                disabled={togglingId === (actionOrganization.collegeId || actionOrganization.id)}
                onClick={() => {
                  const selected = actionOrganization;
                  setActionOrganization(null);
                  handleToggleStatus(selected);
                }}
                className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  actionOrganization.status === "ACTIVE"
                    ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                <span>{actionOrganization.status === "ACTIVE" ? "Suspend organization" : "Reactivate organization"}</span>
                <span aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                disabled={actionOrganization.status !== "SUSPENDED"}
                onClick={() => {
                  setDeleteTarget(actionOrganization);
                  setDeleteConfirmation("");
                  setDeleteError("");
                  setActionOrganization(null);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Delete organization permanently</span><span aria-hidden="true">×</span>
              </button>
              {actionOrganization.status !== "SUSPENDED" && (
                <p className="px-1 text-xs text-slate-500">Suspend the organization before deleting it.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Permanent deletion confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-organization-title"
            className="w-full max-w-lg rounded-2xl border border-red-200 bg-white shadow-2xl"
          >
            <div className="border-b border-red-100 px-6 py-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-lg font-bold text-red-700">!</div>
                <div>
                  <h2 id="delete-organization-title" className="text-lg font-bold text-slate-900">Permanently delete organization?</h2>
                  <p className="mt-1 text-sm text-slate-600">This action cannot be undone.</p>
                </div>
              </div>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                <p className="font-semibold">The following will be permanently removed:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>The organization's tenant database, including students, attendance, companies and biometric records.</li>
                  <li>The organization's registry entry and administrator accounts.</li>
                </ul>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-800">{deleteTarget.organizationName || deleteTarget.collegeName}</p>
                <p className="text-xs text-slate-500">Organization code: {deleteTarget.collegeCode || deleteTarget.collegeId}</p>
              </div>

              <label htmlFor="delete-organization-code" className="block text-sm font-medium text-slate-700">
                Type the organization code to confirm
              </label>
              <input
                id="delete-organization-code"
                type="text"
                autoComplete="off"
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
                placeholder={deleteTarget.collegeCode || deleteTarget.collegeId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-red-400 focus:ring-4 focus:ring-red-500/10"
              />

              {deleteError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{deleteError}</p>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deletingId !== null}
                  onClick={() => {
                    setDeleteTarget(null);
                    setDeleteConfirmation("");
                    setDeleteError("");
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    deletingId !== null ||
                    deleteConfirmation.trim().toUpperCase() !== String(deleteTarget.collegeCode || deleteTarget.collegeId).trim().toUpperCase()
                  }
                  onClick={handleDeleteOrganization}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {deletingId ? "Deleting..." : "Delete permanently"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Organization modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Add Organization</h2>
                <p className="text-xs text-slate-500">Creates the Organization and its first admin.</p>
              </div>
              <button
                onClick={closeModal}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 p-6">
              {submitError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {submitError}
                </div>
              )}

              <div className="grid gap-6 md:grid-cols-2">
                {/* Organization information */}
                <section className="space-y-4">
                  <h3 className="border-b border-indigo-100 pb-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
                    Organization information
                  </h3>

                  <Field label="Organization name" required error={errors.name}>
                    <input className={inputClass} value={form.name} onChange={(e) => updateField("name", e.target.value)} />
                  </Field>

                  <Field label="Organization User ID (Tenant ID)" required error={errors.organizationId}>
                    <input
                      type="text"
                      className={inputClass}
                      value={form.organizationId}
                      onChange={(e) => updateField("organizationId", e.target.value)}
                      onBlur={checkOrganizationIdAvailability}
                      placeholder="e.g. acme_university"
                      maxLength={40}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-describedby="organization-id-help organization-id-availability"
                    />
                    <p id="organization-id-help" className="mt-1 text-xs text-slate-500">
                      This is the organization tenant ID, not the administrator login username. It becomes the database name and is sent in the existing collegeid header. Use 3–40 characters, starting with a letter; lowercase letters, numbers and underscores only.
                    </p>
                    {organizationIdAvailability.message && (
                      <p
                        id="organization-id-availability"
                        className={`mt-1 text-xs ${organizationIdAvailability.status === "available" ? "text-emerald-600" : organizationIdAvailability.status === "taken" ? "text-red-600" : "text-slate-500"}`}
                        role="status"
                      >
                        {organizationIdAvailability.message}
                      </p>
                    )}
                  </Field>

                  <Field label="Organization type" required>
                    <select className={inputClass} value={form.type} onChange={(e) => updateField("type", e.target.value)}>
                      <option value="OTHER">Organization</option>
                      <option value="COLLEGE">College</option>
                      <option value="UNIVERSITY">University</option>
                      <option value="INSTITUTE">Institute</option>
                    </select>
                  </Field>

                  <Field label="Organization email" required error={errors.email}>
                    <input type="email" className={inputClass} value={form.email} onChange={(e) => updateField("email", e.target.value)} />
                  </Field>

                  <Field label="Contact number" required error={errors.contactNumber}>
                    <input type="tel" className={inputClass} value={form.contactNumber} onChange={(e) => updateField("contactNumber", e.target.value)} />
                  </Field>

                  <Field label="Initial status">
                    <select className={inputClass} value={form.status} onChange={(e) => updateField("status", e.target.value)}>
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </Field>
                </section>

                {/* Organization admin */}
                <section className="space-y-4">
                  <h3 className="border-b border-indigo-100 pb-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
                    Initial Organization admin
                  </h3>

                  <Field label="Admin full name" required error={errors.adminFullName}>
                    <input className={inputClass} value={form.adminFullName} onChange={(e) => updateField("adminFullName", e.target.value)} />
                  </Field>

                  <Field label="Admin User ID (Login ID)" required error={errors.adminUsername}>
                    <input
                      type="text"
                      className={inputClass}
                      value={form.adminUsername}
                      onChange={(e) => updateField("adminUsername", e.target.value)}
                      onBlur={checkAdminUserIdAvailability}
                      placeholder="e.g. admin001"
                      maxLength={40}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-describedby="admin-user-id-help admin-user-id-availability"
                    />
                    <p id="admin-user-id-help" className="mt-1 text-xs text-slate-500">
                      This is the administrator's login ID. After login, it is sent in the userid header. Keep it separate from the Organization User ID, which identifies the tenant database in the collegeid header.
                    </p>
                    {adminUserIdAvailability.message && (
                      <p
                        id="admin-user-id-availability"
                        className={`mt-1 text-xs ${adminUserIdAvailability.status === "available" ? "text-emerald-600" : adminUserIdAvailability.status === "taken" ? "text-red-600" : "text-slate-500"}`}
                        role="status"
                      >
                        {adminUserIdAvailability.message}
                      </p>
                    )}
                  </Field>

                  <Field label="Admin email" required error={errors.adminEmail}>
                    <input type="email" className={inputClass} value={form.adminEmail} onChange={(e) => updateField("adminEmail", e.target.value)} />
                  </Field>

                  <Field label="Admin contact number" error={errors.adminContactNumber}>
                    <input type="tel" className={inputClass} value={form.adminContactNumber} onChange={(e) => updateField("adminContactNumber", e.target.value)} />
                  </Field>
                </section>
              </div>

              <Field label="Address" required error={errors.address}>
                <textarea
                  rows={3}
                  className={inputClass}
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                />
              </Field>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Creating..." : "Create Organization"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

            {/* Credentials shown once after creation */}
      {credentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">Organization created</h2>
            <p className="text-sm text-slate-500">{credentials.message}</p>
            <div className={`rounded-xl border p-3 text-sm ${
              credentials.credentialEmailStatus === "SENT"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}>
              <p className="font-semibold">
                Credential email: {credentials.credentialEmailStatus || "UNKNOWN"}
              </p>
              <p className="mt-1 text-xs">
                {credentials.credentialEmailMessage || "Check the email configuration."}
              </p>
            </div>
            <div className="space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
              <p><span className="text-slate-500">Organization UID:</span> <span className="font-medium text-slate-900">{credentials.collegeId}</span></p>
              <p><span className="text-slate-500">Organization code:</span> <span className="font-medium text-slate-900">{credentials.collegeCode}</span></p>
              <p><span className="text-slate-500">Admin email:</span> <span className="font-medium text-slate-900">{credentials.adminEmail}</span></p>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500">College Admin User ID</p>
                  <p className="break-all font-semibold text-slate-900">{credentials.adminUsername || "Not returned"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyValue("Admin user ID", credentials.adminUsername)}
                  disabled={!credentials.adminUsername}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Copy College Admin user ID"
                >
                  <span aria-hidden="true">▢</span> Copy ID
                </button>
              </div>

              {credentials.temporaryPassword ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">Temporary password</p>
                    <p className="break-all font-mono font-semibold text-slate-900">{credentials.temporaryPassword}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyValue("Temporary password", credentials.temporaryPassword)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                    aria-label="Copy College Admin temporary password"
                  >
                    <span aria-hidden="true">▢</span> Copy password
                  </button>
                </div>
              ) : (
                <p className="border-t border-slate-200 pt-3 text-xs font-medium text-emerald-700">
                  The temporary password was emailed to the administrator and is intentionally not exposed here after successful delivery. The administrator should use that email to sign in.
                </p>
              )}

              {copyFeedback && (
                <p className="text-xs font-medium text-emerald-700" role="status" aria-live="polite">
                  {copyFeedback}
                </p>
              )}

              <p className="text-xs text-slate-500">The temporary password expires in 24 hours and must be changed after first login.</p>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              {credentials.adminUsername && credentials.temporaryPassword && (
                <button
                  type="button"
                  onClick={handleCopyCredentials}
                  className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  Copy credentials
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCredentials(null);
                  setCopyFeedback("");
                }}
                className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}