import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { login, getHomeRoute } from "../common/authService";
import { clearSession } from "../common/session";
import AuthBackground from "./AuthBackground";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const keyframes = `
@keyframes shake { 0%,100% { transform: translateX(0); } 20% { transform: translateX(-6px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(4px); } }
@keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes pop { 0% { transform: scale(0.5); opacity: 0; } 70% { transform: scale(1.1); } 100% { transform: scale(1); opacity: 1; } }
@keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
@keyframes glowPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(99,102,241,0.35); } 50% { box-shadow: 0 0 0 10px rgba(99,102,241,0); } }
@keyframes floatY { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
`;

const UserIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);

const MailIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const LockIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  </svg>
);

const EyeIcon = ({ off }) => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    {off ? (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-4.803m5.596-3.856a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM3 3l18 18" />
    ) : (
      <>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
      </>
    )}
  </svg>
);

const CheckIcon = () => (
  <svg className="w-4 h-4 text-emerald-600" style={{ animation: "pop 0.35s ease-out" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
  </svg>
);

const Spinner = () => (
  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

const FeatureIcon = ({ children }) => (
  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 ring-1 ring-indigo-100 text-indigo-600">
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">{children}</svg>
  </div>
);

const FEATURES = [
  {
    title: "Admissions & records",
    text: "Manage students, batches and academic history in one place.",
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5zm0 0v6m-7-4v-5l7 4" />,
  },
  {
    title: "Protected sessions",
    text: "Token-based sign-in keeps every session tied to a verified account.",
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />,
  },
  {
    title: "Works everywhere",
    text: "Open it from a desktop, tablet or phone without losing anything.",
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />,
  },
];

function Field({ id, label, icon, rightSlot, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="group relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600">
          {icon}
        </span>
        <input
          id={id}
          {...props}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-slate-900 placeholder-slate-400 outline-none transition-all duration-300 hover:border-indigo-200 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15"
        />
        {rightSlot && (
          <div className="absolute right-3.5 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage({ onForgotPassword, backgroundImage }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorKey, setErrorKey] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [success, setSuccess] = useState(false);
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetMessage, setResetMessage] = useState(location.state?.message || "");

  const showError = (msg) => {
    setError(msg);
    setErrorKey((k) => k + 1);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(username.trim(), password, remember);
      setSuccess(true);
      setTimeout(() => {
        if (data.mustChangePassword) {
          navigate("/change-password", { replace: true });
        } else {
          const target = getHomeRoute(data.role);
          navigate(target, { replace: true });
        }
      }, 1500);
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await onForgotPassword(forgotEmail);
      setResetMessage("Password reset link sent to your email.");
      setForgotEmail("");
      setTimeout(() => {
        setForgotPasswordMode(false);
        setResetMessage("");
      }, 3000);
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (toForgot) => {
    setForgotPasswordMode(toForgot);
    setError("");
    setForgotEmail("");
  };

  const primaryBtn =
    "group relative w-full overflow-hidden flex items-center justify-center gap-2 rounded-xl py-2.5 font-semibold text-white bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-600 bg-[length:200%_100%] shadow-lg shadow-indigo-500/25 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-500/30 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:shadow-none";

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 sm:p-8">
      <style>{keyframes}</style>
      <AuthBackground imageUrl={backgroundImage} />

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2">
        {/* Left: brand panel (desktop) */}
        <div className="hidden text-slate-900 lg:block" style={{ animation: "fadeUp 0.7s ease-out" }}>
          <div className="mb-8 inline-flex items-center gap-3">
            <img
              src="/ams_logo.png"
              alt="AMS Official Logo"
              className="h-12 w-12 object-contain drop-shadow-md"
              style={{ animation: "floatY 6s ease-in-out infinite" }}
            />
            <span className="text-sm font-medium tracking-wide text-slate-600">Academy Management System</span>
          </div>

          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            Run your academy
            <span className="block bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 bg-clip-text text-transparent">
              with clarity.
            </span>
          </h2>
          <p className="mt-4 max-w-md text-slate-600">
            One secure workspace for everything your academy runs on, from daily operations to academic records.
          </p>

          <ul className="mt-10 space-y-5">
            {FEATURES.map((f, i) => (
              <li
                key={f.title}
                className="flex items-start gap-4"
                style={{ animation: `fadeUp 0.6s ease-out ${0.2 + i * 0.12}s both` }}
              >
                <FeatureIcon>{f.icon}</FeatureIcon>
                <div>
                  <p className="font-semibold text-slate-900">{f.title}</p>
                  <p className="text-sm text-slate-500">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Right: login card */}
        <div className="w-full max-w-sm justify-self-center lg:justify-self-end" style={{ animation: "fadeUp 0.5s ease-out" }}>
          {/* Mobile brand */}
          <div className="mb-6 text-center lg:hidden">
            <img
              src="/ams_logo.png"
              alt="AMS Official Logo"
              className="mx-auto h-14 w-14 object-contain drop-shadow-md"
            />
            <p className="mt-3 text-sm text-slate-600">Academy Management System</p>
          </div>

          {/* Border wrapper */}
          <div className="rounded-2xl bg-gradient-to-br from-indigo-200 via-sky-100 to-blue-200 p-px shadow-2xl shadow-indigo-900/10">
            <div className="rounded-2xl bg-white/95 backdrop-blur-xl">
              <div className="h-1 overflow-hidden rounded-t-2xl">
                <div
                  className="h-full w-full bg-gradient-to-r from-indigo-500 via-sky-400 to-blue-500 bg-[length:200%_100%]"
                  style={{ animation: "shimmer 4s linear infinite" }}
                />
              </div>

              <div className="p-6 sm:p-8">
                <div className="mb-6 text-center">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {forgotPasswordMode ? "Reset your password" : "Welcome back"}
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-500">
                    {forgotPasswordMode
                      ? "We'll email you a secure link to reset it"
                      : "Sign in to continue to your workspace"}
                  </p>
                </div>

                {error && (
                  <div
                    key={errorKey}
                    className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
                    style={{ animation: "shake 0.4s ease-in-out" }}
                  >
                    <svg className="mt-0.5 h-4 w-4 shrink-0 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" strokeWidth={2} />
                      <path strokeLinecap="round" strokeWidth={2} d="M12 8v4m0 4h.01" />
                    </svg>
                    <span>{error}</span>
                  </div>
                )}

                {resetMessage && (
                  <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700" style={{ animation: "fadeUp 0.3s ease-out" }}>
                    {resetMessage}
                  </div>
                )}

                {success ? (
                  <div className="py-6 text-center" style={{ animation: "fadeUp 0.4s ease-out" }}>
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/60" style={{ animation: "glowPulse 1.8s ease-out infinite" }}>
                      <svg className="h-8 w-8 text-emerald-600" style={{ animation: "pop 0.4s ease-out" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <h2 className="mt-5 text-lg font-semibold text-slate-900">You're signed in</h2>
                    <p className="mt-1 text-sm text-slate-500">Redirecting you now...</p>
                  </div>
                ) : !forgotPasswordMode ? (
                  <form key="login" onSubmit={handleLogin} className="space-y-5" style={{ animation: "fadeUp 0.3s ease-out" }}>
                    <Field
                      id="username"
                      type="text"
                      label="Username"
                      icon={<UserIcon />}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      required
                      autoComplete="username"
                      autoFocus
                    />

                    <div>
                      <Field
                        id="password"
                        type={showPassword ? "text" : "password"}
                        label="Password"
                        icon={<LockIcon />}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                        onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                        onBlur={() => setCapsLock(false)}
                        placeholder="••••••••"
                        required
                        autoComplete="current-password"
                        rightSlot={
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            className="rounded-md p-1 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            <EyeIcon off={showPassword} />
                          </button>
                        }
                      />
                      {capsLock && (
                        <p className="mt-1.5 text-xs font-medium text-amber-600">Caps Lock is on</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="flex cursor-pointer select-none items-center gap-2">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-sm text-slate-600">Remember me</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode(true)}
                        className="text-sm font-medium text-indigo-600 transition hover:text-blue-700 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <button type="submit" disabled={loading} className={primaryBtn}>
                      <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                      {loading ? (
                        <>
                          <Spinner />
                          Signing in...
                        </>
                      ) : (
                        "Sign in"
                      )}
                    </button>
                  </form>
                ) : (
                  <form key="forgot" onSubmit={handleForgotPassword} className="space-y-5" style={{ animation: "fadeUp 0.3s ease-out" }}>
                    <Field
                      id="forgotEmail"
                      type="email"
                      label="Email address"
                      icon={<MailIcon />}
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      autoComplete="email"
                      rightSlot={EMAIL_RE.test(forgotEmail) ? <CheckIcon /> : null}
                    />

                    <button type="submit" disabled={loading} className={primaryBtn}>
                      {loading ? (
                        <>
                          <Spinner />
                          Sending...
                        </>
                      ) : (
                        "Send reset link"
                      )}
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => switchMode(false)}
                        className="text-sm font-medium text-slate-500 transition hover:text-indigo-600"
                      >
                        ← Back to sign in
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            © 2026 Attendance Management System. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}