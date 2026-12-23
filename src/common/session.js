export const SESSION_KEYS = [
  "AUTHTOKEN",
  "UserId",
  "UserName",
  "FullName",
  "Role",
  "CollegeId",
  "OrganizationId",
  "OrganizationCode",
  "CompanyId",
  "CompanyName",
  "MustChangePassword",
];

// localStorage first (remember me), then sessionStorage
export const getSessionItem = (key) => {
  const direct = localStorage.getItem(key) ?? sessionStorage.getItem(key);
  if (direct != null) return direct;

  // Case-insensitive fallback
  const lowerKey = key.toLowerCase();
  for (const k of SESSION_KEYS) {
    if (k.toLowerCase() === lowerKey) {
      const val = localStorage.getItem(k) ?? sessionStorage.getItem(k);
      if (val != null) return val;
    }
  }
  return null;
};

export const setSessionItem = (key, value) => {
  if (localStorage.getItem("AUTHTOKEN")) {
    localStorage.setItem(key, value);
  } else {
    sessionStorage.setItem(key, value);
  }
};

export const clearSession = () => {
  [localStorage, sessionStorage].forEach((store) =>
    SESSION_KEYS.forEach((key) => store.removeItem(key))
  );
};

export const getStorage = (remember) =>
  remember ? localStorage : sessionStorage;
