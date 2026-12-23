// Configurable ERP API Host. In production behind a reverse proxy, relative /erp/ is used by default.
const env = (typeof import.meta !== "undefined" && import.meta.env) ? import.meta.env : (typeof process !== "undefined" ? process.env : {});
const ERP_HOST = env.VITE_ERP_HOST;
const PROTOCOL = env.VITE_ERP_PROTOCOL || "http";

export const ERP_CONTEXT_HEADERS = {
  userid: "PCS01",
  collegeid: "amsadmin_db",
  zoneid: "Asia/Kolkata",
};

export const generateApiUrl = (host, path) => `${host}${path}`;

export const erpHost =
  env.VITE_ERP_URL ||
  (ERP_HOST
    ? `${PROTOCOL}://${ERP_HOST}/erp/`
    : env.PROD
    ? "/erp/"
    : "http://localhost:8099/erp/");
