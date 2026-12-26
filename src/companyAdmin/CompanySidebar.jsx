const renderNavIcon = (key) => {
  switch (key) {
    case "dashboard":
      return (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      );
    case "profile":
      return (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      );
    case "students":
      return (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    default:
      return (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
  }
};

export const COMPANY_NAV = [
  { key: "dashboard", label: "Dashboard" },
  { key: "profile", label: "Company Profile" },
  { key: "students", label: "Assigned Students" },
  { key: "attendance", label: "Attendance" },
];

import AmsLogo from "../components/AmsLogo";

export default function CompanySidebar({ active, onSelect, onLogout }) {
  return (
    <aside className="ams-side">
      <div className="ams-side-brand">
        <AmsLogo variant="dark" className="ams-side-logo" />
        <div>
          <p className="ams-side-title">AMS</p>
          <p className="ams-side-sub">Company Portal</p>
        </div>
      </div>

      <nav className="ams-side-nav" aria-label="Main navigation">
        <p className="ams-side-label">Menu</p>
        {COMPANY_NAV.map((item) => {
          const isActive = active === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect(item.key)}
              aria-current={isActive ? "page" : undefined}
              title={item.label}
              className={`ams-nav-btn ${isActive ? "is-active" : ""}`}
            >
              <span className="ams-nav-ico">{renderNavIcon(item.key)}</span>
              <span className="ams-nav-text">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="ams-side-foot">
        <button type="button" onClick={onLogout} className="ams-nav-btn" title="Sign out">
          <span className="ams-nav-ico">↩</span>
          <span className="ams-nav-text">Sign out</span>
        </button>
      </div>
    </aside>
  );
}
