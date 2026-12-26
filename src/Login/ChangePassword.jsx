import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { changePassword } from "../common/authService";
import { getSessionItem } from "../common/session";
import AuthBackground from "./AuthBackground";
import AmsLogo from "../components/AmsLogo";

export default function ChangePassword() {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const username = getSessionItem("UserName") || "User";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!currentPassword) {
      setError("Current password is required.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    if (currentPassword === newPassword) {
      setError("New password cannot be the same as current password.");
      return;
    }

    setLoading(true);
    try {
      await changePassword(currentPassword, newPassword);
      setSuccess(true);
      setTimeout(() => {
        navigate("/login", {
          replace: true,
          state: { message: "Password updated successfully. Please log in with your new password." },
        });
      }, 1500);
    } catch (err) {
      setError(err.message || "Failed to update password.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15";

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <AuthBackground />

      <div className="auth-card-shell auth-card-border relative z-10 w-full max-w-md rounded-3xl p-px">
        <div className="auth-frosted-card overflow-hidden rounded-[23px] p-8">
        <div className="text-center">
          <AmsLogo className="mx-auto mb-4 h-16 w-auto object-contain drop-shadow-md" />
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Mandatory Password Rotation
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Welcome, <span className="font-semibold text-slate-700">{username}</span>. Your account requires a password update before proceeding.
          </p>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs font-semibold text-emerald-700">
            ✓ Password updated successfully! Redirecting to login...
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Current / Temporary Password *
            </label>
            <input
              type="password"
              className={inputClass}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter temporary password"
              disabled={loading || success}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              New Password (min 8 chars) *
            </label>
            <input
              type="password"
              className={inputClass}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              disabled={loading || success}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Confirm New Password *
            </label>
            <input
              type="password"
              className={inputClass}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              disabled={loading || success}
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading || success}
            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? "Updating password..." : "Update Password & Continue"}
          </button>
        </form>
        </div>
      </div>
    </div>
  );
}
