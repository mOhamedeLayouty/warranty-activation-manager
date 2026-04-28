const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const QRCode = require("qrcode");
const nodemailer = require("nodemailer");
const { Pool } = require("pg");
const PDFDocument = require("pdfkit");
const XLSX = require("xlsx");
const ExcelJS = require("exceljs");
const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`;
const APP_BRAND = "Dynamics";
const APP_SUB_BRAND = "warranty activator";
const APP_TITLE = `${APP_BRAND} | ${APP_SUB_BRAND}`;
const WHATSAPP_NUMBER = process.env.WHATSAPP_NUMBER || "201000000000";
const WHATSAPP_VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || "";
const WHATSAPP_APP_SECRET = process.env.WHATSAPP_APP_SECRET || "";
const DATABASE_URL = process.env.DATABASE_URL || "";
const STAFF_SESSION_SECRET = process.env.STAFF_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const STAFF_SESSION_SECONDS = Number(process.env.STAFF_SESSION_SECONDS || 12 * 60 * 60);
const STAFF_KEYS = {
  admin: process.env.ADMIN_KEY || "admin123",
  auditor: process.env.AUDITOR_KEY || "auditor123",
  pdi: process.env.PDI_KEY || "pdi123",
  sales: process.env.SALES_KEY || "sales123",
};
const STAFF_ROLE_LABELS = {
  admin: "Admin",
  auditor: "Auditor",
  pdi: "PDI",
  sales: "Logistics/Sales",
};
const STAFF_PERMISSION_LABELS = {
  "catalog.view": "View car catalog",
  "catalog.edit": "Edit car catalog",
  "qr.view": "View QR workspace",
  "qr.manage": "Generate and rebase QR",
  "activations.view": "View activations",
  "activations.review": "Approve or reject activations",
  "reports.view": "View reports",
  "reports.export": "Export reports",
  "security.manage": "Manage staff and roles",
  "pdi.link": "Link QR to VIN",
};
const ALL_STAFF_PERMISSIONS = Object.keys(STAFF_PERMISSION_LABELS);
const STAFF_ROLE_DEFAULT_PERMISSIONS = {
  admin: [...ALL_STAFF_PERMISSIONS],
  auditor: ["activations.view", "activations.review", "reports.view"],
  pdi: ["qr.view", "pdi.link"],
  sales: ["catalog.view", "catalog.edit"],
};

function defaultSmtpTemplates() {
  return {
    activationCreatedCustomer: {
      subject: "Warranty request received - {{activationId}}",
      text: [
        "Hello {{customerName}},",
        "",
        "Your warranty activation request has been received.",
        "Activation ID: {{activationId}}",
        "Vehicle: {{vin}}",
        "Status: {{status}}",
        "",
        "{{statusUrl}}",
        "{{manualUrl}}",
      ].join("\n"),
      html: [
        "<p>Hello {{customerName}},</p>",
        "<p>Your warranty activation request has been received.</p>",
        "<ul>",
        "<li><strong>Activation ID:</strong> {{activationId}}</li>",
        "<li><strong>Vehicle:</strong> {{vin}}</li>",
        "<li><strong>Status:</strong> {{status}}</li>",
        "</ul>",
        "<p>{{statusLinkHtml}}</p>",
        "<p>{{manualLinkHtml}}</p>",
      ].join("\n"),
    },
    activationCreatedAuditor: {
      subject: "New warranty activation for review - {{activationId}}",
      text: [
        "A new warranty activation is ready for review.",
        "",
        "Activation ID: {{activationId}}",
        "Customer: {{customerName}}",
        "Phone: {{customerPhone}}",
        "Email: {{customerEmail}}",
        "VIN: {{vin}}",
        "",
        "{{auditorUrl}}",
      ].join("\n"),
      html: [
        "<p>A new warranty activation is ready for review.</p>",
        "<ul>",
        "<li><strong>Activation ID:</strong> {{activationId}}</li>",
        "<li><strong>Customer:</strong> {{customerName}}</li>",
        "<li><strong>Phone:</strong> {{customerPhone}}</li>",
        "<li><strong>Email:</strong> {{customerEmail}}</li>",
        "<li><strong>VIN:</strong> {{vin}}</li>",
        "</ul>",
        "<p>{{auditorLinkHtml}}</p>",
      ].join("\n"),
    },
    activationDecisionCustomer: {
      subject: "Warranty activation {{decisionLabel}} - {{activationId}}",
      text: [
        "Your warranty activation request has been {{decisionLabel}}.",
        "",
        "Activation ID: {{activationId}}",
        "Vehicle: {{vin}}",
        "",
        "{{statusUrl}}",
        "{{certificateUrl}}",
      ].join("\n"),
      html: [
        "<p>Your warranty activation request has been <strong>{{decisionLabel}}</strong>.</p>",
        "<ul>",
        "<li><strong>Activation ID:</strong> {{activationId}}</li>",
        "<li><strong>Vehicle:</strong> {{vin}}</li>",
        "</ul>",
        "<p>{{statusLinkHtml}}</p>",
        "<p>{{certificateLinkHtml}}</p>",
      ].join("\n"),
    },
  };
}

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const UPLOAD_DIR = path.join(ROOT, "uploads");
const OCR_REGION_SCRIPT = path.join(ROOT, "scripts", "ocr_regions.py");
const DB_FILE = path.join(DATA_DIR, "db.json");
const STORE_ID = "main";
const pgPool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL }) : null;
const rateBuckets = new Map();
const clientPresence = new Map();
const CLIENT_PRESENCE_TTL_MS = Math.max(15_000, Number(process.env.CLIENT_PRESENCE_TTL_MS || 45_000) || 45_000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml; charset=utf-8",
  ".pdf": "application/pdf",
};

function defaultStore() {
  const createdAt = nowIso();
  return {
    cars: [],
    qrTokens: [],
    qrPrintTasks: [],
    activations: [],
    mobileVerifications: [],
    auditLog: [],
    manuals: [
      {
        modelKey: "default",
        label: "Default owner manual",
        url: "/manuals/default-owner-manual.pdf",
      },
    ],
    settings: {
      whatsappNumber: WHATSAPP_NUMBER,
      publicBaseUrl: PUBLIC_BASE_URL,
      authVersion: 1,
      smtp: {
        enabled: false,
        host: "",
        port: 587,
        secure: false,
        allowInvalidCert: false,
        user: "",
        pass: "",
        fromName: APP_BRAND,
        fromEmail: "",
        replyTo: "",
        auditorRecipients: "",
        testRecipient: "",
        templates: defaultSmtpTemplates(),
        updatedAt: createdAt,
      },
      brands: [],
      models: [],
      staffRoles: Object.fromEntries(Object.entries(STAFF_KEYS).map(([role, key]) => [role, makeStaffRoleRecord(role, key, createdAt)])),
      staffUsers: [
        makeStaffUserRecord({
          username: "admin",
          displayName: "Administrator",
          role: "admin",
          password: STAFF_KEYS.admin,
          createdAt,
        }),
        makeStaffUserRecord({
          username: "auditor",
          displayName: "Auditor",
          role: "auditor",
          password: STAFF_KEYS.auditor,
          createdAt,
        }),
        makeStaffUserRecord({
          username: "pdi",
          displayName: "PDI User",
          role: "pdi",
          password: STAFF_KEYS.pdi,
          createdAt,
        }),
        makeStaffUserRecord({
          username: "sales",
          displayName: "Logistics Sales",
          role: "sales",
          password: STAFF_KEYS.sales,
          createdAt,
        }),
      ],
    },
  };
}

function readJsonStoreFromDisk() {
  if (!fs.existsSync(DB_FILE)) return null;
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function ensureJsonStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultStore(), null, 2));
  }
}

async function ensureStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!pgPool) {
    ensureJsonStore();
    return;
  }
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS wam_state (
      id text PRIMARY KEY,
      data jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const existing = await pgPool.query("SELECT 1 FROM wam_state WHERE id = $1", [STORE_ID]);
  if (existing.rowCount === 0) {
    const seed = readJsonStoreFromDisk() || defaultStore();
    await pgPool.query(
      "INSERT INTO wam_state (id, data) VALUES ($1, $2::jsonb)",
      [STORE_ID, JSON.stringify(seed)],
    );
  }
}

async function readDb() {
  await ensureStore();
  if (!pgPool) {
    const raw = readJsonStoreFromDisk();
    const normalized = normalizeDb(JSON.parse(JSON.stringify(raw || defaultStore())));
    if (JSON.stringify(raw) !== JSON.stringify(normalized)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(normalized, null, 2));
    }
    return normalized;
  }
  const result = await pgPool.query("SELECT data FROM wam_state WHERE id = $1", [STORE_ID]);
  const raw = result.rows[0]?.data || defaultStore();
  const normalized = normalizeDb(JSON.parse(JSON.stringify(raw)));
  if (JSON.stringify(raw) !== JSON.stringify(normalized)) {
    await writeDb(normalized);
  }
  return normalized;
}

async function writeDb(db) {
  if (!pgPool) {
    ensureJsonStore();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return;
  }
  await pgPool.query(
    `
      INSERT INTO wam_state (id, data, updated_at)
      VALUES ($1, $2::jsonb, now())
      ON CONFLICT (id)
      DO UPDATE SET data = EXCLUDED.data, updated_at = now()
    `,
    [STORE_ID, JSON.stringify(db)],
  );
}

function json(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

function text(res, status, body) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(body);
}

function clientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "")
    .split(",")[0]
    .trim();
}

function rateLimitForRoute(pathname) {
  if (pathname === "/api/staff/login") return { limit: 10, windowMs: 60 * 1000 };
  if (pathname === "/api/whatsapp/webhook") return { limit: 60, windowMs: 60 * 1000 };
  if (pathname === "/api/customer/activation") return { limit: 20, windowMs: 60 * 1000 };
  if (pathname === "/api/client/presence") return { limit: 1200, windowMs: 60 * 1000 };
  if (pathname === "/api/local/presence/summary") return { limit: 600, windowMs: 60 * 1000 };
  return { limit: 240, windowMs: 60 * 1000 };
}

function enforceRateLimit(req, res, pathname) {
  const policy = rateLimitForRoute(pathname);
  const now = Date.now();
  const key = `${clientIp(req)}:${pathname}`;
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + policy.windowMs });
    return true;
  }
  bucket.count += 1;
  if (bucket.count <= policy.limit) return true;
  json(res, 429, { error: "Too many requests. Try again shortly." }, {
    "Retry-After": String(Math.ceil((bucket.resetAt - now) / 1000)),
  });
  return false;
}

function csv(res, filename, rows) {
  const body = rows.map((row) => row.map((cell) => {
    const value = String(cell ?? "");
    return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  }).join(",")).join("\r\n");
  res.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
  });
  res.end(body);
}

function normalizeReportText(value = "") {
  return String(value ?? "").trim().toLowerCase();
}

function matchesReportText(haystack, query) {
  return !query || normalizeReportText(haystack).includes(query);
}

function activationReviewSnapshot(activation, car) {
  return {
    customer: activation.review?.customer || activation.customer || {},
    car: activation.review?.car || car || {},
    ocr: activation.review?.ocr || activation.ocr || {},
  };
}

function activationByVin(db, vin) {
  return db.activations.find((item) => item.vin === vin) || null;
}

function filteredCarsReport(db, filters = {}) {
  const query = normalizeReportText(filters.q || "");
  const activationStatus = String(filters.activationStatus || "").trim();
  const carStatus = String(filters.carStatus || "").trim();
  return db.cars
    .map((car) => {
      const activation = activationByVin(db, car.vin);
      const review = activationReviewSnapshot(activation || {}, car);
      return {
        car,
        activation,
        review,
        status: activation?.status || "no_activation",
      };
    })
    .filter(({ car, activation, status }) => {
      if (query && !matchesReportText([
        car.vin,
        car.engineNumber,
        car.brand,
        car.model,
        car.year,
        car.color,
        status,
        activation?.customer?.name,
        activation?.customer?.phone,
        activation?.customer?.email,
        activation?.customer?.address,
      ].join(" "), query)) return false;
      if (activationStatus && status !== activationStatus) return false;
      if (carStatus && car.status !== carStatus) return false;
      return true;
    });
}

function filteredCustomersReport(db, filters = {}) {
  const query = normalizeReportText(filters.q || "");
  const activationStatus = String(filters.status || "").trim();
  const whatsapp = String(filters.whatsapp || "").trim();
  return db.activations
    .map((activation) => ({
      activation,
      car: db.cars.find((item) => item.vin === activation.vin) || null,
      review: activationReviewSnapshot(activation, db.cars.find((item) => item.vin === activation.vin) || null),
    }))
    .filter(({ activation }) => {
      const customer = activation.review?.customer || activation.customer || {};
      const whatsappStatus = activation.whatsapp?.verified ? "verified" : "pending";
      if (query && !matchesReportText([
        activation.id,
        activation.vin,
        customer.name,
        customer.phone,
        customer.email,
        customer.address,
        activation.status,
        activation.whatsapp?.verifiedPhone,
      ].join(" "), query)) return false;
      if (activationStatus && activation.status !== activationStatus) return false;
      if (whatsapp && whatsappStatus !== whatsapp) return false;
      return true;
    });
}

function filteredQrReport(db, filters = {}) {
  const query = normalizeReportText(filters.q || "");
  const status = String(filters.status || "").trim();
  const linked = String(filters.linked || "").trim();
  return storedQrTokens(db).filter((qr) => {
    const isLinked = qr.vin ? "linked" : "unlinked";
    if (query && !matchesReportText([
      qr.token,
      qr.vin,
      qr.status,
      qr.linkedBy,
    ].join(" "), query)) return false;
    if (status && qr.status !== status) return false;
    if (linked && isLinked !== linked) return false;
    return true;
  });
}

function filteredAuditReport(db, filters = {}) {
  const query = normalizeReportText(filters.q || "");
  const action = String(filters.action || "").trim();
  return db.auditLog.filter((item) => {
    if (query && !matchesReportText([item.createdAt, item.actor, item.action, JSON.stringify(item.meta || {})].join(" "), query)) return false;
    if (action && item.action !== action) return false;
    return true;
  });
}

async function sendWorkbook(res, filename, sheets) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_BRAND;
  for (const sheet of sheets) {
    const worksheet = workbook.addWorksheet(sheet.name);
    worksheet.columns = sheet.columns;
    if (sheet.rows?.length) worksheet.addRows(sheet.rows);
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    const header = worksheet.getRow(1);
    header.font = { bold: true, color: { argb: "FF17202A" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    header.alignment = { vertical: "middle" };
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) row.alignment = { vertical: "top", wrapText: true };
    });
    worksheet.autoFilter = {
      from: "A1",
      to: worksheet.getRow(1).getCell(worksheet.columnCount).address,
    };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  res.writeHead(200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${filename}"`,
  });
  res.end(Buffer.from(buffer));
}

function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf("=");
      return index >= 0 ? [part.slice(0, index), decodeURIComponent(part.slice(index + 1))] : [part, ""];
    }));
}

function signStaffSession(user, authVersion) {
  const payload = {
    userId: user.id,
    username: user.username,
    role: user.role,
    sessionVersion: user.sessionVersion || 1,
    authVersion: authVersion || 1,
    exp: Math.floor(Date.now() / 1000) + STAFF_SESSION_SECONDS,
    nonce: crypto.randomBytes(12).toString("base64url"),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", STAFF_SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function verifyStaffSession(token) {
  const [encoded, signature] = String(token || "").split(".");
  if (!encoded || !signature) return null;
  const expected = crypto.createHmac("sha256", STAFF_SESSION_SECRET).update(encoded).digest("base64url");
  if (Buffer.byteLength(signature) !== Buffer.byteLength(expected)) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  if (!payload.role || !payload.userId || Number(payload.exp || 0) < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

function staffCookie(session) {
  const secure = PUBLIC_BASE_URL.startsWith("https://") ? "; Secure" : "";
  return `wam_staff=${encodeURIComponent(session)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${STAFF_SESSION_SECONDS}${secure}`;
}

function clearStaffCookie() {
  const secure = PUBLIC_BASE_URL.startsWith("https://") ? "; Secure" : "";
  return `wam_staff=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

function validWhatsAppSignature(rawBody, signatureHeader) {
  if (!WHATSAPP_APP_SECRET) return true;
  const expected = `sha256=${crypto.createHmac("sha256", WHATSAPP_APP_SECRET).update(rawBody).digest("hex")}`;
  if (!signatureHeader || Buffer.byteLength(signatureHeader) !== Buffer.byteLength(expected)) return false;
  return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
}

function getSessionUser(req, db) {
  const session = verifyStaffSession(parseCookies(req).wam_staff);
  if (!session) return null;
  if (Number(session.authVersion || 0) !== Number(db.settings?.authVersion || 1)) return null;
  const user = (db.settings?.staffUsers || []).find((item) => item.id === session.userId);
  if (!user || !user.active) return null;
  if (Number(session.sessionVersion || 0) !== Number(user.sessionVersion || 1)) return null;
  return user;
}

function staffOk(req, db, roles) {
  const sessionUser = getSessionUser(req, db);
  if (sessionUser && roles.includes(sessionUser.role)) return true;
  const role = String(req.headers["x-wam-role"] || "");
  const key = String(req.headers["x-wam-key"] || "");
  return roles.includes(role) && getStaffKey(db, role) && key === getStaffKey(db, role);
}

function requireStaff(req, res, db, roles) {
  if (staffOk(req, db, roles)) return true;
  json(res, 401, {
    error: `Staff access required: ${roles.join(" or ")}`,
  });
  return false;
}

function staffCan(req, db, permission) {
  const sessionUser = getSessionUser(req, db);
  if (sessionUser && roleHasPermission(db, sessionUser.role, permission)) return true;
  const role = String(req.headers["x-wam-role"] || "");
  const key = String(req.headers["x-wam-key"] || "");
  return Boolean(role && key && getStaffKey(db, role) && key === getStaffKey(db, role) && roleHasPermission(db, role, permission));
}

function requirePermission(req, res, db, permission) {
  if (staffCan(req, db, permission)) return true;
  json(res, 401, {
    error: `Staff permission required: ${permission}`,
  });
  return false;
}

function readBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const body = await readBody(req);
  return body ? JSON.parse(body) : {};
}

async function readJsonWithRawBody(req) {
  const body = await readBody(req);
  return {
    body,
    payload: body ? JSON.parse(body) : {},
  };
}

function uid(prefix = "") {
  return `${prefix}${crypto.randomBytes(9).toString("base64url")}`;
}

function normalizeDigits(value = "") {
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  const eastern = "۰۱۲۳۴۵۶۷۸۹";
  return String(value).replace(/[٠-٩۰-۹]/g, (d) => {
    const a = arabic.indexOf(d);
    if (a >= 0) return String(a);
    return String(eastern.indexOf(d));
  });
}

function normalizeMobileNumber(value = "") {
  return normalizeDigits(value).replace(/\D/g, "");
}

function mobileNumbersMatch(left = "", right = "") {
  const a = normalizeMobileNumber(left);
  const b = normalizeMobileNumber(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const stripPrefix = (value) => value.replace(/^00/, "").replace(/^0+/, "");
  const aCompact = stripPrefix(a);
  const bCompact = stripPrefix(b);
  if (aCompact === bCompact) return true;
  if (aCompact.endsWith(bCompact) || bCompact.endsWith(aCompact)) return true;
  return a.endsWith(b) || b.endsWith(a);
}

function extractOtpCode(value = "") {
  const text = String(value || "").trim();
  const match = text.match(/\b(\d{6})\b/);
  return match ? match[1] : "";
}

function normalizeArabic(value = "") {
  return normalizeDigits(value)
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeVin(value = "") {
  return normalizeDigits(value).replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function nowIso() {
  return new Date().toISOString();
}

function sanitizePresenceDeviceId(value = "") {
  return String(value || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 80);
}

function sanitizePresencePath(value = "") {
  const text = String(value || "").trim().slice(0, 180);
  if (!text) return "/";
  return text.startsWith("/") ? text : "/";
}

function summarizePresencePage(pathname = "") {
  if (pathname === "/") return "home";
  if (pathname === "/activate") return "customer_activation";
  if (pathname === "/status") return "customer_status";
  if (pathname === "/login") return "staff_login";
  if (pathname === "/auditor") return "auditor";
  if (pathname === "/pdi") return "pdi";
  if (pathname === "/qr" || pathname === "/qr/new") return "qr_generator";
  if (pathname === "/qr/manage") return "qr_manage";
  if (pathname === "/admin") return "admin_overview";
  if (pathname.startsWith("/admin/reports")) return "admin_reports";
  if (pathname.startsWith("/admin/")) return "admin";
  return pathname.replace(/\//g, "_").replace(/^_+/, "") || "unknown";
}

function isLoopbackClient(req) {
  const ip = clientIp(req);
  return ip === "127.0.0.1"
    || ip === "::1"
    || ip === "::ffff:127.0.0.1"
    || ip.startsWith("127.");
}

function pruneClientPresence(now = Date.now()) {
  const cutoff = now - CLIENT_PRESENCE_TTL_MS;
  for (const [deviceId, record] of clientPresence.entries()) {
    if (Number(record.lastSeenMs || 0) < cutoff) clientPresence.delete(deviceId);
  }
}

function getActiveClientPresence(now = Date.now()) {
  pruneClientPresence(now);
  return [...clientPresence.values()].sort((left, right) => {
    return new Date(right.lastSeenAt || 0) - new Date(left.lastSeenAt || 0);
  });
}

function recordClientPresence(req, db, payload = {}) {
  const deviceId = sanitizePresenceDeviceId(payload.deviceId || "");
  if (!deviceId) return null;
  const event = String(payload.event || "heartbeat").trim().toLowerCase() === "leave" ? "leave" : "heartbeat";
  const now = Date.now();
  const nowAt = new Date(now).toISOString();
  const pathname = sanitizePresencePath(payload.path || "/");
  if (event === "leave") {
    clientPresence.delete(deviceId);
    return { deviceId, event: "leave", removed: true };
  }
  const sessionUser = getSessionUser(req, db);
  const existing = clientPresence.get(deviceId) || {};
  const actorType = sessionUser ? "staff" : "customer";
  const record = {
    deviceId,
    actorType,
    role: sessionUser?.role || "",
    username: sessionUser?.username || "",
    displayName: sessionUser?.displayName || "",
    page: summarizePresencePage(pathname),
    path: pathname,
    userAgent: String(req.headers["user-agent"] || "").slice(0, 220),
    ip: clientIp(req),
    firstSeenAt: existing.firstSeenAt || nowAt,
    lastSeenAt: nowAt,
    lastSeenMs: now,
  };
  clientPresence.set(deviceId, record);
  return record;
}

function clientPresenceSummary(now = Date.now()) {
  const devices = getActiveClientPresence(now);
  const byRole = {};
  const byPage = {};
  for (const device of devices) {
    const roleKey = device.actorType === "staff" ? (device.role || "staff") : "customer";
    byRole[roleKey] = (byRole[roleKey] || 0) + 1;
    byPage[device.page] = (byPage[device.page] || 0) + 1;
  }
  return {
    onlineDevices: devices.length,
    staffDevices: devices.filter((device) => device.actorType === "staff").length,
    customerDevices: devices.filter((device) => device.actorType !== "staff").length,
    expiresAfterSeconds: Math.round(CLIENT_PRESENCE_TTL_MS / 1000),
    byRole,
    byPage,
    devices: devices.map((device) => ({
      deviceId: device.deviceId,
      actorType: device.actorType,
      role: device.role,
      username: device.username,
      displayName: device.displayName,
      page: device.page,
      path: device.path,
      ip: device.ip,
      firstSeenAt: device.firstSeenAt,
      lastSeenAt: device.lastSeenAt,
    })),
    updatedAt: new Date(now).toISOString(),
  };
}

function normalizeDateOnly(value = "") {
  const text = String(value || "").trim();
  if (!text) return "";
  const direct = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (direct) return direct[1];
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function getCustomerWhatsappStatus(activation = {}) {
  if (activation.whatsapp?.verified) {
    return { state: "verified", label: "verified" };
  }
  if (activation.status === "pending_whatsapp_verification") {
    return { state: "pending", label: "pending" };
  }
  if (activation.status === "whatsapp_expired") {
    return { state: "expired", label: "expired" };
  }
  return { state: "not_recorded", label: "not recorded" };
}

function normalizeMobileVerificationRecord(record = {}) {
  const mobile = normalizeMobileNumber(record.mobile || record.phone || "");
  return {
    ...record,
    id: String(record.id || uid("mvr_")),
    mobile,
    code: String(record.code || ""),
    verified: Boolean(record.verified),
    verifiedAt: String(record.verifiedAt || ""),
    expiresAt: String(record.expiresAt || ""),
    language: String(record.language || "en"),
    activationId: String(record.activationId || ""),
    consumedAt: String(record.consumedAt || ""),
    createdAt: record.createdAt || nowIso(),
    updatedAt: record.updatedAt || record.createdAt || nowIso(),
  };
}

function normalizeQrPrintTask(task = {}) {
  const createdAt = task.createdAt || nowIso();
  const allowedStatuses = new Set(["queued", "print_dialog_opened", "completed"]);
  const tokens = Array.isArray(task.tokens)
    ? [...new Set(task.tokens.map((item) => String(item || "").trim()).filter(Boolean))]
    : [];
  return {
    ...task,
    id: String(task.id || uid("qpt_")),
    tokens,
    count: Number(task.count || tokens.length || 0) || tokens.length,
    status: allowedStatuses.has(String(task.status || "")) ? String(task.status) : "queued",
    createdBy: String(task.createdBy || "").trim(),
    source: String(task.source || "qr_print_and_save").trim() || "qr_print_and_save",
    createdAt,
    updatedAt: task.updatedAt || createdAt,
    completedAt: String(task.completedAt || ""),
  };
}

function normalizeActivationRecord(activation = {}) {
  const next = { ...activation };
  const customer = { ...(next.customer || {}) };
  const whatsapp = { ...(next.whatsapp || {}) };
  const review = next.review && typeof next.review === "object" ? { ...next.review } : next.review;
  const customerMobile = normalizeDigits(customer.mobile || customer.phone || "");
  const mobileVerified = Boolean(customer.mobileVerified);
  const legacyStatuses = new Set([
    "pending_whatsapp_verification",
    "whatsapp_expired",
    "pending_auditor_review",
    "approved",
    "rejected",
  ]);
  const shouldBackfillWhatsapp = mobileVerified
    && !whatsapp.verified
    && legacyStatuses.has(String(next.status || ""));
  if (shouldBackfillWhatsapp && (next.status === "pending_whatsapp_verification" || next.status === "whatsapp_expired")) {
    next.status = "pending_auditor_review";
  }
  const whatsappVerified = Boolean(whatsapp.verified || shouldBackfillWhatsapp);
  const mobileVerificationId = String(customer.mobileVerificationId || whatsapp.verificationId || "");
  next.customer = {
    ...customer,
    mobile: customerMobile,
    phone: customerMobile,
    mobileVerified,
    mobileVerifiedAt: String(
      customer.mobileVerifiedAt
      || (whatsappVerified ? whatsapp.verifiedAt || next.updatedAt || next.createdAt || "" : ""),
    ),
    mobileVerificationId,
  };
  next.whatsapp = {
    ...whatsapp,
    token: String(whatsapp.token || ""),
    verified: whatsappVerified,
    verifiedPhone: normalizeDigits(whatsapp.verifiedPhone || (shouldBackfillWhatsapp ? customerMobile : "")),
    verifiedAt: String(whatsapp.verifiedAt || (shouldBackfillWhatsapp ? next.customer.mobileVerifiedAt || next.updatedAt || next.createdAt || "" : "")),
    expiresAt: String(whatsapp.expiresAt || ""),
    verificationId: mobileVerificationId,
    verificationSource: String(whatsapp.verificationSource || (whatsappVerified ? "mobile_verification" : "")),
  };
  if (review && typeof review === "object") {
    review.car = {
      ...(review.car || {}),
      warrantyStartDate: normalizeDateOnly(review.car?.warrantyStartDate || next.warrantyStartDate || ""),
    };
    next.review = review;
  }
  next.warrantyStartDate = normalizeDateOnly(next.warrantyStartDate || next.review?.car?.warrantyStartDate || "");
  return next;
}

function findVerifiedMobileVerification(db, verificationId, mobile) {
  const id = String(verificationId || "").trim();
  if (!id) {
    return { error: "Mobile verification session is missing. Verify the mobile number again.", status: 400 };
  }
  const record = (db.mobileVerifications || []).find((item) => item.id === id);
  if (!record) {
    return { error: "Mobile verification not found. Verify the mobile number again.", status: 404 };
  }
  if (!record.verified) {
    if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
      return { error: "Mobile verification expired. Verify the mobile number again.", status: 409 };
    }
    return { error: "Mobile verification is still pending.", status: 409 };
  }
  if (record.activationId) {
    return { error: "This mobile verification was already used for another activation.", status: 409 };
  }
  if (!mobileNumbersMatch(record.mobile || "", mobile || "")) {
    return { error: "Mobile verification does not match the submitted mobile number.", status: 409 };
  }
  return { record };
}

function getBlockedCustomerQrStatus(status = "") {
  const normalized = String(status || "").trim().toLowerCase();
  return ["activated", "lost", "replaced"].includes(normalized) ? normalized : "";
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expected] = String(storedHash || "").split(":");
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(String(password), salt, 64).toString("hex");
  if (Buffer.byteLength(actual) !== Buffer.byteLength(expected)) return false;
  return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}

function makeStaffUserRecord({ id, username, displayName, role, password, passwordHash, active = true, sessionVersion = 1, createdAt, updatedAt }) {
  const timestamp = updatedAt || createdAt || nowIso();
  return {
    id: id || uid("usr_"),
    username: String(username || "").trim().toLowerCase(),
    displayName: String(displayName || username || "").trim(),
    role,
    passwordHash: passwordHash || hashPassword(password || crypto.randomBytes(12).toString("hex")),
    active,
    sessionVersion,
    createdAt: createdAt || timestamp,
    updatedAt: timestamp,
  };
}

function makeStaffRoleRecord(role, key, updatedAt = nowIso(), permissions = STAFF_ROLE_DEFAULT_PERMISSIONS[role] || []) {
  return {
    label: STAFF_ROLE_LABELS[role] || role,
    key,
    permissions: [...new Set(Array.isArray(permissions) ? permissions : [])],
    updatedAt,
  };
}

function normalizeDb(db) {
  const normalized = db || defaultStore();
  normalized.cars ||= [];
  normalized.qrTokens ||= [];
  normalized.qrPrintTasks ||= [];
  normalized.activations ||= [];
  normalized.mobileVerifications ||= [];
  normalized.auditLog ||= [];
  normalized.manuals ||= [];
  normalized.settings ||= {};
  normalized.settings.whatsappNumber ||= WHATSAPP_NUMBER;
  normalized.settings.publicBaseUrl ||= PUBLIC_BASE_URL;
  normalized.settings.authVersion ||= 1;
  normalized.settings.smtp ||= {};
  normalized.settings.brands ||= [];
  normalized.settings.models ||= [];
  normalized.settings.staffRoles ||= {};
  normalized.settings.staffUsers ||= [];
  normalized.qrTokens = normalized.qrTokens.filter(isStoredQrToken);
  for (const [role, fallbackKey] of Object.entries(STAFF_KEYS)) {
    const existingRole = normalized.settings.staffRoles[role] || {};
    normalized.settings.staffRoles[role] = makeStaffRoleRecord(
      role,
      existingRole.key || fallbackKey,
      existingRole.updatedAt || nowIso(),
      Array.isArray(existingRole.permissions) ? existingRole.permissions : STAFF_ROLE_DEFAULT_PERMISSIONS[role],
    );
  }
  const existingUsernames = new Set(normalized.settings.staffUsers.map((user) => String(user.username || "").toLowerCase()));
  for (const [role, fallbackKey] of Object.entries(STAFF_KEYS)) {
    if (!existingUsernames.has(role)) {
      normalized.settings.staffUsers.push(makeStaffUserRecord({
        username: role,
        displayName: STAFF_ROLE_LABELS[role],
        role,
        password: fallbackKey,
      }));
    }
  }
  normalized.settings.smtp = {
    enabled: Boolean(normalized.settings.smtp.enabled),
    host: String(normalized.settings.smtp.host || "").trim(),
    port: Number(normalized.settings.smtp.port || 587) || 587,
    secure: Boolean(normalized.settings.smtp.secure),
    allowInvalidCert: Boolean(normalized.settings.smtp.allowInvalidCert),
    user: String(normalized.settings.smtp.user || "").trim(),
    pass: String(normalized.settings.smtp.pass || ""),
    fromName: String(normalized.settings.smtp.fromName || APP_BRAND).trim() || APP_BRAND,
    fromEmail: String(normalized.settings.smtp.fromEmail || "").trim(),
    replyTo: String(normalized.settings.smtp.replyTo || "").trim(),
    auditorRecipients: String(normalized.settings.smtp.auditorRecipients || "").trim(),
    testRecipient: String(normalized.settings.smtp.testRecipient || "").trim(),
    templates: normalizeSmtpTemplates(normalized.settings.smtp.templates),
    updatedAt: normalized.settings.smtp.updatedAt || nowIso(),
  };
  normalized.settings.brands = normalized.settings.brands
    .map((brand) => ({
      id: brand.id || uid("br_"),
      name: String(brand.name || "").trim(),
      updatedAt: brand.updatedAt || nowIso(),
    }))
    .filter((brand) => brand.name);
  normalized.settings.models = normalized.settings.models
    .map((model) => ({
      id: model.id || uid("mdl_"),
      brandId: model.brandId || "",
      name: String(model.name || "").trim(),
      manualUrl: String(model.manualUrl || "").trim(),
      updatedAt: model.updatedAt || nowIso(),
    }))
    .filter((model) => model.name);
  normalized.qrPrintTasks = normalized.qrPrintTasks
    .map(normalizeQrPrintTask)
    .sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0))
    .slice(0, 200);
  normalized.mobileVerifications = normalized.mobileVerifications.map(normalizeMobileVerificationRecord);
  normalized.activations = normalized.activations.map(normalizeActivationRecord);
  normalized.cars = normalized.cars.map((car) => {
    const next = { ...car };
    delete next.branch;
    delete next.manualUrl;
    next.warrantyStartDate = normalizeDateOnly(next.warrantyStartDate || "");
    return next;
  });
  normalized.settings.staffUsers = normalized.settings.staffUsers.map((user) => makeStaffUserRecord(user));
  return normalized;
}

function getStaffKey(db, role) {
  return db.settings?.staffRoles?.[role]?.key || STAFF_KEYS[role] || "";
}

function getRolePermissions(db, role) {
  if (role === "admin") return [...ALL_STAFF_PERMISSIONS];
  const permissions = db.settings?.staffRoles?.[role]?.permissions;
  if (Array.isArray(permissions)) {
    return permissions.filter((permission) => STAFF_PERMISSION_LABELS[permission]);
  }
  return [...(STAFF_ROLE_DEFAULT_PERMISSIONS[role] || [])];
}

function roleHasPermission(db, role, permission) {
  if (role === "admin") return true;
  return getRolePermissions(db, role).includes(permission);
}

function getStaffUser(db, username) {
  return (db.settings?.staffUsers || []).find((user) => String(user.username || "").toLowerCase() === String(username || "").trim().toLowerCase()) || null;
}

function publicStaffUsers(db) {
  return (db.settings?.staffUsers || []).map((user) => ({
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    roleLabel: STAFF_ROLE_LABELS[user.role] || user.role,
    active: Boolean(user.active),
    updatedAt: user.updatedAt || "",
  }));
}

function publicStaffRoles(db) {
  return Object.entries(STAFF_ROLE_LABELS).map(([role, label]) => ({
    role,
    label,
    hasKey: Boolean(getStaffKey(db, role)),
    permissions: getRolePermissions(db, role),
    updatedAt: db.settings?.staffRoles?.[role]?.updatedAt || "",
  }));
}

function publicPermissions() {
  return Object.entries(STAFF_PERMISSION_LABELS).map(([permission, label]) => ({
    permission,
    label,
  }));
}

function publicSmtpSettings(db) {
  const smtp = db.settings?.smtp || {};
  return {
    enabled: Boolean(smtp.enabled),
    host: smtp.host || "",
    port: Number(smtp.port || 587),
    secure: Boolean(smtp.secure),
    allowInvalidCert: Boolean(smtp.allowInvalidCert),
    user: smtp.user || "",
    passSet: Boolean(smtp.pass),
    fromName: smtp.fromName || APP_BRAND,
    fromEmail: smtp.fromEmail || "",
    replyTo: smtp.replyTo || "",
    auditorRecipients: smtp.auditorRecipients || "",
    testRecipient: smtp.testRecipient || "",
    templates: normalizeSmtpTemplates(smtp.templates),
    updatedAt: smtp.updatedAt || "",
  };
}

function normalizeSmtpTemplates(rawTemplates) {
  const defaults = defaultSmtpTemplates();
  const templates = rawTemplates || {};
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
    const template = templates[key] || {};
    return [key, {
      subject: String(template.subject || fallback.subject || "").trim(),
      text: String(template.text || fallback.text || "").trim(),
      html: String(template.html || fallback.html || "").trim(),
    }];
  }));
}

function renderMailTemplate(template, variables = {}, { html = false } = {}) {
  const source = String(template || "");
  return source.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key) => {
    const value = variables[key];
    if (value == null) return "";
    const text = String(value);
    if (html && key.endsWith("Html")) return text;
    return html ? escapeHtml(text) : text;
  });
}

function buildMailVariables(db, activation, extra = {}) {
  const car = extra.car || db.cars.find((item) => item.vin === activation.vin) || {};
  const baseUrl = db.settings?.publicBaseUrl || PUBLIC_BASE_URL;
  const statusUrl = `${baseUrl}/status?id=${encodeURIComponent(activation.id)}`;
  const certificateUrl = activation.status === "approved" || extra.certificateUrl
    ? `${baseUrl}/api/customer/certificate?id=${encodeURIComponent(activation.id)}`
    : "";
  const manualPath = resolveModelManualUrl(db, car);
  const manualUrl = manualPath ? `${baseUrl}${manualPath.startsWith("/") ? "" : "/"}${manualPath}` : "";
  const auditorUrl = `${baseUrl}/auditor`;
  return {
    activationId: activation.id || "",
    customerName: activation.customer?.name || "",
    customerEmail: activation.customer?.email || "",
    customerPhone: activation.customer?.phone || "",
    vin: activation.vin || "",
    carBrand: car.brand || "",
    carModel: car.model || "",
    carYear: car.year || "",
    carName: [car.brand, car.model, car.year].filter(Boolean).join(" ").trim(),
    status: activation.status || "",
    decision: extra.decision || activation.status || "",
    decisionLabel: extra.decisionLabel || (activation.status === "approved" ? "Approved" : activation.status === "rejected" ? "Rejected" : activation.status || ""),
    statusUrl,
    certificateUrl,
    manualUrl,
    auditorUrl,
    customerWarrantyStatusUrl: statusUrl,
    warrantyCertificateDownloadUrl: certificateUrl,
    ownerManualDownloadUrl: manualUrl,
    statusLinkHtml: `<a href="${escapeHtml(statusUrl)}">Check warranty status</a>`,
    certificateLinkHtml: certificateUrl ? `<a href="${escapeHtml(certificateUrl)}">Download warranty certificate</a>` : "Warranty certificate is not available yet.",
    manualLinkHtml: manualUrl ? `<a href="${escapeHtml(manualUrl)}">Download owner manual</a>` : "Owner manual is not available.",
    auditorLinkHtml: `<a href="${escapeHtml(auditorUrl)}">Open auditor workspace</a>`,
    statusLink: statusUrl,
    certificateLink: certificateUrl,
    manualLink: manualUrl,
    auditorLink: auditorUrl,
    customerWarrantyStatusLinkHtml: `<a href="${escapeHtml(statusUrl)}">Check warranty status</a>`,
    warrantyCertificateDownloadLinkHtml: certificateUrl ? `<a href="${escapeHtml(certificateUrl)}">Download warranty certificate</a>` : "Warranty certificate is not available yet.",
    ownerManualDownloadLinkHtml: manualUrl ? `<a href="${escapeHtml(manualUrl)}">Download owner manual</a>` : "Owner manual is not available.",
    baseUrl,
  };
}

function renderSmtpTemplate(db, templateKey, variables, extra = {}) {
  const templates = normalizeSmtpTemplates(db.settings?.smtp?.templates);
  const template = templates[templateKey] || templates.activationCreatedCustomer;
  return {
    subject: renderMailTemplate(template.subject, variables, extra),
    text: renderMailTemplate(template.text, variables, extra),
    html: renderMailTemplate(template.html, variables, { html: true, ...extra }),
  };
}

function parseEmailList(value) {
  return String(value || "")
    .split(/[\n,;]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function isValidEmailAddress(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function smtpFromHeader(db) {
  const smtp = db.settings?.smtp || {};
  const fromName = smtp.fromName || APP_BRAND;
  const fromEmail = smtp.fromEmail || "";
  return fromEmail ? `"${fromName.replace(/"/g, "'")}" <${fromEmail}>` : fromName;
}

function createSmtpTransport(db) {
  const smtp = db.settings?.smtp || {};
  if (!smtp.enabled || !smtp.host || !smtp.fromEmail) return null;
  const config = {
    host: smtp.host,
    port: Number(smtp.port || 587),
    secure: Boolean(smtp.secure),
  };
  if (smtp.allowInvalidCert) {
    config.tls = { rejectUnauthorized: false };
  }
  if (smtp.user) {
    config.auth = { user: smtp.user, pass: smtp.pass || "" };
  }
  return nodemailer.createTransport(config);
}

async function sendAppMail(db, { to, subject, text, html, replyTo }) {
  const recipients = parseEmailList(to);
  if (!recipients.length) return { skipped: true, reason: "no_recipient" };
  const transport = createSmtpTransport(db);
  if (!transport) return { skipped: true, reason: "smtp_disabled" };
  const info = await transport.sendMail({
    from: smtpFromHeader(db),
    to: recipients.join(", "),
    replyTo: replyTo || db.settings?.smtp?.replyTo || undefined,
    subject,
    text,
    html,
  });
  return {
    ok: true,
    messageId: info.messageId || "",
    accepted: info.accepted || [],
    rejected: info.rejected || [],
    response: info.response || "",
  };
}

async function sendNotificationMail(db, { activationId, target, recipient, subject, text, html, replyTo }) {
  const targetLabel = target || "email";
  log(db, "smtp", "activation_email_attempt", {
    activationId,
    target: targetLabel,
    recipient,
  });
  const result = await sendAppMail(db, {
    to: recipient,
    subject,
    text,
    html,
    replyTo,
  });
  if (result?.skipped) {
    log(db, "smtp", "activation_email_skipped", {
      activationId,
      target: targetLabel,
      recipient,
      reason: result.reason || "smtp_disabled",
    });
    return result;
  }
  log(db, "smtp", "activation_email_sent", {
    activationId,
    target: targetLabel,
    recipient,
    messageId: result.messageId || "",
    accepted: result.accepted || [],
    rejected: result.rejected || [],
    response: result.response || "",
  });
  return result;
}

async function notifyActivationCreated(db, activation) {
  const customerTemplate = renderSmtpTemplate(db, "activationCreatedCustomer", buildMailVariables(db, activation));
  const auditorTemplate = renderSmtpTemplate(db, "activationCreatedAuditor", buildMailVariables(db, activation));
  const tasks = [];
  if (activation.customer?.email) {
    tasks.push({
      target: "customer",
      promise: sendNotificationMail(db, {
        activationId: activation.id,
        target: "customer",
        recipient: activation.customer.email,
        subject: customerTemplate.subject,
        text: customerTemplate.text,
        html: "",
      }),
    });
  }
  const auditorRecipients = db.settings?.smtp?.auditorRecipients || "";
  if (auditorRecipients) {
    tasks.push({
      target: "auditor",
      promise: sendNotificationMail(db, {
        activationId: activation.id,
        target: "auditor",
        recipient: auditorRecipients,
        subject: auditorTemplate.subject,
        text: auditorTemplate.text,
        html: auditorTemplate.html,
      }),
    });
  }
  if (!tasks.length) return { skipped: true, reason: "no_recipients" };
  const results = await Promise.allSettled(tasks.map((task) => task.promise));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const target = tasks[index]?.target || "unknown";
      log(db, "smtp", "activation_created_email_failed", {
        activationId: activation.id,
        target,
        error: result.reason?.message || String(result.reason || "SMTP send failed"),
      });
    }
  });
  return results;
}

async function notifyActivationDecision(db, activation, decision) {
  if (!activation.customer?.email) return { skipped: true, reason: "no_customer_email" };
  const decisionLabel = decision === "approved" ? "approved" : "rejected";
  const template = renderSmtpTemplate(db, "activationDecisionCustomer", buildMailVariables(db, activation, {
    decision,
    decisionLabel,
  }));
  return sendNotificationMail(db, {
    activationId: activation.id,
    target: "customer_decision",
    recipient: activation.customer.email,
    subject: template.subject,
    text: template.text,
    html: "",
  });
}

function isStoredQrToken(qr) {
  return Boolean(qr) && qr.status !== "draft" && qr.status !== "generated";
}

function storedQrTokens(db) {
  return (db.qrTokens || []).filter(isStoredQrToken);
}

function roleHomePath(role) {
  if (role === "sales") return "/admin/import";
  if (role === "admin") return "/admin";
  if (role === "auditor") return "/auditor";
  if (role === "pdi") return "/pdi";
  return "/login";
}

function publicBrands(db) {
  return (db.settings?.brands || []).map((brand) => ({
    id: brand.id,
    name: brand.name,
    updatedAt: brand.updatedAt || "",
  }));
}

function publicModels(db) {
  return (db.settings?.models || []).map((model) => {
    const brand = (db.settings?.brands || []).find((item) => item.id === model.brandId);
    return {
      id: model.id,
      brandId: model.brandId,
      brandName: brand?.name || "",
      name: model.name,
      manualUrl: model.manualUrl || "",
      manualFileName: model.manualUrl ? path.basename(model.manualUrl) : "",
      updatedAt: model.updatedAt || "",
    };
  });
}

function log(db, actor, action, details = {}) {
  db.auditLog.unshift({
    id: uid("log_"),
    at: nowIso(),
    actor,
    action,
    details,
  });
  db.auditLog = db.auditLog.slice(0, 500);
}

function parseCars(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) return JSON.parse(trimmed);
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  const headers = lines.shift().split(",").map((h) => h.trim());
  return lines.map((line) => {
    const values = line.split(",").map((v) => v.trim());
    return Object.fromEntries(headers.map((h, i) => [h, values[i] || ""]));
  });
}

function parseCarsWorkbook(base64) {
  const workbook = XLSX.read(Buffer.from(String(base64 || ""), "base64"), { type: "buffer" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json(firstSheet, { defval: "" });
}

function toCarRecord(car) {
  return {
    id: car.id || uid("car_"),
    vin: normalizeVin(car.vin || car.VIN || car.chassis || car.chassisNumber),
    engineNumber: normalizeVin(car.engineNumber || car.engine || car.motor || ""),
    brand: String(car.brand || car.make || "").trim(),
    model: String(car.model || "").trim(),
    year: String(car.year || "").trim(),
    color: String(car.color || "").trim(),
    warrantyMonths: Number(car.warrantyMonths || car.warranty || 36),
    warrantyStartDate: normalizeDateOnly(car.warrantyStartDate || ""),
    status: car.status || "not_activated",
    createdAt: car.createdAt || nowIso(),
  };
}

function hasCarContent(car) {
  return [
    car.vin,
    car.engineNumber,
    car.brand,
    car.model,
    car.year,
    car.color,
    car.warrantyMonths,
  ].some((value) => String(value || "").trim());
}

function upsertCars(db, cars) {
  for (const car of cars) {
    const index = db.cars.findIndex((existing) => existing.vin === car.vin);
    if (index >= 0) db.cars[index] = { ...db.cars[index], ...car };
    else db.cars.push(car);
  }
}

function validateCarRecord(db, car, rowLabel = "row") {
  const errors = [];
  if (!car.vin) {
    errors.push(`${rowLabel}: VIN is required`);
  } else if (car.vin.length !== 17) {
    errors.push(`${rowLabel}: VIN must be exactly 17 characters`);
  }

  const brandName = String(car.brand || "").trim().toLowerCase();
  const modelName = String(car.model || "").trim().toLowerCase();
  const brand = (db.settings?.brands || []).find((item) => item.name.trim().toLowerCase() === brandName);

  if (!brandName) {
    errors.push(`${rowLabel}: brand is required`);
  } else if (!brand) {
    errors.push(`${rowLabel}: brand "${car.brand}" is not defined in settings`);
  }

  if (!modelName) {
    errors.push(`${rowLabel}: model is required`);
  } else if (!brand) {
    errors.push(`${rowLabel}: model "${car.model}" cannot be validated until the brand exists`);
  } else {
    const model = (db.settings?.models || []).find((item) =>
      item.brandId === brand.id && item.name.trim().toLowerCase() === modelName);
    if (!model) {
      errors.push(`${rowLabel}: model "${car.model}" is not linked to brand "${car.brand}"`);
    }
  }

  return errors;
}

function validateCarsOrThrow(db, cars) {
  const errors = cars.flatMap((car, index) => validateCarRecord(db, car, `row ${index + 1}`));
  const seen = new Map();
  cars.forEach((car, index) => {
    if (!car.vin) return;
    if (seen.has(car.vin)) {
      errors.push(`row ${index + 1}: duplicate VIN "${car.vin}" also appears in row ${seen.get(car.vin)}`);
    } else {
      seen.set(car.vin, index + 1);
    }
  });
  if (errors.length) {
    const error = new Error(errors.join("\n"));
    error.validationErrors = errors;
    throw error;
  }
}

async function buildCarsTemplateWorkbook(db) {
  const workbook = new ExcelJS.Workbook();
  const carsSheet = workbook.addWorksheet("Cars");
  const listsSheet = workbook.addWorksheet("Lists");

  const usedNames = new Set();
  const brandEntries = (db.settings?.brands || [])
    .map((brand) => {
      const safeName = uniqueExcelName(brand.name, usedNames);
      return {
        id: brand.id,
        name: brand.name,
        safeName,
        models: [],
      };
    })
    .filter((brand) => brand.name);
  const brandById = new Map(brandEntries.map((brand) => [brand.id, brand]));
  for (const model of db.settings?.models || []) {
    const brand = brandById.get(model.brandId);
    if (!brand || !model.name) continue;
    brand.models.push(model.name);
  }

  carsSheet.columns = [
    { header: "vin", key: "vin", width: 22 },
    { header: "engineNumber", key: "engineNumber", width: 20 },
    { header: "brand", key: "brand", width: 18 },
    { header: "model", key: "model", width: 18 },
    { header: "year", key: "year", width: 12 },
    { header: "color", key: "color", width: 14 },
    { header: "warrantyMonths", key: "warrantyMonths", width: 18 },
  ];
  const firstBrand = brandEntries[0];
  carsSheet.addRow({
    vin: "TESTVIN00112345678",
    engineNumber: "ENG001",
    brand: firstBrand?.name || "",
    model: firstBrand?.models[0] || "",
    year: "2026",
    color: "White",
    warrantyMonths: 36,
  });
  carsSheet.getRow(1).font = { bold: true };

  listsSheet.getCell("A1").value = "Brands";
  brandEntries.forEach((brand, index) => {
    listsSheet.getCell(index + 2, 1).value = brand.name;
  });
  listsSheet.getCell("B1").value = "BrandKey";
  listsSheet.getCell("C1").value = "ModelName";
  brandEntries.forEach((brand, index) => {
    listsSheet.getCell(index + 2, 2).value = brand.safeName;
    brand.models.forEach((model, modelIndex) => {
      listsSheet.getCell(modelIndex + 2, 3 + index).value = model;
    });
    const range = brand.models.length
      ? `Lists!$${columnLetter(3 + index)}$2:$${columnLetter(3 + index)}$${brand.models.length + 1}`
      : "Lists!$Z$1:$Z$1";
    workbook.definedNames.add(brand.safeName, range);
  });
  listsSheet.state = "hidden";
  listsSheet.getCell("Z1").value = "";

  if (brandEntries.length) {
    workbook.definedNames.add("BrandOptions", `Lists!$A$2:$A$${brandEntries.length + 1}`);
  }

  for (let row = 2; row <= 300; row += 1) {
    carsSheet.getCell(`A${row}`).dataValidation = {
      type: "textLength",
      operator: "equal",
      formulae: [17],
      showErrorMessage: true,
      errorTitle: "Invalid VIN",
      error: "VIN must be exactly 17 characters.",
    };
    if (brandEntries.length) {
      carsSheet.getCell(`C${row}`).dataValidation = {
        type: "list",
        allowBlank: false,
        formulae: ["BrandOptions"],
        showErrorMessage: true,
        errorTitle: "Invalid brand",
        error: "Choose a brand from the saved settings list.",
      };
    }
    if (brandEntries.some((brand) => brand.models.length)) {
      carsSheet.getCell(`D${row}`).dataValidation = {
        type: "list",
        allowBlank: false,
        formulae: [`INDIRECT(VLOOKUP($C${row},Lists!$A$2:$B$${brandEntries.length + 1},2,FALSE))`],
        showErrorMessage: true,
        errorTitle: "Invalid model",
        error: "Choose a model from the selected brand list.",
      };
    }
  }

  return workbook.xlsx.writeBuffer();
}

function safeExcelName(value) {
  const normalized = String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^(\d)/, "_$1");
  return normalized || "Brand";
}

function uniqueExcelName(value, usedNames) {
  const base = safeExcelName(value);
  let name = base;
  let index = 2;
  while (usedNames.has(name)) {
    name = `${base}_${index}`;
    index += 1;
  }
  usedNames.add(name);
  return name;
}

function columnLetter(index) {
  let n = index;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function resolveModelManualUrl(db, car) {
  const brandName = String(car.brand || "").trim().toLowerCase();
  const modelName = String(car.model || "").trim().toLowerCase();
  if (!brandName || !modelName) return "";
  const brand = (db.settings?.brands || []).find((item) => item.name.trim().toLowerCase() === brandName);
  if (!brand) return "";
  const model = (db.settings?.models || []).find((item) => item.brandId === brand.id && item.name.trim().toLowerCase() === modelName);
  return model?.manualUrl || "";
}

function publicTokenUrl(token) {
  return `${PUBLIC_BASE_URL}/activate?t=${encodeURIComponent(token)}`;
}

function saveDataUrl(dataUrl, activationId, docType) {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/);
  if (!match) return null;
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const safeType = docType.replace(/[^a-z0-9_-]/gi, "_");
  const filename = `${activationId}_${safeType}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), Buffer.from(match[2], "base64"));
  return `/uploads/${filename}`;
}

function saveManualPdfDataUrl(dataUrl, modelId) {
  if (!dataUrl || !dataUrl.startsWith("data:application/pdf;base64,")) return "";
  const base64 = dataUrl.slice("data:application/pdf;base64,".length);
  const filename = `${modelId}_owner_manual.pdf`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), Buffer.from(base64, "base64"));
  return `/uploads/${filename}`;
}

function uploadUrlToPath(url) {
  if (!url || !String(url).startsWith("/uploads/")) return null;
  const uploadPath = path.normalize(path.join(ROOT, url));
  if (!uploadPath.startsWith(UPLOAD_DIR)) return null;
  return uploadPath;
}

function deleteUploadUrl(url) {
  const filePath = uploadUrlToPath(url);
  if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

const OCR_NAME_STOP_WORDS = [
  "بطاقة", "تحقيق", "الشخصية", "جمهورية", "مصر", "العربية", "وزارة", "الداخلية", "ادارة", "إدارة",
  "مرور", "وحده", "وحدة", "الاهرام", "حدائق", "شركة", "اوتو", "ايجيبت", "التجاره", "التجارة",
  "ممثل", "خدمة", "العملاء", "رخصة", "تسيير", "ملاكى", "ملاكي", "مصرى", "مصري", "ذكر", "متزوج",
  "البطاقة", "سارية", "حتى", "تاريخ", "التحرير", "نهاية", "الترخيص",
  "الطالبيه", "طالبيه", "الهرم", "الجيزة", "الجيزه", "جيزة", "جيزه", "اش", "أش", "رخصه", "رخه",
];

function ocrTextMap(rawText) {
  if (!rawText) return {};
  if (typeof rawText === "string") return { combined: rawText };
  return rawText;
}

function ocrLines(rawText) {
  return String(rawText || "")
    .split(/\r?\n/)
    .map((line) => normalizeDigits(line).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function mergedOcrText(texts) {
  const seen = new Set();
  const lines = [];
  for (const text of texts || []) {
    for (const line of ocrLines(text)) {
      const key = line.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(line);
    }
  }
  return lines.join("\n");
}

function uniqueValues(values) {
  return [...new Set((values || []).filter(Boolean))];
}

function cleanArabicField(value, { keepDash = false } = {}) {
  const normalized = normalizeDigits(String(value || ""));
  const pattern = keepDash ? /[^\u0600-\u06FF0-9\- ]+/g : /[^\u0600-\u06FF ]+/g;
  return normalized.replace(pattern, " ").replace(/\s+/g, " ").trim().replace(/^-+|-+$/g, "");
}

function cleanAddressField(value) {
  return cleanArabicField(value, { keepDash: true })
    .replace(/الذين/g, "الدين")
    .replace(/الجسيزة/g, "الجيزة")
    .replace(/الجسيزه/g, "الجيزه")
    .replace(/الظالبيه/g, "الطالبيه")
    .replace(/جميده/g, "حميده")
    .replace(/اش/g, "ش")
    .replace(/أش/g, "ش")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^-+|-+$/g, "");
}

function rankFrequentValues(values, scoreFn = (value) => value.length) {
  const counts = new Map();
  for (const value of values || []) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => {
      const countGap = b[1] - a[1];
      if (countGap) return countGap;
      const scoreGap = scoreFn(b[0]) - scoreFn(a[0]);
      if (scoreGap) return scoreGap;
      return b[0].length - a[0].length;
    })
    .map(([value]) => value);
}

function extractBestArabicName(texts) {
  const candidates = (texts || []).flatMap((text) => ocrLines(text)
    .map((line) => (line.match(/[\u0600-\u06FF]{2,}/g) || []).join(" ").trim())
    .filter((line) => line && !/\d/.test(line))
    .filter((line) => !/[-/]/.test(line))
    .filter((line) => (line.match(/[\u0600-\u06FF]{2,}/g) || []).length >= 3)
    .filter((line) => !OCR_NAME_STOP_WORDS.some((word) => line.includes(word))));
  return rankFrequentValues(candidates, (value) => (value.match(/[\u0600-\u06FF]{2,}/g) || []).length * 10 + value.length)[0] || "";
}

function isCredibleArabicName(value) {
  const words = String(value || "").match(/[\u0600-\u06FF]{2,}/g) || [];
  return words.length >= 4 && words.join("").length >= 12;
}

function isCredibleArabicAddress(value) {
  const words = String(value || "").match(/[\u0600-\u06FF]{2,}/g) || [];
  return words.length >= 3 && words.join("").length >= 10;
}

function arabicWordTokens(value) {
  return cleanArabicField(value).split(/\s+/).filter((word) => word.length >= 2);
}

function shouldPreferCustomerName(customerName, licenseName) {
  if (!isCredibleArabicName(customerName) || !isCredibleArabicName(licenseName)) return false;
  const customerWords = arabicWordTokens(customerName);
  const licenseWords = arabicWordTokens(licenseName);
  const overlap = licenseWords.filter((word) => customerWords.some((candidate) => candidate === word || candidate.includes(word) || word.includes(candidate)));
  return overlap.length >= Math.max(3, Math.min(customerWords.length, licenseWords.length) - 1) && customerWords.length >= licenseWords.length - 1;
}

function fieldCandidateValues(fieldCandidates, key) {
  return uniqueValues([...(fieldCandidates?.[key] || [])].map((value) => String(value || "").trim()).filter(Boolean));
}

function sanitizeArabicNameCandidate(value) {
  const words = cleanArabicField(value).split(/\s+/).filter(Boolean);
  return words.filter((word) => !OCR_NAME_STOP_WORDS.includes(word)).join(" ").trim();
}

function pickBestArabicName(candidates, fallbackTexts = []) {
  const cleaned = rankFrequentValues(uniqueValues((candidates || [])
    .map((value) => sanitizeArabicNameCandidate(value))
    .filter(Boolean)
    .filter((value) => (value.match(/[\u0600-\u06FF]{2,}/g) || []).length >= 3)), (value) => {
    const words = value.match(/[\u0600-\u06FF]{2,}/g) || [];
    return words.length * 10 + value.length;
  });
  const direct = cleaned.find((value) => isCredibleArabicName(value)) || cleaned[0] || "";
  const fallback = extractBestArabicName(fallbackTexts);
  return isCredibleArabicName(direct) ? direct : (isCredibleArabicName(fallback) ? fallback : direct || fallback);
}

function pickBestArabicAddress(candidates) {
  const cleaned = rankFrequentValues(uniqueValues((candidates || [])
    .map((value) => cleanAddressField(value))
    .filter(Boolean)), (value) => value.length);
  return cleaned.find((value) => isCredibleArabicAddress(value)) || cleaned[0] || "";
}

function pickBestNationalId(candidateValues = [], texts = []) {
  const candidates = [];
  for (const value of candidateValues || []) {
    const digits = normalizeDigits(value).replace(/\D/g, "");
    if (digits) candidates.push(digits);
  }
  for (const text of texts || []) {
    const normalized = normalizeDigits(text || "");
    candidates.push(...(normalized.match(/\b[23]\d{13}\b/g) || []));
    for (const line of ocrLines(normalized)) {
      const digits = line.replace(/[^\d]/g, "");
      if (/^[23]\d{13}$/.test(digits)) candidates.push(digits);
    }
  }
  return rankFrequentValues(candidates.filter((value) => /^[23]\d{13}$/.test(value)))[0] || "";
}

function extractLabeledValue(texts, labels, valueRegex) {
  for (const text of texts || []) {
    for (const line of ocrLines(text)) {
      if (!labels.some((label) => line.includes(label))) continue;
      const match = line.toUpperCase().match(valueRegex);
      if (match?.[0]) return match[0];
    }
  }
  return "";
}

function extractChassisNumber(texts) {
  const candidates = [];
  const labeled = extractLabeledValue(texts, ["شاسيه"], /\b\d{8,17}\b/);
  if (labeled) candidates.push(labeled);
  for (const text of texts || []) {
    candidates.push(...(normalizeDigits(text || "").match(/\b\d{8,17}\b/g) || []));
  }
  return rankFrequentValues(candidates.filter((value) => !/^[23]\d{13}$/.test(value)), (value) => 20 - Math.abs(value.length - 11))[0] || "";
}

function extractEngineNumber(texts) {
  const labeled = extractLabeledValue(texts, ["موتور"], /\b[A-Z]{1,4}\d{3,8}\b/);
  if (labeled) return labeled;
  const candidates = uniqueValues((texts || []).flatMap((text) => String(text || "").toUpperCase().match(/\b[A-Z]{1,4}\d{3,8}\b/g) || []))
    .sort((a, b) => b.length - a.length);
  return candidates[0] || "";
}

function normalizePlateCandidate(value) {
  const normalized = normalizeDigits(String(value || "").toUpperCase());
  const digits = (normalized.match(/\d+/g) || []).join("");
  const letters = (normalized.match(/[\u0600-\u06FFA-Z]+/g) || []).join("");
  if (digits && letters) return `${digits} ${letters}`.trim();
  return normalized.replace(/[^\u0600-\u06FFA-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

function isPlausiblePlateNumber(value) {
  const normalized = normalizePlateCandidate(value);
  const digits = (normalized.match(/\d+/g) || []).join("");
  const letters = (normalized.match(/[\u0600-\u06FF]+/g) || []).join("");
  return digits.length >= 3 && digits.length <= 4 && letters.length >= 1 && letters.length <= 3;
}

function extractPlateNumber(texts, candidates = []) {
  const direct = rankFrequentValues(uniqueValues((candidates || []).map(normalizePlateCandidate).filter(isPlausiblePlateNumber)), (value) => value.length)[0];
  if (direct) return direct;
  for (const text of texts || []) {
    for (const line of ocrLines(text)) {
      const match = line.match(/\b\d{3,4}\s*[A-Z\u0600-\u06FF]{1,4}\b|\b[A-Z\u0600-\u06FF]{1,4}\s*\d{3,4}\b/i);
      if (match?.[0] && isPlausiblePlateNumber(match[0])) return normalizePlateCandidate(match[0]);
    }
  }
  return "";
}

function extractDateCandidates(texts) {
  return uniqueValues((texts || []).flatMap((text) => {
    const normalized = normalizeDigits(text || "");
    return normalized.match(/\b\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/g) || [];
  }));
}

function extractOcrFields(rawText, fieldCandidates = {}) {
  const textByDoc = ocrTextMap(rawText);
  const allTexts = Object.values(textByDoc);
  const idTexts = [textByDoc.national_id_front, textByDoc.national_id_back].filter(Boolean);
  const licenseFrontTexts = [textByDoc.car_license_front].filter(Boolean);
  const licenseBackTexts = [textByDoc.car_license_back].filter(Boolean);
  const invoiceTexts = [textByDoc.invoice].filter(Boolean);
  const combinedText = mergedOcrText(allTexts);
  const normalizedCombined = normalizeDigits(combinedText);
  const vinMatch = normalizedCombined.match(/\b[A-HJ-NPR-Z0-9]{17}\b/i);
  const issueDates = extractDateCandidates(licenseFrontTexts);
  const expiryDates = extractDateCandidates([...licenseFrontTexts, ...licenseBackTexts]);
  const purchaseDates = extractDateCandidates(invoiceTexts);
  const customerNameAr = pickBestArabicName(fieldCandidateValues(fieldCandidates, "customerNameAr"), idTexts);
  const licenseOwnerCandidate = pickBestArabicName(fieldCandidateValues(fieldCandidates, "licenseOwnerNameAr"), licenseFrontTexts.length ? licenseFrontTexts : allTexts) || customerNameAr;
  const licenseOwnerNameAr = shouldPreferCustomerName(customerNameAr, licenseOwnerCandidate) ? customerNameAr : licenseOwnerCandidate;
  const customerAddressAr = pickBestArabicAddress(fieldCandidateValues(fieldCandidates, "customerAddressAr"));
  const licenseAddressAr = pickBestArabicAddress(fieldCandidateValues(fieldCandidates, "licenseAddressAr")) || customerAddressAr;
  const jobTitleAr = pickBestArabicAddress(fieldCandidateValues(fieldCandidates, "jobTitleAr"));
  const companyNameAr = pickBestArabicAddress(fieldCandidateValues(fieldCandidates, "companyNameAr"));
  const fieldVin = rankFrequentValues(uniqueValues(fieldCandidateValues(fieldCandidates, "vin")
    .map((value) => normalizeDigits(value).toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, ""))), (value) => value.length)[0] || "";
  const fieldChassis = rankFrequentValues(uniqueValues(fieldCandidateValues(fieldCandidates, "chassisNumber")
    .map((value) => normalizeDigits(value).replace(/\D/g, ""))
    .filter(Boolean)), (value) => 20 - Math.abs(value.length - 11))[0] || "";
  const fieldEngine = rankFrequentValues(uniqueValues(fieldCandidateValues(fieldCandidates, "engineNumber")
    .map((value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .filter(Boolean)), (value) => value.length)[0] || "";
  return {
    customerNameAr: isCredibleArabicName(customerNameAr) ? customerNameAr : licenseOwnerNameAr,
    customerAddressAr,
    nationalId: pickBestNationalId(fieldCandidateValues(fieldCandidates, "nationalId"), idTexts),
    licenseOwnerNameAr,
    licenseAddressAr,
    jobTitleAr,
    companyNameAr,
    plateNumber: extractPlateNumber([...licenseFrontTexts, ...idTexts], fieldCandidateValues(fieldCandidates, "plateNumber")),
    vin: fieldVin || vinMatch?.[0]?.toUpperCase() || "",
    chassisNumber: fieldChassis || extractChassisNumber(licenseBackTexts),
    engineNumber: fieldEngine || extractEngineNumber(licenseBackTexts),
    invoiceNumber: "",
    purchaseDate: purchaseDates[0] || "",
    issueDate: issueDates[0] || "",
    expiryDate: expiryDates[0] || "",
  };
}

function validateOcrResult(ocr, submittedDocTypes = []) {
  const extracted = ocr?.extracted || {};
  const rawText = ocr?.rawText || {};
  const errors = ocr?.errors || {};
  const nationalId = normalizeDigits(extracted.nationalId || "").replace(/\D/g, "");
  const vin = String(extracted.vin || "").toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, "");
  const chassisNumber = normalizeDigits(extracted.chassisNumber || "").replace(/\D/g, "");
  const engineNumber = String(extracted.engineNumber || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const plateNumber = normalizeDigits(extracted.plateNumber || "").trim().replace(/\s+/g, " ");
  const customerNameAr = cleanArabicField(extracted.customerNameAr || "");
  const customerAddressAr = cleanAddressField(extracted.customerAddressAr || "");
  const documents = Object.fromEntries(submittedDocTypes.map((docType) => {
    const text = String(rawText[docType] || "");
    const error = String(errors[docType] || "");
    return [docType, {
      provided: true,
      hasText: Boolean(text.trim()),
      characters: text.length,
      error,
    }];
  }));
  const checks = {
    customerName: {
      label: "Customer name",
      value: customerNameAr,
      present: Boolean(customerNameAr),
      valid: Boolean(customerNameAr && isCredibleArabicName(customerNameAr)),
    },
    customerAddress: {
      label: "Customer address",
      value: customerAddressAr,
      present: Boolean(customerAddressAr),
      valid: Boolean(customerAddressAr && isCredibleArabicAddress(customerAddressAr)),
    },
    nationalId: {
      label: "National ID",
      value: nationalId,
      present: Boolean(nationalId),
      valid: Boolean(nationalId && /^[23]\d{13}$/.test(nationalId)),
    },
    vin: {
      label: "VIN / chassis",
      value: vin || chassisNumber,
      present: Boolean(vin || chassisNumber),
      valid: Boolean((vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) || (chassisNumber && /^\d{8,17}$/.test(chassisNumber))),
      partial: Boolean(vin && vin.length >= 10 && vin.length < 17),
    },
    engineNumber: {
      label: "Engine number",
      value: engineNumber,
      present: Boolean(engineNumber),
      valid: Boolean(engineNumber && /^[A-Z]{1,4}\d{3,8}$/.test(engineNumber)),
    },
    plateNumber: {
      label: "Plate number",
      value: plateNumber,
      present: Boolean(plateNumber),
      valid: Boolean(plateNumber && isPlausiblePlateNumber(plateNumber)),
    },
  };
  const warnings = [];
  if (!checks.customerName.present) warnings.push("No credible Arabic customer name was detected.");
  else if (!checks.customerName.valid) warnings.push("A customer name-like value was detected but it needs review.");
  if (!checks.customerAddress.present) warnings.push("No customer address was detected.");
  else if (!checks.customerAddress.valid) warnings.push("An address-like value was detected but it needs review.");
  if (!checks.nationalId.present) warnings.push("No 14-digit Egyptian national ID was detected.");
  else if (!checks.nationalId.valid) warnings.push("A national ID-like value was detected but it did not pass the prefix and length check.");
  if (!checks.vin.present) warnings.push("No VIN or chassis number was detected.");
  else if (!checks.vin.valid) warnings.push(checks.vin.partial
    ? "A partial VIN-like value was detected. Review the raw OCR text."
    : "A vehicle identifier was detected but it did not match a full VIN or a plausible chassis number.");
  if (!checks.engineNumber.present) warnings.push("No engine number was detected.");
  else if (!checks.engineNumber.valid) warnings.push("An engine number-like value was detected but it needs review.");
  if (!checks.plateNumber.present) warnings.push("No plate number pattern was detected.");
  if (!Object.values(rawText).some((text) => String(text || "").trim())) {
    warnings.push("Tesseract did not return readable text from the uploaded images.");
  }
  if (Object.keys(errors).length) warnings.push("One or more uploaded files could not be processed.");
  return {
    submittedDocuments: submittedDocTypes.length,
    readableDocuments: Object.values(documents).filter((item) => item.hasText).length,
    documentsWithErrors: Object.values(documents).filter((item) => item.error).length,
    checks,
    documents,
    warnings,
  };
}

async function runTesseract(filePath, options = {}) {
  const args = [
    filePath,
    "stdout",
    "-l",
    options.lang || "ara+eng",
    "--psm",
    String(options.psm || 6),
  ];
  if (options.whitelist) args.push("-c", `tessedit_char_whitelist=${options.whitelist}`);
  const { stdout } = await execFileAsync("tesseract", args, {
    timeout: 20000,
    maxBuffer: 1024 * 1024,
  });
  return stdout.trim();
}

async function runRegionalOcr(filePath, docType) {
  if (!fs.existsSync(OCR_REGION_SCRIPT)) return { regions: {}, fieldCandidates: {}, error: "" };
  try {
    const { stdout } = await execFileAsync("python3", [OCR_REGION_SCRIPT, docType, filePath], {
      timeout: 30000,
      maxBuffer: 1024 * 1024,
    });
    const parsed = JSON.parse(stdout || "{}");
    return {
      regions: parsed?.regions && typeof parsed.regions === "object" ? parsed.regions : {},
      fieldCandidates: parsed?.fieldCandidates && typeof parsed.fieldCandidates === "object" ? parsed.fieldCandidates : {},
      error: parsed?.error ? String(parsed.error) : "",
    };
  } catch (error) {
    return {
      regions: {},
      fieldCandidates: {},
      error: error.message || "ocr_regions_failed",
    };
  }
}

async function runDocumentOcr(filePath, docType) {
  const passPlan = [
    { key: "psm6", psm: 6, lang: "ara+eng" },
    { key: "psm11", psm: 11, lang: "ara+eng" },
  ];
  if (docType === "car_license_back") {
    passPlan.push({ key: "psm11_alnum", psm: 11, lang: "eng+ara", whitelist: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz٠١٢٣٤٥٦٧٨٩" });
  }
  const passes = {};
  const passErrors = {};
  for (const pass of passPlan) {
    try {
      passes[pass.key] = await runTesseract(filePath, pass);
    } catch (error) {
      passErrors[pass.key] = error.message || "ocr_failed";
    }
  }
  const regional = await runRegionalOcr(filePath, docType);
  return {
    text: mergedOcrText(Object.values(passes)),
    passes,
    regions: regional.regions || {},
    fieldCandidates: regional.fieldCandidates || {},
    error: Object.keys(passes).length || Object.keys(regional.fieldCandidates || {}).length
      ? ""
      : regional.error || Object.values(passErrors)[0] || "ocr_failed",
    passErrors,
  };
}

async function localOcrFirstPass(documents) {
  const found = Object.values(documents || {}).filter(Boolean).length;
  const rawText = {};
  const rawPasses = {};
  const rawRegions = {};
  const fieldCandidates = {};
  const errors = {};
  for (const [docType, url] of Object.entries(documents || {})) {
    const filePath = uploadUrlToPath(url);
    if (!filePath || !fs.existsSync(filePath)) {
      errors[docType] = "file_not_found";
      continue;
    }
    try {
      const result = await runDocumentOcr(filePath, docType);
      rawText[docType] = result.text;
      rawPasses[docType] = result.passes;
      rawRegions[docType] = result.regions || {};
      for (const [field, values] of Object.entries(result.fieldCandidates || {})) {
        fieldCandidates[field] = uniqueValues([...(fieldCandidates[field] || []), ...(values || [])]);
      }
      if (result.error) errors[docType] = result.error;
    } catch (error) {
      errors[docType] = error.message || "ocr_failed";
    }
  }
  const combinedText = mergedOcrText(Object.values(rawText));
  return {
    provider: "free-local-first",
    engine: "Tesseract local multi-pass ara+eng",
    confidence: found >= 5 && combinedText ? "needs_auditor_review" : "missing_documents_or_low_confidence",
    extracted: extractOcrFields(rawText, fieldCandidates),
    rawText,
    rawPasses,
    rawRegions,
    fieldCandidates,
    errors,
    notes: [
      "Local Tesseract OCR result is advisory and remains subject to auditor review.",
      "Arabic names and owner matching are intentionally not auto-approved.",
      "OpenAI OCR is intentionally not used in this free-first build.",
    ],
  };
}

function writeCertificatePdf(res, activation, car) {
  const filename = `${activation.id}-warranty.pdf`;
  res.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}"`,
  });

  const doc = new PDFDocument({ size: "A4", margin: 56 });
  doc.pipe(res);
  doc.fontSize(22).text("Warranty Certificate", { align: "center" });
  doc.moveDown(0.5);
  doc.fontSize(10).fillColor("#555").text(APP_TITLE, { align: "center" });
  doc.moveDown(2);

  doc.fillColor("#111").fontSize(13);
  const warrantyStartDate = normalizeDateOnly(
    activation.warrantyStartDate
    || activation.review?.car?.warrantyStartDate
    || activation.auditor?.review?.car?.warrantyStartDate
    || car.warrantyStartDate
    || "",
  );
  const rows = [
    ["Activation ID", activation.id],
    ["Customer", activation.customer?.name || ""],
    ["Phone", activation.customer?.phone || ""],
    ["VIN", activation.vin],
    ["Vehicle", `${car.brand || ""} ${car.model || ""} ${car.year || ""}`.trim()],
    ["Color", car.color || ""],
    ["Engine", car.engineNumber || ""],
    ["Warranty Start Date", warrantyStartDate],
    ["Warranty Months", String(car.warrantyMonths || 36)],
    ["Approved At", activation.auditor?.decidedAt || ""],
    ["Approved By", activation.auditor?.by || ""],
  ];

  for (const [label, value] of rows) {
    doc.font("Helvetica-Bold").text(`${label}:`, { continued: true });
    doc.font("Helvetica").text(` ${value || "-"}`);
    doc.moveDown(0.35);
  }

  doc.moveDown(1.5);
  doc.fontSize(10).fillColor("#555").text(
    "This certificate confirms that the warranty activation request was reviewed and approved by the authorized auditor.",
  );
  doc.moveDown(2);
  doc.fillColor("#111").fontSize(11).text("Authorized approval");
  doc.moveTo(56, doc.y + 24).lineTo(240, doc.y + 24).stroke();
  doc.end();
}

async function handleApi(req, res, url) {
  const db = await readDb();
  const method = req.method;
  const route = url.pathname;

  if (route === "/api/staff/login" && method === "POST") {
    const payload = await readJson(req);
    const username = String(payload.username || "").trim().toLowerCase();
    const password = String(payload.password || "");
    const user = getStaffUser(db, username);
    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      return json(res, 401, { error: "Invalid staff credentials" });
    }
    const session = signStaffSession(user, db.settings?.authVersion || 1);
    return json(res, 200, {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        roleLabel: STAFF_ROLE_LABELS[user.role] || user.role,
        permissions: getRolePermissions(db, user.role),
      },
      homePath: roleHomePath(user.role),
      expiresInSeconds: STAFF_SESSION_SECONDS,
    }, {
      "Set-Cookie": staffCookie(session),
    });
  }

  if (route === "/api/staff/me" && method === "GET") {
    const session = verifyStaffSession(parseCookies(req).wam_staff);
    const user = getSessionUser(req, db);
    if (!session || !user) return json(res, 401, { error: "Not signed in" });
    return json(res, 200, {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        roleLabel: STAFF_ROLE_LABELS[user.role] || user.role,
        permissions: getRolePermissions(db, user.role),
      },
      expiresAt: new Date(session.exp * 1000).toISOString(),
    });
  }

  if (route === "/api/staff/logout" && method === "POST") {
    return json(res, 200, { ok: true }, { "Set-Cookie": clearStaffCookie() });
  }

  if (route === "/api/client/presence" && method === "POST") {
    const payload = await readJson(req);
    const record = recordClientPresence(req, db, payload);
    if (!record) return json(res, 400, { error: "deviceId is required" });
    return json(res, 200, {
      ok: true,
      deviceId: record.deviceId,
      event: record.event || "heartbeat",
      updatedAt: nowIso(),
    });
  }

  if (route === "/api/local/presence/summary" && method === "GET") {
    if (!isLoopbackClient(req)) return json(res, 403, { error: "Local access only" });
    return json(res, 200, clientPresenceSummary());
  }

  if (route === "/api/config" && method === "GET") {
    return json(res, 200, {
      publicBaseUrl: PUBLIC_BASE_URL,
      whatsappNumber: db.settings.whatsappNumber || WHATSAPP_NUMBER,
      freePlan: {
        whatsapp: "customer_initiated_no_reply",
        ocr: "local_tesseract_first_manual_review",
      },
    });
  }

  if (route === "/api/customer/mobile-verify/start" && method === "POST") {
    const payload = await readJson(req);
    const mobile = normalizeMobileNumber(payload.mobile || "");
    if (!mobile) return json(res, 400, { error: "Mobile number is required" });
    const code = String(crypto.randomInt(100000, 999999));
    const verificationId = uid("mvr_");
    const record = {
      id: verificationId,
      mobile,
      code,
      verified: false,
      verifiedAt: "",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      language: String(payload.language || "en"),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    db.mobileVerifications = (db.mobileVerifications || []).filter((item) => item.mobile !== mobile || item.verified);
    db.mobileVerifications.unshift(record);
    await writeDb(db);
    const whatsappText = encodeURIComponent(`${APP_BRAND} OTP ${code}`);
    return json(res, 201, {
      verificationId,
      code,
      whatsappUrl: `https://wa.me/${db.settings.whatsappNumber || WHATSAPP_NUMBER}?text=${whatsappText}`,
    });
  }

  if (route === "/api/customer/mobile-verify/status" && method === "GET") {
    const id = url.searchParams.get("id") || "";
    const record = (db.mobileVerifications || []).find((item) => item.id === id);
    if (!record) return json(res, 404, { error: "Mobile verification not found" });
    return json(res, 200, {
      id: record.id,
      verified: Boolean(record.verified),
      expiresAt: record.expiresAt,
      verifiedAt: record.verifiedAt || "",
      mobile: record.mobile,
    });
  }

  if (route === "/api/admin/settings/staff-roles" && method === "GET") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    return json(res, 200, {
      roles: publicStaffRoles(db),
      permissions: publicPermissions(),
      sessionHours: STAFF_SESSION_SECONDS / 3600,
    });
  }

  if (route === "/api/admin/settings/smtp" && method === "GET") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    return json(res, 200, { smtp: publicSmtpSettings(db) });
  }

  if (route === "/api/admin/settings/smtp" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    db.settings.smtp = {
      ...db.settings.smtp,
      enabled: Boolean(payload.enabled),
      host: String(payload.host || "").trim(),
      port: Number(payload.port || 587) || 587,
      secure: Boolean(payload.secure),
      allowInvalidCert: Boolean(payload.allowInvalidCert),
      user: String(payload.user || "").trim(),
      pass: String(payload.pass || db.settings.smtp?.pass || ""),
      fromName: String(payload.fromName || APP_BRAND).trim() || APP_BRAND,
      fromEmail: String(payload.fromEmail || "").trim(),
      replyTo: String(payload.replyTo || "").trim(),
      auditorRecipients: String(payload.auditorRecipients || "").trim(),
      testRecipient: String(payload.testRecipient || "").trim(),
      templates: normalizeSmtpTemplates(payload.templates || db.settings.smtp?.templates),
      updatedAt: nowIso(),
    };
    log(db, "admin", "smtp_settings_updated", { enabled: db.settings.smtp.enabled, host: db.settings.smtp.host, port: db.settings.smtp.port });
    await writeDb(db);
    return json(res, 200, { smtp: publicSmtpSettings(db) });
  }

  if (route === "/api/admin/settings/smtp/test" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const recipient = String(payload.recipient || db.settings.smtp?.testRecipient || db.settings.smtp?.auditorRecipients || "").trim();
    if (!recipient) return json(res, 400, { error: "Test recipient is required" });
    try {
      const result = await sendAppMail(db, {
        to: recipient,
        subject: `${APP_BRAND} SMTP test`,
        text: `This is a test email from ${APP_BRAND}.`,
        html: `<p>This is a test email from <strong>${APP_BRAND}</strong>.</p>`,
      });
      if (result?.skipped) return json(res, 400, { error: "SMTP is not enabled or not configured yet" });
    } catch (error) {
      log(db, "smtp", "smtp_test_failed", { recipient, error: error.message });
      return json(res, 500, { error: error.message || "SMTP test failed" });
    }
    log(db, "admin", "smtp_test_sent", { recipient });
    return json(res, 200, { ok: true, recipient });
  }

  if (route === "/api/admin/settings/staff-roles/permissions" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const role = String(payload.role || "");
    if (!STAFF_ROLE_LABELS[role]) return json(res, 400, { error: "Unknown staff role" });
    const permissions = Array.isArray(payload.permissions)
      ? [...new Set(payload.permissions.map((permission) => String(permission)).filter((permission) => STAFF_PERMISSION_LABELS[permission]))]
      : [];
    db.settings.staffRoles[role] = makeStaffRoleRecord(role, getStaffKey(db, role), nowIso(), permissions);
    log(db, "admin", "staff_role_permissions_updated", { role, permissions });
    await writeDb(db);
    return json(res, 200, {
      role,
      label: STAFF_ROLE_LABELS[role],
      permissions: getRolePermissions(db, role),
      updatedAt: db.settings.staffRoles[role].updatedAt,
    });
  }

  if (route === "/api/admin/settings/staff-roles/rotate" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const role = String(payload.role || "");
    if (!STAFF_ROLE_LABELS[role]) return json(res, 400, { error: "Unknown staff role" });
    const key = crypto.randomBytes(18).toString("hex");
    db.settings.staffRoles[role] = makeStaffRoleRecord(role, key, nowIso(), getRolePermissions(db, role));
    const defaultUser = getStaffUser(db, role);
    if (defaultUser) {
      defaultUser.passwordHash = hashPassword(key);
      defaultUser.sessionVersion = Number(defaultUser.sessionVersion || 1) + 1;
      defaultUser.updatedAt = nowIso();
    }
    log(db, "admin", "staff_key_rotated", { role });
    await writeDb(db);
    return json(res, 200, {
      role,
      label: STAFF_ROLE_LABELS[role],
      key,
      updatedAt: db.settings.staffRoles[role].updatedAt,
    });
  }

  if (route === "/api/admin/settings/staff-users" && method === "GET") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    return json(res, 200, { users: publicStaffUsers(db), roles: Object.keys(STAFF_ROLE_LABELS) });
  }

  if (route === "/api/admin/settings/staff-users/create" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const username = String(payload.username || "").trim().toLowerCase();
    const displayName = String(payload.displayName || "").trim();
    const role = String(payload.role || "");
    const password = String(payload.password || crypto.randomBytes(9).toString("hex"));
    if (!username || !/^[a-z0-9._-]{3,32}$/.test(username)) return json(res, 400, { error: "Invalid username" });
    if (!STAFF_ROLE_LABELS[role]) return json(res, 400, { error: "Unknown role" });
    if (getStaffUser(db, username)) return json(res, 409, { error: "Username already exists" });
    const user = makeStaffUserRecord({ username, displayName, role, password, active: true, sessionVersion: 1 });
    db.settings.staffUsers.push(user);
    log(db, "admin", "staff_user_created", { username, role });
    await writeDb(db);
    return json(res, 201, {
      user: publicStaffUsers({ settings: { staffUsers: [user] } })[0],
      password,
    });
  }

  if (route === "/api/admin/settings/staff-users/update" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const user = (db.settings?.staffUsers || []).find((item) => item.id === payload.userId);
    if (!user) return json(res, 404, { error: "Staff user not found" });
    const displayName = String(payload.displayName || "").trim();
    const role = String(payload.role || "");
    if (!displayName) return json(res, 400, { error: "Display name is required" });
    if (!STAFF_ROLE_LABELS[role]) return json(res, 400, { error: "Unknown role" });
    user.displayName = displayName;
    if (user.role !== role) {
      user.role = role;
      user.sessionVersion = Number(user.sessionVersion || 1) + 1;
    }
    if (Object.prototype.hasOwnProperty.call(payload, "active")) {
      user.active = Boolean(payload.active);
      user.sessionVersion = Number(user.sessionVersion || 1) + 1;
    }
    const password = String(payload.password || "").trim();
    if (password) {
      user.passwordHash = hashPassword(password);
      user.sessionVersion = Number(user.sessionVersion || 1) + 1;
    }
    user.updatedAt = nowIso();
    log(db, "admin", "staff_user_updated", { username: user.username, role: user.role, active: user.active });
    await writeDb(db);
    return json(res, 200, {
      user: publicStaffUsers(db).find((item) => item.id === user.id),
    });
  }

  if (route === "/api/admin/settings/staff-users/reset-password" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const user = (db.settings?.staffUsers || []).find((item) => item.id === payload.userId);
    if (!user) return json(res, 404, { error: "Staff user not found" });
    const password = String(payload.password || crypto.randomBytes(9).toString("hex"));
    user.passwordHash = hashPassword(password);
    user.sessionVersion = Number(user.sessionVersion || 1) + 1;
    user.updatedAt = nowIso();
    log(db, "admin", "staff_user_password_reset", { username: user.username });
    await writeDb(db);
    return json(res, 200, { userId: user.id, password, updatedAt: user.updatedAt });
  }

  if (route === "/api/admin/settings/staff-users/set-active" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const user = (db.settings?.staffUsers || []).find((item) => item.id === payload.userId);
    if (!user) return json(res, 404, { error: "Staff user not found" });
    user.active = Boolean(payload.active);
    user.sessionVersion = Number(user.sessionVersion || 1) + 1;
    user.updatedAt = nowIso();
    log(db, "admin", user.active ? "staff_user_enabled" : "staff_user_disabled", { username: user.username });
    await writeDb(db);
    return json(res, 200, {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        active: user.active,
        updatedAt: user.updatedAt,
      },
    });
  }

  if (route === "/api/admin/settings/staff-users/delete" && method === "POST") {
    if (!requireStaff(req, res, db, ["admin"])) return;
    const payload = await readJson(req);
    const index = (db.settings?.staffUsers || []).findIndex((item) => item.id === payload.userId);
    if (index < 0) return json(res, 404, { error: "Staff user not found" });
    const [user] = db.settings.staffUsers.splice(index, 1);
    log(db, "admin", "staff_user_deleted", { username: user.username });
    await writeDb(db);
    return json(res, 200, { ok: true, userId: user.id });
  }

  if (route === "/api/admin/settings/brands" && method === "GET") {
    if (!requirePermission(req, res, db, "catalog.view")) return;
    return json(res, 200, { brands: publicBrands(db) });
  }

  if (route === "/api/admin/settings/brands/save" && method === "POST") {
    if (!requirePermission(req, res, db, "catalog.edit")) return;
    const payload = await readJson(req);
    const name = String(payload.name || "").trim();
    if (!name) return json(res, 400, { error: "Brand name is required" });
    const existing = (db.settings.brands || []).find((item) => item.id === payload.id || item.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.name = name;
      existing.updatedAt = nowIso();
      log(db, "admin", "brand_updated", { brandId: existing.id, name });
    } else {
      db.settings.brands.push({ id: uid("br_"), name, updatedAt: nowIso() });
      log(db, "admin", "brand_created", { name });
    }
    await writeDb(db);
    return json(res, 200, { brands: publicBrands(db) });
  }

  if (route === "/api/admin/settings/brands/delete" && method === "POST") {
    if (!requirePermission(req, res, db, "catalog.edit")) return;
    const payload = await readJson(req);
    if ((db.settings.models || []).some((item) => item.brandId === payload.id)) {
      return json(res, 409, { error: "Delete linked models before deleting this brand" });
    }
    const index = (db.settings.brands || []).findIndex((item) => item.id === payload.id);
    if (index < 0) return json(res, 404, { error: "Brand not found" });
    const [brand] = db.settings.brands.splice(index, 1);
    log(db, "admin", "brand_deleted", { brandId: brand.id, name: brand.name });
    await writeDb(db);
    return json(res, 200, { ok: true });
  }

  if (route === "/api/admin/settings/models" && method === "GET") {
    if (!requirePermission(req, res, db, "catalog.view")) return;
    return json(res, 200, { brands: publicBrands(db), models: publicModels(db) });
  }

  if (route === "/api/admin/settings/models/save" && method === "POST") {
    if (!requirePermission(req, res, db, "catalog.edit")) return;
    const payload = await readJson(req);
    const brandId = String(payload.brandId || "");
    const name = String(payload.name || "").trim();
    const manualFileDataUrl = String(payload.manualFileDataUrl || "");
    if (!brandId) return json(res, 400, { error: "Brand is required" });
    if (!name) return json(res, 400, { error: "Model name is required" });
    const brandExists = (db.settings.brands || []).some((item) => item.id === brandId);
    if (!brandExists) return json(res, 400, { error: "Selected brand is invalid" });
    const existing = (db.settings.models || []).find((item) =>
      item.id === payload.id || (item.brandId === brandId && item.name.toLowerCase() === name.toLowerCase()));
    if (existing) {
      existing.brandId = brandId;
      existing.name = name;
      if (manualFileDataUrl) {
        deleteUploadUrl(existing.manualUrl);
        existing.manualUrl = saveManualPdfDataUrl(manualFileDataUrl, existing.id);
      }
      existing.updatedAt = nowIso();
      log(db, "admin", "model_updated", { modelId: existing.id, name });
    } else {
      const id = uid("mdl_");
      db.settings.models.push({
        id,
        brandId,
        name,
        manualUrl: saveManualPdfDataUrl(manualFileDataUrl, id),
        updatedAt: nowIso(),
      });
      log(db, "admin", "model_created", { brandId, name });
    }
    await writeDb(db);
    return json(res, 200, { brands: publicBrands(db), models: publicModels(db) });
  }

  if (route === "/api/admin/settings/models/delete" && method === "POST") {
    if (!requirePermission(req, res, db, "catalog.edit")) return;
    const payload = await readJson(req);
    const index = (db.settings.models || []).findIndex((item) => item.id === payload.id);
    if (index < 0) return json(res, 404, { error: "Model not found" });
    const [model] = db.settings.models.splice(index, 1);
    deleteUploadUrl(model.manualUrl);
    log(db, "admin", "model_deleted", { modelId: model.id, name: model.name });
    await writeDb(db);
    return json(res, 200, { ok: true });
  }

  if (route === "/api/admin/cars" && method === "GET") {
    if (!requirePermission(req, res, db, "catalog.view")) return;
    return json(res, 200, db.cars);
  }

  if (route === "/api/admin/cars/template.xlsx" && method === "GET") {
    if (!requirePermission(req, res, db, "catalog.view")) return;
    const buffer = await buildCarsTemplateWorkbook(db);
    res.writeHead(200, {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="cars-template.xlsx"',
    });
    return res.end(Buffer.from(buffer));
  }

  if (route === "/api/admin/cars/import" && method === "POST") {
    if (!requirePermission(req, res, db, "catalog.edit")) return;
    const payload = await readJson(req);
    const rawCars = Array.isArray(payload.rows) ? payload.rows
      : payload.fileBase64 ? parseCarsWorkbook(payload.fileBase64)
      : parseCars(payload.content);
    const cars = rawCars.map(toCarRecord).filter(hasCarContent);
    if (!cars.length) return json(res, 400, { error: "No valid rows found in the import file" });
    try {
      validateCarsOrThrow(db, cars);
    } catch (error) {
      return json(res, 400, {
        error: "Car import validation failed",
        details: error.validationErrors || [error.message],
      });
    }
    upsertCars(db, cars);
    log(db, "admin", "cars_imported", { count: cars.length });
    await writeDb(db);
    return json(res, 200, { imported: cars.length, cars: db.cars });
  }

  if (route === "/api/admin/cars/save" && method === "POST") {
    if (!requirePermission(req, res, db, "catalog.edit")) return;
    const payload = await readJson(req);
    const car = toCarRecord(payload);
    if (!car.vin) return json(res, 400, { error: "VIN is required" });
    const validationErrors = validateCarRecord(db, car, "car");
    if (validationErrors.length) {
      return json(res, 400, {
        error: "Car validation failed",
        details: validationErrors,
      });
    }
    upsertCars(db, [car]);
    log(db, "admin", "car_saved", { vin: car.vin });
    await writeDb(db);
    return json(res, 200, { car, cars: db.cars });
  }

  if (route === "/api/admin/qr/generate" && method === "POST") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    const payload = await readJson(req);
    const count = Math.min(Math.max(Number(payload.count || 1), 1), 100);
    const generated = await Promise.all(Array.from({ length: count }, async () => {
      const token = uid("qr_");
      const url = publicTokenUrl(token);
      return {
        id: uid("q_"),
        token,
        url,
        qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 420 }),
        status: "draft",
        vin: "",
        generatedAt: nowIso(),
      };
    }));
    log(db, "admin", "qr_draft_generated", { count });
    await writeDb(db);
    return json(res, 200, generated);
  }

  if (route === "/api/admin/qr/commit" && method === "POST") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    const payload = await readJson(req);
    const tokens = Array.isArray(payload.tokens) ? payload.tokens.map((token) => String(token || "").trim()).filter(Boolean) : [];
    const createPrintTask = Boolean(payload.createPrintTask);
    if (!tokens.length) return json(res, 400, { error: "Select at least one QR token" });
    const committed = [];
    const now = nowIso();
    for (const token of tokens) {
      if (db.qrTokens.some((item) => item.token === token)) continue;
      const url = publicTokenUrl(token);
      committed.push({
        id: uid("q_"),
        token,
        url,
        qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 420 }),
        status: "printed",
        vin: "",
        createdAt: now,
        printedAt: now,
        updatedAt: now,
      });
    }
    if (!committed.length) return json(res, 200, { inserted: 0, tokens: [], printTask: null });
    db.qrTokens.unshift(...committed);
    let printTask = null;
    if (createPrintTask) {
      const actor = getSessionUser(req, db);
      printTask = normalizeQrPrintTask({
        id: uid("qpt_"),
        tokens: committed.map((item) => item.token),
        count: committed.length,
        status: "queued",
        createdBy: actor?.displayName || actor?.username || "admin",
        source: "qr_print_and_save",
        createdAt: now,
        updatedAt: now,
      });
      db.qrPrintTasks.unshift(printTask);
      db.qrPrintTasks = db.qrPrintTasks.slice(0, 200);
      log(db, printTask.createdBy || "admin", "qr_print_task_created", {
        taskId: printTask.id,
        count: printTask.count,
      });
    }
    log(db, "admin", "qr_batch_committed", { count: committed.length });
    await writeDb(db);
    return json(res, 200, {
      inserted: committed.length,
      tokens: committed.map((item) => item.token),
      printTask,
    });
  }

  if (route === "/api/admin/qr" && method === "GET") {
    if (!requirePermission(req, res, db, "qr.view")) return;
    return json(res, 200, storedQrTokens(db));
  }

  if (route === "/api/admin/qr/print-tasks" && method === "GET") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    return json(res, 200, db.qrPrintTasks || []);
  }

  if (route === "/api/admin/qr/print-tasks/status" && method === "POST") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    const payload = await readJson(req);
    const taskId = String(payload.taskId || "").trim();
    const status = String(payload.status || "").trim();
    const allowed = new Set(["queued", "print_dialog_opened", "completed"]);
    if (!taskId) return json(res, 400, { error: "Print task ID is required" });
    if (!allowed.has(status)) return json(res, 400, { error: "Unknown print task status" });
    const task = (db.qrPrintTasks || []).find((item) => item.id === taskId);
    if (!task) return json(res, 404, { error: "Print task not found" });
    task.status = status;
    task.updatedAt = nowIso();
    if (status === "completed") task.completedAt = task.updatedAt;
    log(db, "admin", "qr_print_task_status_updated", { taskId, status });
    await writeDb(db);
    return json(res, 200, { task });
  }

  if (route === "/api/admin/qr/rebase" && method === "POST") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    const payload = await readJson(req);
    const baseUrl = String(payload.publicBaseUrl || PUBLIC_BASE_URL).replace(/\/+$/, "");
    const stored = storedQrTokens(db);
    for (const qr of stored) {
      qr.url = `${baseUrl}/activate?t=${encodeURIComponent(qr.token)}`;
      qr.qrDataUrl = await QRCode.toDataURL(qr.url, { margin: 1, width: 420 });
      qr.rebasedAt = nowIso();
    }
    db.settings.publicBaseUrl = baseUrl;
    log(db, "admin", "qr_rebased", { count: stored.length, baseUrl });
    await writeDb(db);
    return json(res, 200, { updated: stored.length, publicBaseUrl: baseUrl });
  }

  if (route === "/api/admin/qr/status" && method === "POST") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    const payload = await readJson(req);
    const token = String(payload.token || "").trim();
    const status = String(payload.status || "").trim();
    const allowed = new Set(["printed", "linked_to_vin", "activated", "lost", "replaced"]);
    if (!allowed.has(status)) return json(res, 400, { error: "Unknown QR status" });
    const qr = storedQrTokens(db).find((item) => item.token === token);
    if (!qr) return json(res, 404, { error: "QR token not found" });
    qr.status = status;
    qr.updatedAt = nowIso();
    if (status === "printed" && !qr.printedAt) qr.printedAt = nowIso();
    if (status !== "printed") delete qr.printedAt;
    if (status === "lost" || status === "replaced") qr.flaggedAt = nowIso();
    else delete qr.flaggedAt;
    log(db, "admin", "qr_status_updated", { token, status });
    await writeDb(db);
    return json(res, 200, { qr });
  }

  if (route === "/api/admin/qr/bulk-status" && method === "POST") {
    if (!requirePermission(req, res, db, "qr.manage")) return;
    const payload = await readJson(req);
    const status = String(payload.status || "").trim();
    const tokens = Array.isArray(payload.tokens) ? payload.tokens.map((token) => String(token || "").trim()).filter(Boolean) : [];
    const allowed = new Set(["printed", "linked_to_vin", "activated", "lost", "replaced"]);
    if (!allowed.has(status)) return json(res, 400, { error: "Unknown QR status" });
    if (!tokens.length) return json(res, 400, { error: "Select at least one QR token" });
    const updated = [];
    for (const token of tokens) {
      const qr = storedQrTokens(db).find((item) => item.token === token);
      if (!qr) continue;
      qr.status = status;
      qr.updatedAt = nowIso();
      if (status === "printed" && !qr.printedAt) qr.printedAt = nowIso();
      if (status !== "printed") delete qr.printedAt;
      if (status === "lost" || status === "replaced") qr.flaggedAt = nowIso();
      else delete qr.flaggedAt;
      updated.push(qr.token);
    }
    log(db, "admin", "qr_bulk_status_updated", { status, count: updated.length });
    await writeDb(db);
    return json(res, 200, { updated: updated.length, tokens: updated, status });
  }

  if (route === "/api/admin/activations" && method === "GET") {
    if (!requirePermission(req, res, db, "activations.view")) return;
    return json(res, 200, db.activations.map((activation) => ({
      ...activation,
      car: db.cars.find((item) => item.vin === activation.vin) || null,
    })));
  }

  if (route === "/api/admin/audit-log" && method === "GET") {
    if (!requirePermission(req, res, db, "security.manage")) return;
    return json(res, 200, db.auditLog);
  }

  if (route === "/api/admin/export/cars.csv" && method === "GET") {
    if (!requirePermission(req, res, db, "reports.export")) return;
    return csv(res, "cars.csv", [
      ["VIN", "Engine", "Brand", "Model", "Year", "Color", "WarrantyMonths", "Status"],
      ...db.cars.map((car) => [
        car.vin,
        car.engineNumber,
        car.brand,
        car.model,
        car.year,
        car.color,
        car.warrantyMonths,
        car.status,
      ]),
    ]);
  }

  if (route === "/api/admin/export/reports/cars.xlsx" && method === "GET") {
    if (!requirePermission(req, res, db, "reports.export")) return;
    const rows = filteredCarsReport(db, {
      q: url.searchParams.get("q") || "",
      activationStatus: url.searchParams.get("activationStatus") || "",
      carStatus: url.searchParams.get("carStatus") || "",
    }).map(({ car, activation, status }) => ({
      vin: car.vin,
      engineNumber: car.engineNumber,
      brand: car.brand,
      model: car.model,
      year: car.year,
      color: car.color,
      warrantyMonths: car.warrantyMonths,
      carStatus: car.status,
      activationStatus: status,
      activationId: activation?.id || "",
      customerName: activation?.customer?.name || "",
      customerPhone: activation?.customer?.phone || "",
      customerEmail: activation?.customer?.email || "",
      customerAddress: activation?.customer?.address || "",
      whatsappVerified: activation?.whatsapp?.verified ? "yes" : "no",
      reviewedAt: activation?.review?.editedAt || "",
      approvedAt: activation?.auditor?.decidedAt || "",
    }));
    return sendWorkbook(res, "cars-report.xlsx", [{
      name: "Cars Report",
      columns: [
        { header: "VIN", key: "vin", width: 20 },
        { header: "Engine", key: "engineNumber", width: 18 },
        { header: "Brand", key: "brand", width: 16 },
        { header: "Model", key: "model", width: 16 },
        { header: "Year", key: "year", width: 12 },
        { header: "Color", key: "color", width: 14 },
        { header: "Warranty months", key: "warrantyMonths", width: 16 },
        { header: "Car status", key: "carStatus", width: 16 },
        { header: "Activation status", key: "activationStatus", width: 20 },
        { header: "Activation ID", key: "activationId", width: 24 },
        { header: "Customer name", key: "customerName", width: 24 },
        { header: "Customer phone", key: "customerPhone", width: 18 },
        { header: "Customer email", key: "customerEmail", width: 26 },
        { header: "Customer address", key: "customerAddress", width: 36 },
        { header: "WhatsApp verified", key: "whatsappVerified", width: 16 },
        { header: "Reviewed at", key: "reviewedAt", width: 24 },
        { header: "Approved at", key: "approvedAt", width: 24 },
      ],
      rows,
    }]);
  }

  if (route === "/api/admin/export/activations.csv" && method === "GET") {
    if (!requirePermission(req, res, db, "reports.export")) return;
    return csv(res, "activations.csv", [
      ["ActivationID", "VIN", "CustomerName", "Phone", "Status", "WhatsAppVerified", "CreatedAt", "ApprovedAt"],
      ...db.activations.map((activation) => [
        activation.id,
        activation.vin,
        activation.customer?.name,
        activation.customer?.phone,
        activation.status,
        activation.whatsapp?.verified ? "yes" : "no",
        activation.createdAt,
        activation.auditor?.decidedAt || "",
      ]),
    ]);
  }

  if (route === "/api/admin/export/reports/customers.xlsx" && method === "GET") {
    if (!requirePermission(req, res, db, "reports.export")) return;
    const rows = filteredCustomersReport(db, {
      q: url.searchParams.get("q") || "",
      status: url.searchParams.get("status") || "",
      whatsapp: url.searchParams.get("whatsapp") || "",
    }).map(({ activation, car, review }) => {
      const customer = review.customer || activation.customer || {};
      return {
        activationId: activation.id,
        vin: activation.vin,
        carStatus: car?.status || "",
        activationStatus: activation.status,
        customerName: customer.fullName || customer.name || "",
        customerMobile: customer.mobile || customer.phone || "",
        customerEmail: customer.email || "",
        customerAddressLine1: customer.addressLine1 || "",
        customerNeighborhood: customer.neighborhood || "",
        customerCity: customer.city || "",
        customerGovernorate: customer.governorate || "",
        customerAddress: customer.fullAddress || customer.address || "",
        whatsappVerified: activation.whatsapp?.verified ? "yes" : "no",
        whatsappPhone: activation.whatsapp?.verifiedPhone || "",
        customerLanguage: customer.language || "",
        customerEntityType: customer.entityType || "",
        mobileVerified: customer.mobileVerified ? "yes" : "no",
        reviewedAt: activation.review?.editedAt || "",
        approvedAt: activation.auditor?.decidedAt || "",
        auditorNotes: activation.auditor?.notes || "",
      };
    });
    return sendWorkbook(res, "customers-report.xlsx", [{
      name: "Customers Report",
      columns: [
        { header: "Activation ID", key: "activationId", width: 24 },
        { header: "VIN", key: "vin", width: 20 },
        { header: "Car status", key: "carStatus", width: 16 },
        { header: "Activation status", key: "activationStatus", width: 20 },
        { header: "Customer name", key: "customerName", width: 24 },
        { header: "Customer mobile", key: "customerMobile", width: 18 },
        { header: "Customer email", key: "customerEmail", width: 26 },
        { header: "Address line 1", key: "customerAddressLine1", width: 24 },
        { header: "Neighborhood", key: "customerNeighborhood", width: 20 },
        { header: "City", key: "customerCity", width: 18 },
        { header: "Governorate", key: "customerGovernorate", width: 18 },
        { header: "Customer address", key: "customerAddress", width: 36 },
        { header: "WhatsApp verified", key: "whatsappVerified", width: 16 },
        { header: "WhatsApp phone", key: "whatsappPhone", width: 18 },
        { header: "Customer language", key: "customerLanguage", width: 16 },
        { header: "Customer type", key: "customerEntityType", width: 16 },
        { header: "Mobile verified", key: "mobileVerified", width: 16 },
        { header: "Reviewed at", key: "reviewedAt", width: 24 },
        { header: "Approved at", key: "approvedAt", width: 24 },
        { header: "Auditor notes", key: "auditorNotes", width: 40 },
      ],
      rows,
    }]);
  }

  if (route === "/api/admin/export/reports/qr.xlsx" && method === "GET") {
    if (!requirePermission(req, res, db, "reports.export")) return;
    const rows = filteredQrReport(db, {
      q: url.searchParams.get("q") || "",
      status: url.searchParams.get("status") || "",
      linked: url.searchParams.get("linked") || "",
    }).map((qr) => ({
      token: qr.token,
      vin: qr.vin || "",
      status: qr.status,
      url: qr.url,
      createdAt: qr.createdAt || "",
      printedAt: qr.printedAt || "",
      linkedAt: qr.linkedAt || "",
      linkedBy: qr.linkedBy || "",
      rebasedAt: qr.rebasedAt || "",
      updatedAt: qr.updatedAt || "",
    }));
    return sendWorkbook(res, "qr-report.xlsx", [{
      name: "QR Report",
      columns: [
        { header: "Token", key: "token", width: 24 },
        { header: "VIN", key: "vin", width: 20 },
        { header: "Status", key: "status", width: 16 },
        { header: "URL", key: "url", width: 40 },
        { header: "Created at", key: "createdAt", width: 24 },
        { header: "Printed at", key: "printedAt", width: 24 },
        { header: "Linked at", key: "linkedAt", width: 24 },
        { header: "Linked by", key: "linkedBy", width: 18 },
        { header: "Rebased at", key: "rebasedAt", width: 24 },
        { header: "Updated at", key: "updatedAt", width: 24 },
      ],
      rows,
    }]);
  }

  if ((route === "/api/admin/export/reports/auditor.xlsx" || route === "/api/admin/export/reports/audit.xlsx") && method === "GET") {
    if (!requirePermission(req, res, db, "reports.export")) return;
    const rows = filteredAuditorReport(db, {
      q: url.searchParams.get("q") || "",
      decision: url.searchParams.get("decision") || "",
      reviewer: url.searchParams.get("reviewer") || "",
      status: url.searchParams.get("status") || "",
    }).map((activation) => {
      const review = activation.review || {};
      const auditor = activation.auditor || {};
      const customer = review.customer || activation.customer || {};
      const car = review.car || db.cars.find((item) => item.vin === activation.vin) || {};
      const original = review.original || {};
      const changedFields = ["customer", "car", "ocr"].reduce((count, section) => {
        const originalSection = original[section] || {};
        const reviewSection = review[section] || {};
        return count + Object.keys(reviewSection).filter((key) => String(reviewSection[key] ?? "") !== String(originalSection[key] ?? "")).length;
      }, 0);
      return {
        activationId: activation.id,
        vin: activation.vin,
        reviewer: auditor.by || review.by || "",
        decision: activation.status,
        reviewedAt: review.editedAt || "",
        decidedAt: auditor.decidedAt || "",
        changedFields,
        customerName: customer.name || "",
        customerPhone: customer.phone || "",
        car: `${car.brand || ""} ${car.model || ""} ${car.year || ""}`.trim(),
        notes: auditor.notes || review.notes || "",
      };
    });
    return sendWorkbook(res, "auditor-report.xlsx", [{
      name: "Auditor Report",
      columns: [
        { header: "Activation ID", key: "activationId", width: 24 },
        { header: "VIN", key: "vin", width: 20 },
        { header: "Reviewer", key: "reviewer", width: 18 },
        { header: "Decision", key: "decision", width: 16 },
        { header: "Reviewed at", key: "reviewedAt", width: 24 },
        { header: "Decided at", key: "decidedAt", width: 24 },
        { header: "Changed fields", key: "changedFields", width: 16 },
        { header: "Customer name", key: "customerName", width: 24 },
        { header: "Customer phone", key: "customerPhone", width: 18 },
        { header: "Car", key: "car", width: 28 },
        { header: "Notes", key: "notes", width: 40 },
      ],
      rows,
    }]);
  }

  if (route === "/api/pdi/link" && method === "POST") {
    if (!requirePermission(req, res, db, "pdi.link")) return;
    const payload = await readJson(req);
    const token = String(payload.token || "").trim();
    const vin = normalizeVin(payload.vin);
    const qr = storedQrTokens(db).find((item) => item.token === token);
    const car = db.cars.find((item) => item.vin === vin);
    if (!qr) return json(res, 404, { error: "QR token not found" });
    if (!car) return json(res, 404, { error: "VIN not found in uploaded car data" });
    if (qr.status !== "printed") {
      return json(res, 409, { error: `QR token cannot be linked from status ${qr.status}` });
    }
    const alreadyLinked = storedQrTokens(db).find((item) => item.vin === vin && item.token !== token);
    if (alreadyLinked) return json(res, 409, { error: "VIN already linked to another QR token" });
    if (db.activations.find((item) => item.vin === vin && item.status === "approved")) {
      return json(res, 409, { error: "VIN already activated" });
    }
    qr.vin = vin;
    qr.status = "linked_to_vin";
    qr.linkedAt = nowIso();
    qr.linkedBy = payload.pdiUser || "pdi_user";
    car.status = "linked_to_qr";
    log(db, qr.linkedBy, "pdi_linked_qr_to_vin", { token, vin });
    await writeDb(db);
    return json(res, 200, { qr, car });
  }

  if (route === "/api/customer/lookup" && method === "GET") {
    const token = url.searchParams.get("token");
    const vin = normalizeVin(url.searchParams.get("vin") || "");
    let car = null;
    let qr = null;
    if (token) {
      qr = storedQrTokens(db).find((item) => item.token === token);
      if (!qr) return json(res, 404, { error: "QR token not found" });
      const blockedStatus = getBlockedCustomerQrStatus(qr.status);
      if (blockedStatus) {
        return json(res, 409, {
          error: "QR token cannot be used for customer activation",
          code: "qr_status_blocked",
          qrStatus: blockedStatus,
        });
      }
      if (!qr.vin) return json(res, 409, { error: "QR token is not linked to a VIN yet" });
      car = db.cars.find((item) => item.vin === qr.vin);
    } else if (vin) {
      car = db.cars.find((item) => item.vin === vin);
    }
    if (!car) return json(res, 404, { error: "Car not found" });
    return json(res, 200, { car, qr });
  }

  if (route === "/api/customer/activation" && method === "POST") {
    const payload = await readJson(req);
    const vin = normalizeVin(payload.vin);
    const car = db.cars.find((item) => item.vin === vin);
    if (!car) return json(res, 404, { error: "VIN not found" });
    const duplicate = db.activations.find((item) => item.vin === vin && item.status !== "rejected");
    if (duplicate) return json(res, 409, { error: "Activation already exists for this VIN", activation: duplicate });
    const customerEmail = String(payload.customer?.email || "").trim();
    if (customerEmail && !isValidEmailAddress(customerEmail)) return json(res, 400, { error: "Invalid customer email" });
    if (!payload.customer?.mobileVerified) return json(res, 400, { error: "Mobile number must be verified" });
    const customerMobile = normalizeDigits(payload.customer?.mobile || payload.customer?.phone || "");
    const mobileVerificationId = String(payload.customer?.mobileVerificationId || "").trim();
    const verificationLookup = findVerifiedMobileVerification(db, mobileVerificationId, customerMobile);
    if (verificationLookup.error) {
      return json(res, verificationLookup.status || 400, { error: verificationLookup.error });
    }
    const verificationRecord = verificationLookup.record;
    const addressLine1 = String(payload.customer?.addressLine1 || "").trim();
    const neighborhood = String(payload.customer?.neighborhood || "").trim();
    const city = String(payload.customer?.city || "").trim();
    const governorate = String(payload.customer?.governorate || "").trim();
    const fullAddress = [addressLine1, neighborhood, city, governorate].filter(Boolean).join(", ");
    const customerName = String(payload.customer?.fullName || payload.customer?.name || "").trim();
    const verifiedAt = verificationRecord.verifiedAt || nowIso();

    const activationId = uid("act_");
    const savedDocs = {};
    for (const [docType, dataUrl] of Object.entries(payload.documents || {})) {
      savedDocs[docType] = saveDataUrl(dataUrl, activationId, docType);
    }
    const activation = {
      id: activationId,
      vin,
      token: payload.token || "",
      status: "pending_auditor_review",
      customer: {
        language: String(payload.customer?.language || "en"),
        entityType: String(payload.customer?.entityType || "individual"),
        fullName: customerName,
        name: customerName,
        mobile: customerMobile,
        phone: customerMobile,
        email: customerEmail,
        addressLine1,
        neighborhood,
        city,
        governorate,
        fullAddress,
        address: fullAddress,
        mobileVerified: true,
        mobileVerifiedAt: verifiedAt,
        mobileVerificationId: verificationRecord.id,
      },
      documents: savedDocs,
      ocr: await localOcrFirstPass(savedDocs),
      whatsapp: {
        token: "",
        verified: true,
        verifiedPhone: verificationRecord.mobile || customerMobile,
        verifiedAt,
        expiresAt: "",
        verificationId: verificationRecord.id,
        verificationSource: "mobile_verification",
      },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    verificationRecord.activationId = activationId;
    verificationRecord.consumedAt = nowIso();
    verificationRecord.updatedAt = verificationRecord.consumedAt;
    db.activations.unshift(activation);
    car.status = "pending_customer_activation";
    log(db, "customer", "activation_created", { activationId, vin });
    await writeDb(db);
    await notifyActivationCreated(db, activation).catch(async (error) => {
      log(db, "smtp", "activation_created_email_failed", { activationId, error: error.message });
      await writeDb(db).catch(() => null);
    });
    return json(res, 201, { activation });
  }

  if (route === "/api/whatsapp/webhook" && method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && challenge && token === WHATSAPP_VERIFY_TOKEN) return text(res, 200, challenge);
    if (mode === "subscribe") return text(res, 403, "Invalid verify token");
    return text(res, 200, "WhatsApp webhook ready");
  }

  if (route === "/api/whatsapp/webhook" && method === "POST") {
    const { body, payload } = await readJsonWithRawBody(req);
    if (!validWhatsAppSignature(body, req.headers["x-hub-signature-256"])) {
      return json(res, 401, { error: "Invalid WhatsApp signature" });
    }
    const messages = [];
    if (payload.from && payload.text) messages.push({ from: payload.from, text: payload.text });
    const entry = payload.entry || [];
    for (const item of entry) {
      for (const change of item.changes || []) {
        for (const msg of change.value?.messages || []) {
          messages.push({ from: msg.from, text: msg.text?.body || "" });
        }
      }
    }
    const verified = [];
    for (const message of messages) {
      const textBody = String(message.text || "").trim().toUpperCase();
      const textCode = extractOtpCode(textBody);
      const mobileMessage = normalizeMobileNumber(message.from || "");
      const mobileVerification = (db.mobileVerifications || []).find((item) => {
        return !item.verified
          && (String(item.code || "").toUpperCase() === textBody || String(item.code || "") === textCode || String(item.code || "") === extractOtpCode(message.text || ""))
          && mobileNumbersMatch(item.mobile || "", mobileMessage);
      });
      if (mobileVerification) {
        if (new Date(mobileVerification.expiresAt).getTime() < Date.now()) {
          mobileVerification.updatedAt = nowIso();
          continue;
        }
        mobileVerification.verified = true;
        mobileVerification.verifiedAt = nowIso();
        mobileVerification.updatedAt = nowIso();
        log(db, "whatsapp_webhook", "mobile_verified", {
          verificationId: mobileVerification.id,
          from: mobileMessage,
        });
        continue;
      }
      const activation = db.activations.find((item) => item.whatsapp?.token?.toUpperCase() === textBody);
      if (!activation) continue;
      if (new Date(activation.whatsapp.expiresAt).getTime() < Date.now()) {
        activation.status = "whatsapp_expired";
        activation.updatedAt = nowIso();
        continue;
      }
      activation.whatsapp.verified = true;
      activation.whatsapp.verifiedPhone = normalizeDigits(message.from || "");
      activation.whatsapp.verifiedAt = nowIso();
      activation.whatsapp.verificationSource = activation.whatsapp.verificationSource || "legacy_activation_token";
      activation.status = "pending_auditor_review";
      activation.updatedAt = nowIso();
      verified.push(activation.id);
      log(db, "whatsapp_webhook", "whatsapp_verified", {
        activationId: activation.id,
        from: activation.whatsapp.verifiedPhone,
      });
    }
    await writeDb(db);
    return json(res, 200, { received: messages.length, verified });
  }

  if (route === "/api/auditor/decision" && method === "POST") {
    if (!requirePermission(req, res, db, "activations.review")) return;
    const payload = await readJson(req);
    const activation = db.activations.find((item) => item.id === payload.activationId);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    const decision = payload.decision === "approve" ? "approved" : "rejected";
    if (decision === "approved" && !activation.whatsapp?.verified) {
      return json(res, 409, { error: "WhatsApp verification is still pending for this activation" });
    }
    if (decision === "approved" && !normalizeDateOnly(activation.review?.car?.warrantyStartDate || activation.warrantyStartDate || "")) {
      return json(res, 409, { error: "Warranty start date is required before approval" });
    }
    activation.status = decision;
    activation.auditor = {
      by: payload.auditor || "auditor",
      notes: payload.notes || activation.review?.notes || "",
      decidedAt: nowIso(),
      review: activation.review || null,
    };
    activation.updatedAt = nowIso();
    const car = db.cars.find((item) => item.vin === activation.vin);
    if (decision === "approved" && car && activation.review?.car) {
      const reviewedCar = activation.review.car;
      car.brand = reviewedCar.brand || car.brand;
      car.model = reviewedCar.model || car.model;
      car.year = reviewedCar.year || car.year;
      car.color = reviewedCar.color || car.color;
      car.engineNumber = reviewedCar.engineNumber || car.engineNumber;
      car.warrantyMonths = reviewedCar.warrantyMonths || car.warrantyMonths;
      car.warrantyStartDate = normalizeDateOnly(reviewedCar.warrantyStartDate || car.warrantyStartDate || "");
      activation.warrantyStartDate = car.warrantyStartDate;
      car.status = "activated";
      car.updatedAt = nowIso();
    }
    if (car) car.status = decision === "approved" ? "activated" : "activation_rejected";
    if (activation.token) {
      const qr = storedQrTokens(db).find((item) => item.token === activation.token);
      if (qr && decision === "approved") qr.status = "activated";
    }
    log(db, activation.auditor.by, `activation_${decision}`, { activationId: activation.id, vin: activation.vin });
    await writeDb(db);
    await notifyActivationDecision(db, activation, decision).catch(async (error) => {
      log(db, "smtp", "activation_decision_email_failed", { activationId: activation.id, decision, error: error.message });
      await writeDb(db).catch(() => null);
    });
    return json(res, 200, activation);
  }

  if (route === "/api/admin/activations/resend-notifications" && method === "POST") {
    if (!requirePermission(req, res, db, "activations.review")) return;
    const payload = await readJson(req);
    const activation = db.activations.find((item) => item.id === payload.activationId);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    const results = {};
    if (activation.customer?.email || db.settings?.smtp?.auditorRecipients) {
      results.created = await notifyActivationCreated(db, activation);
    }
    if (activation.status === "approved" || activation.status === "rejected") {
      results.decision = await notifyActivationDecision(db, activation, activation.status);
    }
    activation.notifications = {
      ...(activation.notifications || {}),
      lastResentAt: nowIso(),
    };
    await writeDb(db);
    return json(res, 200, { activationId: activation.id, results });
  }

  if (route === "/api/admin/activations/resend-customer-email" && method === "POST") {
    if (!requirePermission(req, res, db, "activations.review")) return;
    const payload = await readJson(req);
    const activation = db.activations.find((item) => item.id === payload.activationId);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    if (!activation.customer?.email) return json(res, 400, { error: "Customer email is missing" });
    const createdTemplate = renderSmtpTemplate(db, "activationCreatedCustomer", buildMailVariables(db, activation));
    const decisionTemplate = renderSmtpTemplate(db, "activationDecisionCustomer", buildMailVariables(db, activation, {
      decision: activation.status === "approved" ? "approved" : activation.status === "rejected" ? "rejected" : "",
      decisionLabel: activation.status === "approved" ? "approved" : activation.status === "rejected" ? "rejected" : "under review",
    }));
    const useDecisionMail = activation.status === "approved" || activation.status === "rejected";
    const mail = useDecisionMail
      ? {
          subject: decisionTemplate.subject,
          text: decisionTemplate.text,
          html: "",
        }
      : {
          subject: createdTemplate.subject,
          text: createdTemplate.text,
          html: "",
        };
    const result = await sendNotificationMail(db, {
      activationId: activation.id,
      target: "customer_only",
      recipient: activation.customer.email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    activation.notifications = {
      ...(activation.notifications || {}),
      lastCustomerResentAt: nowIso(),
    };
    await writeDb(db);
    return json(res, 200, { activationId: activation.id, result });
  }

  if (route === "/api/auditor/review-save" && method === "POST") {
    if (!requirePermission(req, res, db, "activations.review")) return;
    const payload = await readJson(req);
    const activation = db.activations.find((item) => item.id === payload.activationId);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    const currentCar = db.cars.find((item) => item.vin === activation.vin) || {};
    const reviewCustomer = {
      language: String(payload.customer?.language || activation.customer?.language || "en"),
      entityType: String(payload.customer?.entityType || activation.customer?.entityType || "individual"),
      fullName: String(payload.customer?.fullName || payload.customer?.name || activation.customer?.fullName || activation.customer?.name || "").trim(),
      name: String(payload.customer?.fullName || payload.customer?.name || activation.customer?.fullName || activation.customer?.name || "").trim(),
      mobile: normalizeDigits(payload.customer?.mobile || payload.customer?.phone || activation.customer?.mobile || activation.customer?.phone || ""),
      phone: normalizeDigits(payload.customer?.mobile || payload.customer?.phone || activation.customer?.mobile || activation.customer?.phone || ""),
      email: String(payload.customer?.email || activation.customer?.email || "").trim(),
      addressLine1: String(payload.customer?.addressLine1 || activation.customer?.addressLine1 || "").trim(),
      neighborhood: String(payload.customer?.neighborhood || activation.customer?.neighborhood || "").trim(),
      city: String(payload.customer?.city || activation.customer?.city || "").trim(),
      governorate: String(payload.customer?.governorate || activation.customer?.governorate || "").trim(),
      fullAddress: String(payload.customer?.fullAddress || payload.customer?.address || activation.customer?.fullAddress || activation.customer?.address || "").trim(),
      address: String(payload.customer?.fullAddress || payload.customer?.address || activation.customer?.fullAddress || activation.customer?.address || "").trim(),
      mobileVerified: Boolean(payload.customer?.mobileVerified ?? activation.customer?.mobileVerified),
      mobileVerifiedAt: String(payload.customer?.mobileVerifiedAt || activation.customer?.mobileVerifiedAt || ""),
    };
    const review = {
      customer: reviewCustomer,
      car: {
        vin: normalizeVin(payload.car?.vin || activation.vin || ""),
        engineNumber: normalizeVin(payload.car?.engineNumber || ""),
        brand: String(payload.car?.brand || "").trim(),
        model: String(payload.car?.model || "").trim(),
        year: String(payload.car?.year || "").trim(),
        color: String(payload.car?.color || "").trim(),
        warrantyMonths: Number(payload.car?.warrantyMonths || 0) || currentCar.warrantyMonths || 36,
        warrantyStartDate: normalizeDateOnly(payload.car?.warrantyStartDate || activation.warrantyStartDate || currentCar.warrantyStartDate || ""),
      },
      ocr: {
        ...(payload.ocr || {}),
      },
      notes: String(payload.notes || "").trim(),
      by: payload.auditor || "auditor",
      editedAt: nowIso(),
    };
    review.original = {
      customer: { ...(activation.customer || {}) },
      car: { ...currentCar },
      ocr: { ...(activation.ocr || {}) },
    };
    activation.review = review;
    activation.warrantyStartDate = review.car.warrantyStartDate;
    activation.customerEdited = review.customer;
    activation.carEdited = review.car;
    activation.ocrEdited = review.ocr;
    activation.updatedAt = nowIso();
    log(db, review.by, "activation_review_saved", { activationId: activation.id, vin: activation.vin });
    await writeDb(db);
    return json(res, 200, { activation });
  }

  if (route === "/api/customer/certificate" && method === "GET") {
    const id = url.searchParams.get("id");
    const activation = db.activations.find((item) => item.id === id);
    if (!activation || activation.status !== "approved") return text(res, 404, "Approved activation not found");
    const car = db.cars.find((item) => item.vin === activation.vin) || {};
    return writeCertificatePdf(res, activation, car);
  }

  if (route === "/api/customer/status" && method === "GET") {
    const id = url.searchParams.get("id");
    const activation = db.activations.find((item) => item.id === id);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    const car = db.cars.find((item) => item.vin === activation.vin) || {};
    const whatsappStatus = getCustomerWhatsappStatus(activation);
    return json(res, 200, {
      id: activation.id,
      status: activation.status,
      vin: activation.vin,
      customerName: activation.customer?.name || "",
      whatsappVerified: Boolean(activation.whatsapp?.verified),
      whatsappStatus: whatsappStatus.state,
      whatsappStatusLabel: whatsappStatus.label,
      vehicle: {
        brand: car.brand || "",
        model: car.model || "",
        year: car.year || "",
        color: car.color || "",
        warrantyMonths: car.warrantyMonths || 36,
        manualUrl: resolveModelManualUrl(db, car),
      },
      certificateUrl: activation.status === "approved" ? `/api/customer/certificate?id=${encodeURIComponent(activation.id)}` : "",
      auditorNotes: activation.status === "rejected" ? activation.auditor?.notes || "" : "",
      updatedAt: activation.updatedAt,
    });
  }

  return json(res, 404, { error: "API route not found" });
}

function serveStatic(req, res, url) {
  let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
  if (["/admin", "/admin/import", "/admin/brands", "/admin/models", "/admin/security", "/admin/notifications", "/admin/reports", "/admin/reports/cars", "/admin/reports/customers", "/admin/reports/qr", "/admin/reports/auditor", "/admin/reports/audit", "/auditor", "/qr", "/qr/new", "/qr/manage", "/pdi", "/activate", "/status", "/login"].includes(filePath)) filePath = "/index.html";
  if (filePath.startsWith("/uploads/")) {
    const uploadPath = path.normalize(path.join(ROOT, filePath));
    if (!uploadPath.startsWith(UPLOAD_DIR)) return text(res, 403, "Forbidden");
    if (!fs.existsSync(uploadPath)) return text(res, 404, "Not found");
    res.writeHead(200, { "Content-Type": MIME[path.extname(uploadPath)] || "application/octet-stream" });
    return fs.createReadStream(uploadPath).pipe(res);
  }
  const fullPath = path.normalize(path.join(PUBLIC_DIR, filePath));
  if (!fullPath.startsWith(PUBLIC_DIR)) return text(res, 403, "Forbidden");
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) return text(res, 404, "Not found");
  res.writeHead(200, { "Content-Type": MIME[path.extname(fullPath)] || "application/octet-stream" });
  fs.createReadStream(fullPath).pipe(res);
}

async function start() {
  await ensureStore();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, PUBLIC_BASE_URL);
      if (url.pathname.startsWith("/api/")) {
        if (!enforceRateLimit(req, res, url.pathname)) return;
        return await handleApi(req, res, url);
      }
      return serveStatic(req, res, url);
    } catch (error) {
      console.error(error);
      return json(res, 500, { error: error.message || "Server error" });
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`${APP_BRAND} running at http://${HOST}:${PORT}`);
    console.log(`Public base URL: ${PUBLIC_BASE_URL}`);
    console.log(`Storage: ${pgPool ? "PostgreSQL" : "JSON file"}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
