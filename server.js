const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const QRCode = require("qrcode");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`;
const WHATSAPP_NUMBER = process.env.WHATSAPP_NUMBER || "201000000000";
const STAFF_KEYS = {
  admin: process.env.ADMIN_KEY || "admin123",
  auditor: process.env.AUDITOR_KEY || "auditor123",
  pdi: process.env.PDI_KEY || "pdi123",
};

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const UPLOAD_DIR = path.join(ROOT, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml; charset=utf-8",
};

function ensureStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    writeDb({
      cars: [],
      qrTokens: [],
      activations: [],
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
      },
    });
  }
}

function readDb() {
  ensureStore();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function text(res, status, body) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(body);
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

function staffOk(req, roles) {
  const role = String(req.headers["x-wam-role"] || "");
  const key = String(req.headers["x-wam-key"] || "");
  return roles.includes(role) && STAFF_KEYS[role] && key === STAFF_KEYS[role];
}

function requireStaff(req, res, roles) {
  if (staffOk(req, roles)) return true;
  json(res, 401, {
    error: `Staff access required: ${roles.join(" or ")}`,
    demoKeys: "Default MVP keys are admin123, auditor123, pdi123. Change them with ADMIN_KEY/AUDITOR_KEY/PDI_KEY.",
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

function normalizeArabic(value = "") {
  return normalizeDigits(value)
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeVin(value = "") {
  return normalizeDigits(value).replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function nowIso() {
  return new Date().toISOString();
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

function localOcrFirstPass(documents) {
  const found = Object.values(documents || {}).filter(Boolean).length;
  return {
    provider: "free-local-first",
    engine: "Tesseract Arabic adapter placeholder",
    confidence: found >= 5 ? "needs_auditor_review" : "missing_documents",
    extracted: {
      customerNameAr: "",
      nationalId: "",
      licenseOwnerNameAr: "",
      plateNumber: "",
      vin: "",
      engineNumber: "",
      invoiceNumber: "",
      purchaseDate: "",
    },
    notes: [
      "MVP stores clean scans and sends them to customer/auditor review.",
      "Install Tesseract Arabic on the onsite server to enable real free OCR in this adapter.",
      "OpenAI OCR is intentionally not used in this free-first build.",
    ],
  };
}

async function handleApi(req, res, url) {
  const db = readDb();
  const method = req.method;
  const route = url.pathname;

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

  if (route === "/api/admin/cars" && method === "GET") {
    if (!requireStaff(req, res, ["admin", "auditor", "pdi"])) return;
    return json(res, 200, db.cars);
  }

  if (route === "/api/admin/cars/import" && method === "POST") {
    if (!requireStaff(req, res, ["admin"])) return;
    const payload = await readJson(req);
    const cars = parseCars(payload.content).map((car) => ({
      id: car.id || uid("car_"),
      vin: normalizeVin(car.vin || car.VIN || car.chassis || car.chassisNumber),
      engineNumber: normalizeVin(car.engineNumber || car.engine || car.motor || ""),
      brand: car.brand || car.make || "",
      model: car.model || "",
      year: car.year || "",
      color: car.color || "",
      warrantyMonths: Number(car.warrantyMonths || car.warranty || 36),
      manualUrl: car.manualUrl || "",
      branch: car.branch || "",
      status: "not_activated",
      createdAt: nowIso(),
    })).filter((car) => car.vin);

    for (const car of cars) {
      const index = db.cars.findIndex((existing) => existing.vin === car.vin);
      if (index >= 0) db.cars[index] = { ...db.cars[index], ...car };
      else db.cars.push(car);
    }
    log(db, "admin", "cars_imported", { count: cars.length });
    writeDb(db);
    return json(res, 200, { imported: cars.length, cars: db.cars });
  }

  if (route === "/api/admin/qr/generate" && method === "POST") {
    if (!requireStaff(req, res, ["admin"])) return;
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
        status: "generated",
        vin: "",
        createdAt: nowIso(),
      };
    }));
    db.qrTokens.unshift(...generated);
    log(db, "admin", "qr_generated", { count });
    writeDb(db);
    return json(res, 200, generated);
  }

  if (route === "/api/admin/qr" && method === "GET") {
    if (!requireStaff(req, res, ["admin", "pdi"])) return;
    return json(res, 200, db.qrTokens);
  }

  if (route === "/api/admin/qr/rebase" && method === "POST") {
    if (!requireStaff(req, res, ["admin"])) return;
    const payload = await readJson(req);
    const baseUrl = String(payload.publicBaseUrl || PUBLIC_BASE_URL).replace(/\/+$/, "");
    for (const qr of db.qrTokens) {
      qr.url = `${baseUrl}/activate?t=${encodeURIComponent(qr.token)}`;
      qr.qrDataUrl = await QRCode.toDataURL(qr.url, { margin: 1, width: 420 });
      qr.rebasedAt = nowIso();
    }
    db.settings.publicBaseUrl = baseUrl;
    log(db, "admin", "qr_rebased", { count: db.qrTokens.length, baseUrl });
    writeDb(db);
    return json(res, 200, { updated: db.qrTokens.length, publicBaseUrl: baseUrl });
  }

  if (route === "/api/admin/activations" && method === "GET") {
    if (!requireStaff(req, res, ["admin", "auditor"])) return;
    return json(res, 200, db.activations);
  }

  if (route === "/api/admin/audit-log" && method === "GET") {
    if (!requireStaff(req, res, ["admin"])) return;
    return json(res, 200, db.auditLog);
  }

  if (route === "/api/admin/export/cars.csv" && method === "GET") {
    if (!requireStaff(req, res, ["admin"])) return;
    return csv(res, "cars.csv", [
      ["VIN", "Engine", "Brand", "Model", "Year", "Color", "WarrantyMonths", "Branch", "Status"],
      ...db.cars.map((car) => [
        car.vin,
        car.engineNumber,
        car.brand,
        car.model,
        car.year,
        car.color,
        car.warrantyMonths,
        car.branch,
        car.status,
      ]),
    ]);
  }

  if (route === "/api/admin/export/activations.csv" && method === "GET") {
    if (!requireStaff(req, res, ["admin"])) return;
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

  if (route === "/api/pdi/link" && method === "POST") {
    if (!requireStaff(req, res, ["pdi", "admin"])) return;
    const payload = await readJson(req);
    const token = String(payload.token || "").trim();
    const vin = normalizeVin(payload.vin);
    const qr = db.qrTokens.find((item) => item.token === token);
    const car = db.cars.find((item) => item.vin === vin);
    if (!qr) return json(res, 404, { error: "QR token not found" });
    if (!car) return json(res, 404, { error: "VIN not found in uploaded car data" });
    if (qr.status !== "generated" && qr.status !== "printed") {
      return json(res, 409, { error: `QR token cannot be linked from status ${qr.status}` });
    }
    const alreadyLinked = db.qrTokens.find((item) => item.vin === vin && item.token !== token);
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
    writeDb(db);
    return json(res, 200, { qr, car });
  }

  if (route === "/api/customer/lookup" && method === "GET") {
    const token = url.searchParams.get("token");
    const vin = normalizeVin(url.searchParams.get("vin") || "");
    let car = null;
    let qr = null;
    if (token) {
      qr = db.qrTokens.find((item) => item.token === token);
      if (!qr) return json(res, 404, { error: "QR token not found" });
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

    const activationId = uid("act_");
    const savedDocs = {};
    for (const [docType, dataUrl] of Object.entries(payload.documents || {})) {
      savedDocs[docType] = saveDataUrl(dataUrl, activationId, docType);
    }
    const whatsappToken = `VERIFY WARRANTY ${crypto.randomInt(100000, 999999)}`;
    const activation = {
      id: activationId,
      vin,
      token: payload.token || "",
      status: "pending_whatsapp_verification",
      customer: {
        name: payload.customer?.name || "",
        phone: normalizeDigits(payload.customer?.phone || ""),
        email: payload.customer?.email || "",
      },
      documents: savedDocs,
      ocr: localOcrFirstPass(savedDocs),
      whatsapp: {
        token: whatsappToken,
        verified: false,
        verifiedPhone: "",
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    db.activations.unshift(activation);
    car.status = "pending_customer_activation";
    log(db, "customer", "activation_created", { activationId, vin });
    writeDb(db);
    const whatsappText = encodeURIComponent(whatsappToken);
    return json(res, 201, {
      activation,
      whatsappUrl: `https://wa.me/${db.settings.whatsappNumber || WHATSAPP_NUMBER}?text=${whatsappText}`,
    });
  }

  if (route === "/api/whatsapp/webhook" && method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && challenge) return text(res, 200, challenge);
    return text(res, 200, "WhatsApp webhook ready");
  }

  if (route === "/api/whatsapp/webhook" && method === "POST") {
    const payload = await readJson(req);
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
      activation.status = "pending_auditor_review";
      activation.updatedAt = nowIso();
      verified.push(activation.id);
      log(db, "whatsapp_webhook", "whatsapp_verified", {
        activationId: activation.id,
        from: activation.whatsapp.verifiedPhone,
      });
    }
    writeDb(db);
    return json(res, 200, { received: messages.length, verified });
  }

  if (route === "/api/auditor/decision" && method === "POST") {
    if (!requireStaff(req, res, ["auditor", "admin"])) return;
    const payload = await readJson(req);
    const activation = db.activations.find((item) => item.id === payload.activationId);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    const decision = payload.decision === "approve" ? "approved" : "rejected";
    activation.status = decision;
    activation.auditor = {
      by: payload.auditor || "auditor",
      notes: payload.notes || "",
      decidedAt: nowIso(),
    };
    activation.updatedAt = nowIso();
    const car = db.cars.find((item) => item.vin === activation.vin);
    if (car) car.status = decision === "approved" ? "activated" : "activation_rejected";
    if (activation.token) {
      const qr = db.qrTokens.find((item) => item.token === activation.token);
      if (qr && decision === "approved") qr.status = "activated";
    }
    log(db, activation.auditor.by, `activation_${decision}`, { activationId: activation.id, vin: activation.vin });
    writeDb(db);
    return json(res, 200, activation);
  }

  if (route === "/api/customer/certificate" && method === "GET") {
    const id = url.searchParams.get("id");
    const activation = db.activations.find((item) => item.id === id);
    if (!activation || activation.status !== "approved") return text(res, 404, "Approved activation not found");
    const car = db.cars.find((item) => item.vin === activation.vin) || {};
    const body = `Warranty Certificate

Activation ID: ${activation.id}
Customer: ${activation.customer.name}
Phone: ${activation.customer.phone}
VIN: ${activation.vin}
Vehicle: ${car.brand || ""} ${car.model || ""} ${car.year || ""}
Color: ${car.color || ""}
Approved: ${activation.auditor?.decidedAt || ""}
Warranty Months: ${car.warrantyMonths || 36}
`;
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${activation.id}-warranty.txt"`,
    });
    return res.end(body);
  }

  if (route === "/api/customer/status" && method === "GET") {
    const id = url.searchParams.get("id");
    const activation = db.activations.find((item) => item.id === id);
    if (!activation) return json(res, 404, { error: "Activation not found" });
    const car = db.cars.find((item) => item.vin === activation.vin) || {};
    return json(res, 200, {
      id: activation.id,
      status: activation.status,
      vin: activation.vin,
      customerName: activation.customer?.name || "",
      whatsappVerified: Boolean(activation.whatsapp?.verified),
      vehicle: {
        brand: car.brand || "",
        model: car.model || "",
        year: car.year || "",
        color: car.color || "",
        warrantyMonths: car.warrantyMonths || 36,
        manualUrl: car.manualUrl || "",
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
  if (["/admin", "/auditor", "/qr", "/pdi", "/activate", "/status"].includes(filePath)) filePath = "/index.html";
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

ensureStore();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, PUBLIC_BASE_URL);
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    return serveStatic(req, res, url);
  } catch (error) {
    console.error(error);
    return json(res, 500, { error: error.message || "Server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Warranty Activation Manager running at http://${HOST}:${PORT}`);
  console.log(`Public base URL: ${PUBLIC_BASE_URL}`);
});
