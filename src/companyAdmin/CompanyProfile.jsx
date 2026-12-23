export default function CompanyProfile({ company, loading, error, onRetry }) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-medium text-slate-500">Loading company profile details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-semibold text-rose-800">Unable to load company profile</p>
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
    );
  }

  if (!company) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        <p className="font-semibold text-slate-800">No company record found</p>
        <p className="mt-1 text-xs text-slate-500">Please contact your institution administrator.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Company Information</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{company.companyName}</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Registered Partner Organization • Code: <span className="font-semibold text-slate-700">{company.companyCode || "N/A"}</span>
          </p>
        </div>
        <div>
          <span
            className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
              company.status === "ACTIVE"
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-slate-100 text-slate-700 ring-slate-200"
            }`}
          >
            {company.status || "ACTIVE"}
          </span>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Basic & Account Details */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Organizational Identity</h2>
          <p className="mt-0.5 text-xs text-slate-500">Assigned account and system identifiers</p>

          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Company Name</dt>
              <dd className="font-semibold text-slate-800">{company.companyName}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Company Code</dt>
              <dd className="font-mono font-medium text-slate-800">{company.companyCode || "N/A"}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Administrator Username</dt>
              <dd className="font-mono font-medium text-slate-800">{company.username || "N/A"}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Total Interns Assigned</dt>
              <dd className="font-semibold text-indigo-600">{company.assignedStudents ?? "N/A"}</dd>
            </div>
            <div className="flex justify-between pt-1">
              <dt className="text-slate-500">Registration Date</dt>
              <dd className="text-slate-800">{company.createdAt ? new Date(company.createdAt).toLocaleDateString() : "N/A"}</dd>
            </div>
          </dl>
        </div>

        {/* Operational Schedule */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Operational Shift Schedule</h2>
          <p className="mt-0.5 text-xs text-slate-500">Work timings and weekly off days</p>

          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Daily Check-In Time</dt>
              <dd className="font-semibold text-slate-800">{company.checkInTime || "09:00:00"}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Working Days</dt>
              <dd className="font-semibold text-slate-800">{company.workingDays || "Monday to Friday"}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Weekly Off Days</dt>
              <dd className="font-semibold text-slate-800">{company.weeklyOffDays || "Saturday, Sunday"}</dd>
            </div>
            <div className="flex justify-between pt-1">
              <dt className="text-slate-500">Timezone Context</dt>
              <dd className="font-mono text-slate-800">Asia/Kolkata (IST)</dd>
            </div>
          </dl>
        </div>

        {/* Contact Information */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Point of Contact</h2>
          <p className="mt-0.5 text-xs text-slate-500">Company representative details</p>

          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Contact Person</dt>
              <dd className="font-semibold text-slate-800">{company.contactPerson || "N/A"}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Contact Email</dt>
              <dd className="text-slate-800">{company.contactEmail || "N/A"}</dd>
            </div>
            <div className="flex justify-between pt-1">
              <dt className="text-slate-500">Contact Number</dt>
              <dd className="font-mono text-slate-800">{company.contactNumber || "N/A"}</dd>
            </div>
          </dl>
        </div>

        {/* Location & Address */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Location & Premises</h2>
          <p className="mt-0.5 text-xs text-slate-500">Operating facility details</p>

          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Area / Location</dt>
              <dd className="font-semibold text-slate-800">{company.location || "N/A"}</dd>
            </div>
            <div className="pt-1">
              <dt className="text-slate-500">Full Operating Address</dt>
              <dd className="mt-1 text-slate-800">{company.fullAddress || "N/A"}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
        <p className="font-semibold text-slate-700">Governance Notice</p>
        <p className="mt-0.5">
          Company profiles are officially provisioned and maintained by the affiliated College Administration. If any shift timings or address details require updates, please submit a change request to your institutional liaison.
        </p>
      </div>
    </div>
  );
}
