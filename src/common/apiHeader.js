import { getSessionItem } from "./session.js";

/**
 * Base64 URL padding helper for standard atob / Buffer decoding.
 */
const padBase64 = (str) => {
  const pad = str.length % 4;
  if (pad === 2) return str + "==";
  if (pad === 3) return str + "=";
  if (pad === 1) return str + "===";
  return str;
};

/**
 * Safely decodes a JWT payload without throwing.
 * Compatible with browser (atob) and Node (Buffer) environments.
 */
const decodeJwtPayload = (token) => {
  if (!token || typeof token !== "string") return null;
  try {
    const raw = token.startsWith("Bearer ") ? token.slice(7).trim() : token.trim();
    const parts = raw.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = padBase64(base64);

    let jsonStr;
    if (typeof atob === "function") {
      try {
        jsonStr = decodeURIComponent(
          atob(padded)
            .split("")
            .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
            .join("")
        );
      } catch {
        jsonStr = atob(padded);
      }
    } else if (typeof Buffer !== "undefined") {
      jsonStr = Buffer.from(padded, "base64").toString("utf8");
    } else {
      return null;
    }

    const payload = JSON.parse(jsonStr);
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
};

/**
 * Checks whether the JWT payload has expired based on the exp claim.
 */
const isJwtExpired = (payload) => {
  if (!payload || typeof payload !== "object") return true;
  if (typeof payload.exp === "number") {
    const currentUnix = Math.floor(Date.now() / 1000);
    return currentUnix >= payload.exp;
  }
  return false;
};

/**
 * Resolves the authenticated username with strict consistency checks:
 * 1. Requires valid, non-expired JWT payload.
 * 2. Requires non-empty JWT subject claim ('sub') as the authoritative identity.
 * 3. If session 'UserName' exists, verifies it strictly matches the JWT subject.
 * 4. If conflicting, fails safely by returning null (never silently selects either).
 * 5. Never uses numeric database 'UserId' or placeholder 'PCS01'.
 */
const resolveAuthenticatedUsername = (tokenPayload, sessionUserName) => {
  if (!tokenPayload || isJwtExpired(tokenPayload)) {
    return null;
  }

  const jwtSub = typeof tokenPayload.sub === "string" ? tokenPayload.sub.trim() : "";
  if (!jwtSub) {
    return null;
  }

  if (sessionUserName != null && String(sessionUserName).trim() !== "") {
    const trimmedSession = String(sessionUserName).trim();
    if (trimmedSession.toLowerCase() !== jwtSub.toLowerCase()) {
      // Conflicting session identity and JWT subject: fail safely
      return null;
    }
  }

  return jwtSub;
};

const apiHeaders = () => {
  const authToken = getSessionItem("AUTHTOKEN");
  const tokenPayload = decodeJwtPayload(authToken);
  const sessionUserName = getSessionItem("UserName");

  const username = resolveAuthenticatedUsername(tokenPayload, sessionUserName);

  const isValidAuth = Boolean(tokenPayload && !isJwtExpired(tokenPayload));
  const role = (isValidAuth ? tokenPayload?.role : null) || getSessionItem("Role") || "";

  // Super Admin requests must always target central database amsadmin_db
  let collegeId = null;
  if (role === "SUPER_ADMIN") {
    collegeId = "amsadmin_db";
  } else if (isValidAuth || role === "COLLEGE_ADMIN" || role === "COMPANY_ADMIN" || role === "STUDENT") {
    collegeId =
      tokenPayload?.collegeId ||
      getSessionItem("CollegeId") ||
      getSessionItem("OrganizationCode") ||
      getSessionItem("OrganizationId") ||
      null;
  }

  const zoneId = "Asia/Kolkata";

  const headers = {
    "Content-Type": "application/json",
    zoneid: zoneId,
  };

  // Authoritative identity: only emit when verified and non-conflicting
  if (username) {
    headers.userid = username;
  }

  // Tenant database context: emit when resolved
  if (collegeId) {
    headers.collegeid = collegeId;
  }

  if (authToken) {
    headers["Authorization"] = authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`;
  }

  if (role && username) {
    headers["role"] = role;
  }

  // Super Admin remains authenticated against the central database. The view
  // header is a server-validated tenant support scope; the backend permits only
  // company-management writes inside this selected organization's view.
  let viewOrganizationId = null;
  if (role === "SUPER_ADMIN" && typeof window !== "undefined") {
    const viewRoute = window.location.pathname.match(/^\/admin\/organizations\/([^/]+)\/view\/?$/);
    if (viewRoute?.[1]) {
      try {
        viewOrganizationId = decodeURIComponent(viewRoute[1]);
      } catch {
        viewOrganizationId = null;
      }
    }
  }
  if (viewOrganizationId) {
    headers["X-AMS-View-Organization"] = viewOrganizationId;
  }

  return headers;
};

export default apiHeaders;
