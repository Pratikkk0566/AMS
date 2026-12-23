import { AUTH_ENDPOINTS } from "./apiEndpoints.js";
import { ERP_CONTEXT_HEADERS } from "./apiHost.js";
import { clearSession, getStorage } from "./session.js";
import apiHeaders from "./apiHeader.js";

const ROLE_HOME = {
  SUPER_ADMIN: "/admin",
  COLLEGE_ADMIN: "/college",
  STUDENT: "/student",
  COMPANY_ADMIN: "/company",
};

const saveSession = (data, remember) => {
  clearSession();
  const store = getStorage(remember);

  store.setItem("AUTHTOKEN", `${data.tokenType} ${data.accessToken}`);
  store.setItem("UserId", String(data.userId));
  store.setItem("UserName", data.username);
  store.setItem("FullName", data.fullName ?? "");
  store.setItem("Role", data.role);
  if (data.mustChangePassword != null) {
    store.setItem("MustChangePassword", String(data.mustChangePassword));
  }
  if (data.collegeId) {
    store.setItem("CollegeId", String(data.collegeId));
  }
  if (data.collegeName) {
    store.setItem("CollegeName", data.collegeName);
  }
  if (data.organizationId != null) {
    store.setItem("OrganizationId", String(data.organizationId));
  }
  if (data.organizationCode) {
    store.setItem("OrganizationCode", data.organizationCode);
  }
  if (data.companyId != null) {
    store.setItem("CompanyId", String(data.companyId));
  }
  if (data.companyName) {
    store.setItem("CompanyName", data.companyName);
  }
};

// Tries one endpoint. Network failures are flagged so the caller can stop early.
export const login = async (username, password, remember) => {
  let res;
  try {
    res = await fetch(AUTH_ENDPOINTS.LOGIN, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...ERP_CONTEXT_HEADERS },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error("Cannot reach the server. Please try again.");
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.message || "Invalid username or password.");
  }

  saveSession(json.data, remember);
  return json.data;
};

export const changePassword = async (currentPassword, newPassword) => {
  let res;
  try {
    res = await fetch(AUTH_ENDPOINTS.CHANGE_PASSWORD, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  } catch {
    throw new Error("Cannot reach the server to change password.");
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.message || "Failed to change password.");
  }

  clearSession();
  return json;
};

export const getHomeRoute = (role) => ROLE_HOME[role] ?? "/";

export const logout = () => clearSession();
