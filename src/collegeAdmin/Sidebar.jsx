import { NAV } from "./navigation";
import AmsLogo from "../components/AmsLogo";

export default function Sidebar({ active, onSelect, onLogout, readOnly = false }) {
  return (
    <aside className="ams-side">
      <div className="ams-side-brand">
        <AmsLogo variant="dark" className="ams-side-logo" />
        <div>
          <p className="ams-side-title">AMS</p>
          <p className="ams-side-sub">{readOnly ? "Super Admin Support" : "Attendance"}</p>
        </div>
      </div>

      <nav className="ams-side-nav" aria-label="Main navigation">
        <p className="ams-side-label">Menu</p>
        {NAV.map((item) => {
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
              <span className="ams-nav-ico">{item.icon}</span>
              <span className="ams-nav-text">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="ams-side-foot">
        <button type="button" onClick={onLogout} className="ams-nav-btn" title={readOnly ? "Back to Super Admin" : "Sign out"}>
          <span className="ams-nav-ico">↩</span>
          <span className="ams-nav-text">{readOnly ? "Back to Super Admin" : "Sign out"}</span>
        </button>
      </div>
    </aside>
  );
}
