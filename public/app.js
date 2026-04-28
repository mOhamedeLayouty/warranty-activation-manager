const app = document.querySelector("#app");
const state = {
  config: null,
  car: null,
  token: "",
  documents: {},
  cameraStream: null,
  session: null,
  staffRoleData: null,
  staffUsersData: null,
  smtpSettingsData: null,
  securityModal: null,
  qrTokens: [],
  qrDraftTokens: [],
  qrPrintTasks: [],
  qrSelection: [],
  sessionSyncTimer: null,
  presenceTimer: null,
  presenceDeviceId: "",
  adminSidebarOpen: false,
  reportPage: "home",
  auditorActivations: [],
  auditorModalActivation: null,
  customerWizard: {
    step: 1,
    language: "",
    entityType: "individual",
    mobileVerified: false,
    mobileVerificationCode: "",
    mobileVerificationId: "",
    mobileVerificationSent: false,
    mobileVerificationPollTimer: null,
    captureModal: null,
    pendingUploads: {},
    errors: {
      1: {},
      2: {},
      3: {},
      4: {},
      5: {},
      6: {},
    },
  },
  smtpTemplateBodyTab: "text",
  smtpTemplateDirty: false,
  smtpTemplateSaveTimer: null,
};

const ROLE_LABELS = {
  admin: "Admin",
  auditor: "Auditor",
  pdi: "PDI",
  sales: "Logistics/Sales",
};

const ROLE_DESTINATIONS = {
  admin: "/admin",
  auditor: "/auditor",
  pdi: "/pdi",
  sales: "/admin/import",
};

const ADMIN_SECTIONS = {
  overview: { path: "/admin", label: "Overview", permission: "admin.overview" },
  import: { path: "/admin/import", label: "Import Cars Data", permission: "catalog.view" },
  brands: { path: "/admin/brands", label: "Brands", permission: "catalog.view" },
  models: { path: "/admin/models", label: "Models", permission: "catalog.view" },
  security: { path: "/admin/security", label: "Security", permission: "security.manage" },
  notifications: { path: "/admin/notifications", label: "Notifications", permission: "security.manage" },
  reports: { path: "/admin/reports", label: "Reports", permission: "reports.view" },
};

const REPORT_PAGES = {
  home: { path: "/admin/reports", label: "Reports" },
  cars: { path: "/admin/reports/cars", label: "Cars" },
  customers: { path: "/admin/reports/customers", label: "Customers" },
  qr: { path: "/admin/reports/qr", label: "QR" },
  auditor: { path: "/admin/reports/auditor", label: "Auditor" },
};

const DOC_LABELS = {
  national_id_front: "National ID front",
  national_id_back: "National ID back",
  car_license_front: "Car license front",
  car_license_back: "Car license back",
  invoice: "Buying invoice",
};

const CUSTOMER_FLOW_STEPS = [1, 2, 3, 4, 5, 6];

const CUSTOMER_REQUIRED_DOCS = Object.keys(DOC_LABELS);

const CUSTOMER_DOC_LABELS = {
  en: {
    individual: {
      national_id_front: "National ID front",
      national_id_back: "National ID back",
      car_license_front: "Car license front",
      car_license_back: "Car license back",
      invoice: "Buying invoice",
    },
    company: {
      national_id_front: "National ID front",
      national_id_back: "National ID back",
      car_license_front: "Car license front",
      car_license_back: "Car license back",
      invoice: "Buying invoice",
    },
  },
  ar: {
    individual: {
      national_id_front: "الوجه الأمامي للبطاقة",
      national_id_back: "الوجه الخلفي للبطاقة",
      car_license_front: "وجه الترخيص الأمامي",
      car_license_back: "وجه الترخيص الخلفي",
      invoice: "فاتورة الشراء",
    },
    company: {
      national_id_front: "الوجه الأمامي للبطاقة",
      national_id_back: "الوجه الخلفي للبطاقة",
      car_license_front: "وجه الترخيص الأمامي",
      car_license_back: "وجه الترخيص الخلفي",
      invoice: "فاتورة الشراء",
    },
  },
};

const CUSTOMER_COPY = {
  en: {
    selectLanguageTitle: "Choose language",
    selectLanguageCopy: "Select the language for this activation flow.",
    welcomeTitle: "Welcome, thank you for choosing us",
    welcomeCopy: "We will guide you step by step until the request is complete.",
    carTitle: "Verify your car",
    carCopy: "Scan the QR or enter the VIN to confirm the vehicle.",
    docsTitle: "Scan documents",
    docsCopy: "Choose individual or company, then capture each document card.",
    customerTitle: "Customer data",
    customerCopy: "Enter the customer details exactly as they should appear on the request.",
    completeTitle: "Thank you",
    completeCopy: "Your request is under review. Check your email for the activation status.",
    next: "Next",
    submit: "Submit activation request",
    languageEn: "English",
    languageAr: "العربية",
    individual: "Individual",
    company: "Company",
    mobileVerify: "Verify mobile",
    mobileVerified: "Mobile verified",
    mobileCode: "Verification code",
    sendCode: "Send code",
    confirmCode: "Confirm code",
    qrStatusActivated: "This QR code has already been activated.",
    qrStatusLost: "This QR code was reported lost.",
    qrStatusReplaced: "This QR code was already replaced.",
    qrStatusUnavailable: "This QR code cannot be used for activation.",
    qrStatusGuidance: "Please scan the correct QR code or contact the call center.",
    capture: "Capture photo",
    retake: "Retake",
    upload: "Upload",
    tapToCapture: "Tap to capture",
    tapToRecapture: "Tap to recapture",
    uploading: "Uploading",
    emailLabel: "Email",
    fullName: "Full name",
    address: "Full address",
    neighborhood: "Neighborhood",
    city: "City",
    governorate: "Governorate",
    mobile: "Mobile number",
  },
  ar: {
    selectLanguageTitle: "اختر اللغة",
    selectLanguageCopy: "اختر لغة مسار التفعيل بالكامل.",
    welcomeTitle: "أهلا بك، شكراً لاختيارك لنا",
    welcomeCopy: "سنرشدك خطوة بخطوة حتى يكتمل الطلب.",
    carTitle: "تحقق من السيارة",
    carCopy: "امسح QR أو أدخل رقم الشاسيه لتأكيد السيارة.",
    docsTitle: "مسح المستندات",
    docsCopy: "اختر فردي أو شركة ثم التقط كل بطاقة مستند.",
    customerTitle: "بيانات العميل",
    customerCopy: "أدخل البيانات كما يجب أن تظهر في الطلب.",
    completeTitle: "شكراً لك",
    completeCopy: "طلبك قيد المراجعة. تحقق من بريدك الإلكتروني لمتابعة حالة التفعيل.",
    next: "التالي",
    submit: "إرسال طلب التفعيل",
    languageEn: "English",
    languageAr: "العربية",
    individual: "فردي",
    company: "شركة",
    mobileVerify: "تحقق من الهاتف",
    mobileVerified: "تم التحقق من الهاتف",
    mobileCode: "رمز التحقق",
    sendCode: "إرسال الرمز",
    confirmCode: "تأكيد الرمز",
    qrStatusActivated: "تم استخدام رمز QR هذا بالفعل للتفعيل.",
    qrStatusLost: "تم الإبلاغ عن رمز QR هذا كمفقود.",
    qrStatusReplaced: "تم استبدال رمز QR هذا بالفعل.",
    qrStatusUnavailable: "لا يمكن استخدام رمز QR هذا للتفعيل.",
    qrStatusGuidance: "يرجى مسح رمز QR الصحيح أو التواصل مع مركز الاتصال.",
    capture: "التقاط الصورة",
    retake: "إعادة الالتقاط",
    upload: "رفع الصورة",
    tapToCapture: "اضغط لالتقاط الصورة",
    tapToRecapture: "اضغط لإعادة الالتقاط",
    uploading: "جارٍ الرفع",
    emailLabel: "البريد الإلكتروني",
    fullName: "الاسم الكامل",
    address: "العنوان الكامل",
    neighborhood: "الحي",
    city: "المدينة",
    governorate: "المحافظة",
    mobile: "رقم الهاتف",
  },
};

const PERMISSION_LABELS = {
  "admin.overview": "Admin overview",
  "catalog.view": "View catalog",
  "catalog.edit": "Edit catalog",
  "qr.view": "View QR workspace",
  "qr.manage": "Manage QR tokens",
  "activations.view": "View activations",
  "activations.review": "Review activations",
  "reports.view": "View reports",
  "reports.export": "Export reports",
  "security.manage": "Manage security",
  "pdi.link": "Link QR to VIN",
};

const SMTP_TEMPLATE_LABELS = {
  activationCreatedCustomer: "Customer request received",
  activationCreatedAuditor: "Auditor review request",
  activationDecisionCustomer: "Customer decision notice",
};

const SMTP_TEMPLATE_VARS = [
  { variable: "{{customerName}}", description: "Customer full name." },
  { variable: "{{customerEmail}}", description: "Customer email address." },
  { variable: "{{customerPhone}}", description: "Customer phone number." },
  { variable: "{{activationId}}", description: "Unique warranty activation request ID." },
  { variable: "{{vin}}", description: "Vehicle VIN or chassis number." },
  { variable: "{{carBrand}}", description: "Vehicle brand name." },
  { variable: "{{carModel}}", description: "Vehicle model name." },
  { variable: "{{carYear}}", description: "Vehicle model year." },
  { variable: "{{carName}}", description: "Combined vehicle name made from brand, model, and year." },
  { variable: "{{status}}", description: "Current activation status value." },
  { variable: "{{decision}}", description: "Auditor decision value such as approved or rejected." },
  { variable: "{{decisionLabel}}", description: "Readable approval label such as Approved or Rejected." },
  { variable: "{{statusUrl}}", description: "Raw URL for the customer warranty status page." },
  { variable: "{{certificateUrl}}", description: "Raw URL for the warranty certificate download." },
  { variable: "{{manualUrl}}", description: "Raw URL for the owner manual download." },
  { variable: "{{auditorUrl}}", description: "Raw URL for the auditor workspace." },
  { variable: "{{customerWarrantyStatusUrl}}", description: "Friendly alias for the customer warranty status page URL." },
  { variable: "{{warrantyCertificateDownloadUrl}}", description: "Friendly alias for the warranty certificate download URL." },
  { variable: "{{ownerManualDownloadUrl}}", description: "Friendly alias for the owner manual download URL." },
  { variable: "{{statusLinkHtml}}", description: "Ready-made HTML link for the customer warranty status page." },
  { variable: "{{certificateLinkHtml}}", description: "Ready-made HTML link for the warranty certificate download." },
  { variable: "{{manualLinkHtml}}", description: "Ready-made HTML link for the owner manual download." },
  { variable: "{{auditorLinkHtml}}", description: "Ready-made HTML link for the auditor workspace." },
  { variable: "{{customerWarrantyStatusLinkHtml}}", description: "Friendly HTML link for the customer warranty status page." },
  { variable: "{{warrantyCertificateDownloadLinkHtml}}", description: "Friendly HTML link for the warranty certificate download." },
  { variable: "{{ownerManualDownloadLinkHtml}}", description: "Friendly HTML link for the owner manual download." },
];
const CLIENT_PRESENCE_INTERVAL_MS = 15_000;

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = data?.details?.length ? `${data?.error || res.statusText}\n${data.details.join("\n")}` : (data?.error || res.statusText);
    const error = new Error(message);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

function createPresenceDeviceId() {
  if (window.crypto?.randomUUID) return `dev_${window.crypto.randomUUID().replace(/-/g, "")}`;
  return `dev_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function getPresenceDeviceId() {
  if (state.presenceDeviceId) return state.presenceDeviceId;
  const storageKey = "wamPresenceDeviceId";
  let deviceId = "";
  try {
    deviceId = localStorage.getItem(storageKey) || "";
    if (!deviceId) {
      deviceId = createPresenceDeviceId();
      localStorage.setItem(storageKey, deviceId);
    }
  } catch {
    deviceId = state.presenceDeviceId || createPresenceDeviceId();
  }
  state.presenceDeviceId = deviceId;
  return deviceId;
}

function currentPresencePayload(event = "heartbeat") {
  return {
    deviceId: getPresenceDeviceId(),
    event,
    path: location.pathname || "/",
  };
}

async function sendPresence(event = "heartbeat", { allowBeacon = false } = {}) {
  const payload = currentPresencePayload(event);
  if (!payload.deviceId) return;
  const body = JSON.stringify(payload);
  try {
    if (allowBeacon && navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/client/presence", blob);
      return;
    }
    await fetch("/api/client/presence", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: event !== "heartbeat",
    });
  } catch {}
}

function stopPresenceTracking({ notifyLeave = false } = {}) {
  if (state.presenceTimer) {
    clearInterval(state.presenceTimer);
    state.presenceTimer = null;
  }
  if (notifyLeave) sendPresence("leave", { allowBeacon: true });
}

function startPresenceTracking() {
  if (document.hidden) return;
  if (state.presenceTimer) clearInterval(state.presenceTimer);
  sendPresence("heartbeat").catch(() => null);
  state.presenceTimer = setInterval(() => {
    if (document.hidden) return;
    sendPresence("heartbeat").catch(() => null);
  }, CLIENT_PRESENCE_INTERVAL_MS);
}

function getStaffAuth() {
  const role = sessionStorage.getItem("wamRole");
  const username = sessionStorage.getItem("wamUsername");
  const displayName = sessionStorage.getItem("wamDisplayName");
  const roleLabel = sessionStorage.getItem("wamRoleLabel");
  const permissions = JSON.parse(sessionStorage.getItem("wamPermissions") || "null");
  return role ? { role, username, displayName, roleLabel, permissions: Array.isArray(permissions) ? permissions : [] } : null;
}

function setSessionUser(user) {
  state.session = user || null;
  if (state.sessionSyncTimer) {
    clearInterval(state.sessionSyncTimer);
    state.sessionSyncTimer = null;
  }
  if (!user) {
    sessionStorage.removeItem("wamRole");
    sessionStorage.removeItem("wamUsername");
    sessionStorage.removeItem("wamDisplayName");
    sessionStorage.removeItem("wamRoleLabel");
    sessionStorage.removeItem("wamPermissions");
  } else {
    sessionStorage.setItem("wamRole", user.role);
    sessionStorage.setItem("wamUsername", user.username);
    sessionStorage.setItem("wamDisplayName", user.displayName || "");
    sessionStorage.setItem("wamRoleLabel", user.roleLabel || ROLE_LABELS[user.role] || user.role);
    sessionStorage.setItem("wamPermissions", JSON.stringify(user.permissions || []));
    state.sessionSyncTimer = setInterval(() => {
      refreshSessionUser({ reroute: true }).catch(() => null);
    }, 5000);
  }
  renderAuthSlot();
  renderPrimaryNav();
  sendPresence("heartbeat").catch(() => null);
}

async function fetchSessionUser() {
  try {
    const session = await api("/api/staff/me");
    setSessionUser(session.user);
    return session.user;
  } catch {
    setSessionUser(null);
    return null;
  }
}

function sessionSignature(user) {
  if (!user) return "";
  return JSON.stringify({
    role: user.role,
    username: user.username,
    displayName: user.displayName || "",
    permissions: [...(user.permissions || [])].sort(),
  });
}

async function refreshSessionUser({ reroute = false } = {}) {
  if (!state.session) return null;
  const before = sessionSignature(state.session);
  try {
    const session = await api("/api/staff/me");
    const next = session.user;
    const after = sessionSignature(next);
    setSessionUser(next);
    if (reroute && before !== after) await route();
    return next;
  } catch {
    setSessionUser(null);
    if (reroute) await navigate("/login");
    return null;
  }
}

function navigate(path) {
  if (location.pathname === path && !location.search) return route();
  history.pushState({}, "", path);
  return route();
}

function renderPrimaryNav() {
  const nav = document.querySelector("#primary-nav");
  if (!nav) return;
  const staffLinks = state.session ? [
    { href: ROLE_DESTINATIONS[state.session.role], label: ROLE_LABELS[state.session.role] },
    ...(hasPermission("qr.manage") ? [
      { href: "/qr/new", label: "QR" },
      { href: "/qr/manage", label: "QR Status" },
    ] : []),
  ] : [
    { href: "/login", label: "Staff login" },
  ];
  nav.innerHTML = [
    { href: "/activate", label: "Customer" },
    { href: "/status", label: "Status" },
    ...staffLinks,
  ].map((item) => `<a href="${item.href}">${item.label}</a>`).join("");
  nav.querySelectorAll("a").forEach((a) => {
    a.classList.toggle("active", a.getAttribute("href") === location.pathname);
    a.addEventListener("click", (event) => {
      if (a.target || a.hasAttribute("download")) return;
      event.preventDefault();
      navigate(a.getAttribute("href")).catch((error) => {
        app.innerHTML = `<p class="error">${error.message}</p>`;
      });
    });
  });
}

function renderAuthSlot() {
  const slot = document.querySelector("#auth-slot");
  if (!slot) return;
  if (!state.session) {
    slot.innerHTML = "";
    return;
  }
  const qrLinks = hasPermission("qr.manage") ? `
    <a class="button" href="/qr/new">QR</a>
    <a class="button" href="/qr/manage">QR Status</a>
  ` : "";
  slot.innerHTML = `
    ${qrLinks}
    <a class="button" href="${ROLE_DESTINATIONS[state.session.role]}">${state.session.roleLabel || ROLE_LABELS[state.session.role]}</a>
    <span class="hint">${state.session.displayName || state.session.username} (${state.session.roleLabel || state.session.role})</span>
    <button class="button" id="logout-button" type="button">Sign out</button>
  `;
  slot.querySelector("a").addEventListener("click", (event) => {
    event.preventDefault();
    navigate(ROLE_DESTINATIONS[state.session.role]).catch((error) => {
      app.innerHTML = `<p class="error">${error.message}</p>`;
    });
  });
  slot.querySelector("#logout-button").addEventListener("click", logoutStaff);
}

async function logoutStaff() {
  await api("/api/staff/logout", { method: "POST" }).catch(() => null);
  setSessionUser(null);
  navigate("/login").catch((error) => {
    app.innerHTML = `<p class="error">${error.message}</p>`;
  });
}

function isMobileAdminShell() {
  return window.matchMedia("(max-width: 780px)").matches;
}

function openAdminSidebar() {
  state.adminSidebarOpen = true;
  document.body.classList.add("admin-sidebar-open");
}

function closeAdminSidebar() {
  state.adminSidebarOpen = false;
  document.body.classList.remove("admin-sidebar-open");
}

function toggleAdminSidebar() {
  if (state.adminSidebarOpen) closeAdminSidebar();
  else openAdminSidebar();
}

function rolePath(role) {
  return ROLE_DESTINATIONS[role] || "/login";
}

function roleHomePath(role) {
  return ROLE_DESTINATIONS[role] || "/login";
}

function hasPermission(permission) {
  if (!permission) return true;
  if (!state.session) return false;
  if (state.session.role === "admin") return true;
  return Array.isArray(state.session.permissions) && state.session.permissions.includes(permission);
}

function canAccessAdminSection(sectionKey) {
  const permission = ADMIN_SECTIONS[sectionKey]?.permission;
  return hasPermission(permission);
}

function canAccessQrWorkspace() {
  return hasPermission("qr.view") || hasPermission("qr.manage");
}

function canEditCatalog() {
  return hasPermission("catalog.edit");
}

function reportPageFromPath(path) {
  if (path === "/admin/reports") return "home";
  if (path === "/admin/reports/cars") return "cars";
  if (path === "/admin/reports/customers") return "customers";
  if (path === "/admin/reports/qr") return "qr";
  if (path === "/admin/reports/auditor") return "auditor";
  return "home";
}

function reportPageTitle(page) {
  return {
    home: "Reports",
    cars: "Cars report",
    customers: "Customer report",
    qr: "QR report",
    auditor: "Auditor report",
  }[page] || "Reports";
}

function reportPageDescription(page) {
  return {
    home: "Choose a report to open it as its own page. Each report keeps its own filters and XLSX export.",
    cars: "Filter cars and see activation status beside each vehicle record.",
    customers: "Filter customers by activation and WhatsApp state.",
    qr: "Filter printed QR tokens by status and link state.",
    auditor: "See auditor work, reviewer notes, and reviewed fields before export.",
  }[page] || "";
}

function reportPageNav(activePage) {
  return `
    <div class="report-subnav">
      ${Object.entries(REPORT_PAGES).map(([page, info]) => `
        <a class="report-subnav-item ${page === activePage ? "active" : ""}" href="${info.path}">${info.label}</a>
      `).join("")}
    </div>
  `;
}

function closeSecurityModal() {
  document.querySelector("#security-modal")?.remove();
  state.securityModal = null;
}

function openSecurityModal(html) {
  closeSecurityModal();
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop security-modal" id="security-modal">
      <div class="modal-card security-modal-card">
        ${html}
      </div>
    </div>
  `);
  const overlay = document.querySelector("#security-modal");
  overlay.addEventListener("click", (event) => {
    if (event.target.id === "security-modal") closeSecurityModal();
  });
  overlay.querySelector("[data-close-security-modal]")?.addEventListener("click", closeSecurityModal);
}

function securityRoleCard(role) {
  return `
    <button class="security-card" type="button" data-role="${role.role}">
      <div class="security-card-head">
        <div>
          <h3>${role.label}</h3>
          <p class="hint">${role.role}</p>
        </div>
        <span class="chip">${role.permissions.length} permissions</span>
      </div>
      <div class="chip-list">
        ${role.permissions.slice(0, 3).map((permission) => `<span class="chip">${PERMISSION_LABELS[permission] || permission}</span>`).join("")}
        ${role.permissions.length > 3 ? `<span class="chip">+${role.permissions.length - 3}</span>` : ""}
      </div>
      <p class="hint">${role.hasKey ? "Key set" : "Key missing"} • updated ${role.updatedAt ? new Date(role.updatedAt).toLocaleString() : "-"}</p>
    </button>
  `;
}

function securityUserCard(user) {
  return `
    <button class="security-card" type="button" data-user-id="${user.id}">
      <div class="security-card-head">
        <div>
          <h3>${user.displayName || user.username}</h3>
          <p class="hint">${user.username}</p>
        </div>
        <span class="chip ${user.active ? "" : "danger-chip"}">${user.active ? "active" : "disabled"}</span>
      </div>
      <div class="chip-list">
        <span class="chip">${user.roleLabel || user.role}</span>
      </div>
      <p class="hint">Click to view and edit</p>
    </button>
  `;
}

async function ensureStaff(role) {
  const current = state.session || await fetchSessionUser();
  if (current?.role === role) return true;
  if (current?.role && current.role !== role) {
    await navigate(rolePath(current.role));
    return false;
  }
  await navigate(`/login?role=${encodeURIComponent(role)}`);
  return false;
}

async function ensurePermission(permission, loginRole = "admin") {
  const current = state.session || await fetchSessionUser();
  if (current && hasPermission(permission)) return true;
  if (current?.role) {
    await navigate(roleHomePath(current.role));
    return false;
  }
  await navigate(`/login?role=${encodeURIComponent(loginRole)}`);
  return false;
}

function renderLogin(initialRole) {
  renderTemplate("login-view");
  let selectedRole = initialRole && ROLE_LABELS[initialRole] ? initialRole : "admin";
  const subtitle = document.querySelector("#login-subtitle");
  const errorBox = document.querySelector("#login-error");
  const roleButtons = [...document.querySelectorAll("[data-role]")];
  const applyRoleSelection = () => {
    subtitle.textContent = `Sign in with a ${ROLE_LABELS[selectedRole]} account to continue.`;
    roleButtons.forEach((button) => {
      button.classList.toggle("selected", button.dataset.role === selectedRole);
    });
  };
  roleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedRole = button.dataset.role;
      applyRoleSelection();
    });
  });
  applyRoleSelection();
  document.querySelector("#login-submit").addEventListener("click", async () => {
    const username = document.querySelector("#login-username").value.trim();
    const password = document.querySelector("#login-password").value;
    try {
      const result = await api("/api/staff/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (result.user.role !== selectedRole) {
        throw new Error(`This account does not have ${ROLE_LABELS[selectedRole]} access`);
      }
      setSessionUser(result.user);
      navigate(rolePath(result.user.role)).catch((error) => {
        app.innerHTML = `<p class="error">${error.message}</p>`;
      });
    } catch (error) {
      errorBox.innerHTML = `<p class="error">${error.message}</p>`;
    }
  });
}

function renderTemplate(id) {
  app.className = id.replace("-view", "");
  app.innerHTML = "";
  app.append(document.querySelector(`#${id}`).content.cloneNode(true));
  document.documentElement.classList.toggle("activate-route", id === "activate-view");
  document.body.classList.toggle("activate-mode", id === "activate-view");
  renderPrimaryNav();
  renderAuthSlot();
}

function table(rows, columns) {
  if (!rows.length) return "<p class='hint'>No records yet.</p>";
  return `
    <table>
      <thead><tr>${columns.map((c) => `<th>${c.label}</th>`).join("")}</tr></thead>
      <tbody>
        ${rows.map((row) => `
          <tr>${columns.map((c) => `<td>${c.render ? c.render(row) : row[c.key] || ""}</td>`).join("")}</tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function card(title, body) {
  return `<div class="card"><h3>${title}</h3>${body}</div>`;
}

function customerFieldValue(selector) {
  return document.querySelector(selector)?.value.trim() || "";
}

function setCustomerFieldError(selector, message) {
  const el = document.querySelector(selector);
  if (el) el.textContent = message || "";
}

function customerCopy(key) {
  return (CUSTOMER_COPY[state.customerWizard.language || "en"] || CUSTOMER_COPY.en)[key] || CUSTOMER_COPY.en[key] || "";
}

function customerDocLabel(docType) {
  const lang = state.customerWizard.language || "en";
  return CUSTOMER_DOC_LABELS[lang]?.[state.customerWizard.entityType || "individual"]?.[docType]
    || CUSTOMER_DOC_LABELS.en.individual[docType]
    || DOC_LABELS[docType]
    || docType;
}

function customerQrFailureMessage(qrStatus = "") {
  const key = ({
    activated: "qrStatusActivated",
    lost: "qrStatusLost",
    replaced: "qrStatusReplaced",
  })[String(qrStatus || "").trim().toLowerCase()] || "qrStatusUnavailable";
  return `${customerCopy(key)} ${customerCopy("qrStatusGuidance")}`.trim();
}

function customerErrorsForStep(step) {
  return state.customerWizard.errors[step] || {};
}

function clearCustomerStepErrors(step) {
  state.customerWizard.errors[step] = {};
}

function clearCustomerWizardErrors() {
  state.customerWizard.errors = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {} };
}

function customerEmailIsValid(value) {
  return !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function customerPhoneIsValid(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 10;
}

function customerDir() {
  return state.customerWizard.language === "ar" ? "rtl" : "ltr";
}

function renderCustomerProgress() {
  const stepper = document.querySelector("#customer-progress");
  if (!stepper) return;
  const stepLabels = {
    1: customerCopy("selectLanguageTitle"),
    2: customerCopy("welcomeTitle"),
    3: customerCopy("carTitle"),
    4: customerCopy("docsTitle"),
    5: customerCopy("customerTitle"),
    6: customerCopy("completeTitle"),
  };
  stepper.innerHTML = CUSTOMER_FLOW_STEPS.map((step) => `
    <div class="wizard-stepper-item ${state.customerWizard.step === step ? "active" : ""} ${state.customerWizard.step > step ? "done" : ""}">
      <span class="wizard-stepper-index">${step}</span>
      <span class="wizard-stepper-copy">
        <strong>${stepLabels[step]}</strong>
      </span>
    </div>
  `).join("");
}

function renderCustomerTexts() {
  const map = [
    ["#customer-step-1-title", customerCopy("selectLanguageTitle")],
    ["#customer-step-1-copy", customerCopy("selectLanguageCopy")],
    ["#customer-step-2-title", customerCopy("welcomeTitle")],
    ["#customer-step-2-copy", customerCopy("welcomeCopy")],
    ["#customer-step-2-title-copy", customerCopy("welcomeTitle")],
    ["#customer-step-2-body", customerCopy("welcomeCopy")],
    ["#customer-step-3-title", customerCopy("carTitle")],
    ["#customer-step-3-copy", customerCopy("carCopy")],
    ["#customer-step-4-title", customerCopy("docsTitle")],
    ["#customer-step-4-copy", customerCopy("docsCopy")],
    ["#customer-step-5-title", customerCopy("customerTitle")],
    ["#customer-step-5-copy", customerCopy("customerCopy")],
    ["#customer-step-6-title", customerCopy("completeTitle")],
    ["#customer-step-6-copy", customerCopy("completeCopy")],
    ["#customer-next-2", customerCopy("next")],
    ["#customer-next-3", customerCopy("next")],
    ["#customer-next-4", customerCopy("next")],
    ["#customer-next-5", customerCopy("next")],
    ["#customer-submit", customerCopy("submit")],
    ["#customer-individual-label", customerCopy("individual")],
    ["#customer-company-label", customerCopy("company")],
    ["#customer-mobile-verify", customerCopy("mobileVerify")],
    ["#customer-email-label", customerCopy("emailLabel")],
    ["#customer-full-name-label", customerCopy("fullName")],
    ["#customer-address-label", customerCopy("address")],
    ["#customer-neighborhood-label", customerCopy("neighborhood")],
    ["#customer-city-label", customerCopy("city")],
    ["#customer-governorate-label", customerCopy("governorate")],
    ["#customer-mobile-label", customerCopy("mobile")],
  ];
  map.forEach(([selector, text]) => {
    const node = document.querySelector(selector);
    if (node) node.textContent = text;
  });
  document.documentElement.lang = state.customerWizard.language === "ar" ? "ar" : "en";
  document.documentElement.dir = customerDir();
  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.classList.toggle("active", button.dataset.lang === state.customerWizard.language);
  });
  document.querySelectorAll("[data-entity-type]").forEach((button) => {
    button.classList.toggle("active", button.dataset.entityType === state.customerWizard.entityType);
  });
}

function renderCustomerStepErrors() {
  const step1 = customerErrorsForStep(1);
  const step2 = customerErrorsForStep(2);
  const step3 = customerErrorsForStep(3);
  const step4 = customerErrorsForStep(4);
  const step5 = customerErrorsForStep(5);
  const step6 = customerErrorsForStep(6);
  setCustomerFieldError("#customer-step-1-error", step1.general || "");
  setCustomerFieldError("#customer-step-2-error", step2.general || "");
  setCustomerFieldError("#customer-step-3-error", step3.general || "");
  setCustomerFieldError("#customer-step-4-error", step4.general || "");
  setCustomerFieldError("#customer-step-5-error", step5.general || "");
  setCustomerFieldError("#customer-step-6-error", step6.general || "");
  setCustomerFieldError("#customer-token-error", step3.token || "");
  setCustomerFieldError("#customer-vin-error", step3.vin || "");
  setCustomerFieldError("#customer-full-name-error", step5.fullName || "");
  setCustomerFieldError("#customer-address-error", step5.addressLine1 || "");
  setCustomerFieldError("#customer-neighborhood-error", step5.neighborhood || "");
  setCustomerFieldError("#customer-city-error", step5.city || "");
  setCustomerFieldError("#customer-governorate-error", step5.governorate || "");
  setCustomerFieldError("#customer-mobile-error", step5.mobile || "");
  setCustomerFieldError("#customer-email-error", step5.email || "");
  renderDocStatus(step4.docs || {});
  updateCustomerActionState();
}

function renderCustomerStepVisibility() {
  document.querySelectorAll("[data-customer-step]").forEach((section) => {
    section.hidden = Number(section.dataset.customerStep) !== state.customerWizard.step;
  });
  renderCustomerProgress();
  renderCustomerTexts();
  renderCustomerStepErrors();
  if (state.customerWizard.step === 4) renderDocStatus();
  if (state.customerWizard.step === 6) renderCustomerCompletion();
}

function setCustomerWizardStep(step) {
  state.customerWizard.step = step;
  renderCustomerStepVisibility();
  document.querySelector(`[data-customer-step="${step}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function updateCustomerActionState() {
  const next4 = document.querySelector("#customer-next-4");
  const next5 = document.querySelector("#customer-next-5");
  const submit = document.querySelector("#customer-submit");
  if (next4) next4.disabled = customerAnyUploading() || !customerAllDocsCaptured();
  if (next5) next5.disabled = !state.customerWizard.mobileVerified;
  if (submit) submit.disabled = !state.customerWizard.mobileVerified || customerAnyUploading() || !customerAllDocsCaptured();
}

function customerAnyUploading() {
  return Object.values(state.customerWizard.pendingUploads || {}).some(Boolean);
}

function customerAllDocsCaptured() {
  return CUSTOMER_REQUIRED_DOCS.every((docType) => Boolean(state.documents[docType]));
}

function customerCurrentDocTypeLabel(docType) {
  return customerDocLabel(docType);
}

function renderDocStatus(errors = {}) {
  const container = document.querySelector("#doc-status");
  if (!container) return;
  container.innerHTML = CUSTOMER_REQUIRED_DOCS.map((key) => {
    const captured = Boolean(state.documents[key]);
    const pending = Boolean(state.customerWizard.pendingUploads[key]);
    const error = errors[key] || "";
    const status = pending ? customerCopy("uploading") : captured ? "Captured" : customerCopy("tapToCapture");
    return `
      <button class="doc-card ${captured ? "ready" : ""} ${pending ? "uploading" : ""} ${error ? "error-state" : ""}" type="button" data-doc="${key}">
        <span class="doc-card-head">
          <strong>${customerCurrentDocTypeLabel(key)}</strong>
          <span class="chip">${status}</span>
        </span>
        <span class="doc-card-copy">${error || (pending ? customerCopy("uploading") : (captured ? customerCopy("tapToRecapture") : customerCopy("tapToCapture")))}</span>
      </button>
    `;
  }).join("");
}

function setCustomerDocUploading(docType, uploading) {
  state.customerWizard.pendingUploads[docType] = uploading;
  renderDocStatus(customerErrorsForStep(4).docs || {});
  updateCustomerActionState();
}

function startCustomerCaptureModal(docType) {
  state.customerWizard.captureModal?.remove();
  const overlay = document.createElement("div");
  overlay.className = "modal-backdrop customer-capture-modal";
  overlay.innerHTML = `
    <div class="modal-card customer-capture-card">
      <div class="modal-head">
        <div>
          <p class="eyebrow">${customerCurrentDocTypeLabel(docType)}</p>
          <h2>${customerCopy("docsTitle")}</h2>
        </div>
        <button class="button" type="button" data-customer-capture-close>×</button>
      </div>
      <div class="scanner customer-capture-scanner">
        <video autoplay playsinline></video>
        <canvas hidden></canvas>
        <div class="scan-frame"></div>
      </div>
      <div class="customer-capture-preview" hidden>
        <img alt="" />
      </div>
      <div class="actions wrap customer-capture-actions">
        <button class="button primary" type="button" data-customer-capture-photo>${customerCopy("capture")}</button>
        <button class="button" type="button" data-customer-capture-retake hidden>${customerCopy("retake")}</button>
        <button class="button primary" type="button" data-customer-capture-upload hidden>${customerCopy("upload")}</button>
      </div>
    </div>
  `;
  document.body.append(overlay);
  state.customerWizard.captureModal = overlay;
  const video = overlay.querySelector("video");
  const canvas = overlay.querySelector("canvas");
  const preview = overlay.querySelector(".customer-capture-preview");
  const previewImg = overlay.querySelector("img");
  const photoBtn = overlay.querySelector("[data-customer-capture-photo]");
  const retakeBtn = overlay.querySelector("[data-customer-capture-retake]");
  const uploadBtn = overlay.querySelector("[data-customer-capture-upload]");
  let capturedDataUrl = "";

  const stopStream = () => {
    state.cameraStream?.getTracks()?.forEach((track) => track.stop());
    state.cameraStream = null;
  };
  const closeModal = () => {
    stopStream();
    overlay.remove();
    state.customerWizard.captureModal = null;
  };
  overlay.querySelector("[data-customer-capture-close]").addEventListener("click", closeModal);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeModal();
  });
  photoBtn.addEventListener("click", async () => {
    if (!video.videoWidth) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    capturedDataUrl = canvas.toDataURL("image/jpeg", 0.82);
    previewImg.src = capturedDataUrl;
    preview.hidden = false;
    photoBtn.hidden = true;
    retakeBtn.hidden = false;
    uploadBtn.hidden = false;
  });
  retakeBtn.addEventListener("click", () => {
    preview.hidden = true;
    photoBtn.hidden = false;
    retakeBtn.hidden = true;
    uploadBtn.hidden = true;
    capturedDataUrl = "";
  });
  uploadBtn.addEventListener("click", () => {
    if (!capturedDataUrl) return;
    setCustomerDocUploading(docType, true);
    closeModal();
    window.setTimeout(() => {
      state.documents[docType] = capturedDataUrl;
      setCustomerDocUploading(docType, false);
      renderCustomerStepErrors();
    }, 450);
  });
    navigator.mediaDevices?.getUserMedia?.({ video: { facingMode: "environment" }, audio: false })
    .then((stream) => {
      state.cameraStream = stream;
      video.srcObject = stream;
    })
    .catch(() => {
      overlay.querySelector(".customer-capture-scanner").insertAdjacentHTML("beforeend", `<p class="error">Camera unavailable. Use a browser with camera permission.</p>`);
    });
}

function renderCustomerReview() {
  const summary = document.querySelector("#customer-review-summary");
  if (!summary) return;
  if (!state.car) {
    summary.innerHTML = `<p class="error">${customerCopy("carCopy")}</p>`;
    return;
  }
  const docs = CUSTOMER_REQUIRED_DOCS.map((docType) => {
    const ok = Boolean(state.documents[docType]);
    return `<li><strong>${customerCurrentDocTypeLabel(docType)}:</strong> <span class="${ok ? "ok" : "error"}">${ok ? "Captured" : "Missing"}</span></li>`;
  }).join("");
  summary.innerHTML = `
    <div class="review-grid">
      <div>
        <h3>${customerCopy("carTitle")}</h3>
        <p><strong>VIN:</strong> ${escapeHtml(state.car.vin)}</p>
        <p><strong>Vehicle:</strong> ${escapeHtml([state.car.brand, state.car.model, state.car.year].filter(Boolean).join(" "))}</p>
        <p><strong>Color:</strong> ${escapeHtml(state.car.color || "—")}</p>
      </div>
      <div>
        <h3>${customerCopy("customerTitle")}</h3>
        <p><strong>${customerCopy("fullName")}:</strong> ${escapeHtml(customerFieldValue("#customer-full-name") || "—")}</p>
        <p><strong>${customerCopy("mobile")}:</strong> ${escapeHtml(customerFieldValue("#customer-mobile") || "—")}</p>
        <p><strong>${customerCopy("emailLabel")}:</strong> ${escapeHtml(customerFieldValue("#customer-email") || "—")}</p>
      </div>
      <div class="full-span">
        <h3>${customerCopy("docsTitle")}</h3>
        <ul class="review-list">${docs}</ul>
      </div>
    </div>
  `;
}

function customerFullAddress() {
  return [
    customerFieldValue("#customer-address"),
    customerFieldValue("#customer-neighborhood"),
    customerFieldValue("#customer-city"),
    customerFieldValue("#customer-governorate"),
  ].filter(Boolean).join(", ");
}

function renderCustomerCompletion(result) {
  const completion = document.querySelector("#customer-complete-message");
  if (!completion) return;
  const activationId = result?.activation?.id || "";
  completion.innerHTML = card(customerCopy("completeTitle"), `
    <p>${customerCopy("completeCopy")}</p>
    ${activationId ? `<p><strong>Activation ID:</strong> ${escapeHtml(activationId)}</p>` : ""}
    ${activationId ? `<p><a class="button" href="/status?id=${encodeURIComponent(activationId)}">Check status</a></p>` : ""}
  `);
}

function buildActivationPayload() {
  return {
    vin: state.car.vin,
    token: state.token,
    customer: {
      language: state.customerWizard.language || "en",
      entityType: state.customerWizard.entityType || "individual",
      fullName: customerFieldValue("#customer-full-name"),
      name: customerFieldValue("#customer-full-name"),
      addressLine1: customerFieldValue("#customer-address"),
      neighborhood: customerFieldValue("#customer-neighborhood"),
      city: customerFieldValue("#customer-city"),
      governorate: customerFieldValue("#customer-governorate"),
      fullAddress: customerFullAddress(),
      address: customerFullAddress(),
      email: customerFieldValue("#customer-email"),
      mobile: customerFieldValue("#customer-mobile"),
      phone: customerFieldValue("#customer-mobile"),
      mobileVerified: state.customerWizard.mobileVerified,
      mobileVerifiedAt: state.customerWizard.mobileVerified ? new Date().toISOString() : "",
      mobileVerificationId: state.customerWizard.mobileVerificationId,
    },
    documents: state.documents,
  };
}

async function validateCustomerStep(step) {
  clearCustomerStepErrors(step);
  if (step === 1) return Boolean(state.customerWizard.language);
  if (step === 3) {
    const token = customerFieldValue("#customer-token");
    const vin = customerFieldValue("#customer-vin-lookup");
    if (!token && !vin) {
      state.customerWizard.errors[3] = {
        token: "Enter a QR token or VIN.",
        vin: "Enter a QR token or VIN.",
        general: customerCopy("carCopy"),
      };
      renderCustomerStepErrors();
      return false;
    }
    const lookupSucceeded = await lookupCar();
    if (!lookupSucceeded) return false;
    return true;
  }
  if (step === 4) {
    const docErrors = {};
    CUSTOMER_REQUIRED_DOCS.forEach((docType) => {
      if (!state.documents[docType]) docErrors[docType] = "Capture this document before continuing.";
    });
    if (customerAnyUploading()) {
      state.customerWizard.errors[4] = {
        general: "Wait for all document uploads to finish.",
        docs: docErrors,
      };
      renderCustomerStepErrors();
      return false;
    }
    if (Object.keys(docErrors).length) {
      state.customerWizard.errors[4] = {
        general: "Capture all required documents before continuing.",
        docs: docErrors,
      };
      renderCustomerStepErrors();
      return false;
    }
    return true;
  }
  if (step === 5) {
    const fullName = customerFieldValue("#customer-full-name");
    const addressLine1 = customerFieldValue("#customer-address");
    const neighborhood = customerFieldValue("#customer-neighborhood");
    const city = customerFieldValue("#customer-city");
    const governorate = customerFieldValue("#customer-governorate");
    const mobile = customerFieldValue("#customer-mobile");
    const email = customerFieldValue("#customer-email");
    const errors = {};
    if (!fullName) errors.fullName = "Customer name is required.";
    if (!addressLine1) errors.addressLine1 = "Address is required.";
    if (!neighborhood) errors.neighborhood = "Neighborhood is required.";
    if (!city) errors.city = "City is required.";
    if (!governorate) errors.governorate = "Governorate is required.";
    if (!mobile) errors.mobile = "Mobile number is required.";
    else if (!customerPhoneIsValid(mobile)) errors.mobile = "Enter a valid mobile number.";
    if (email && !customerEmailIsValid(email)) errors.email = "Enter a valid email address.";
    if (!state.customerWizard.mobileVerified) errors.mobile = "Verify the mobile number through WhatsApp.";
    if (Object.keys(errors).length) {
      errors.general = "Fix the highlighted customer fields before continuing.";
      state.customerWizard.errors[5] = errors;
      renderCustomerStepErrors();
      return false;
    }
    return true;
  }
  return true;
}

function customerStopMobileVerificationPolling() {
  if (state.customerWizard.mobileVerificationPollTimer) {
    clearInterval(state.customerWizard.mobileVerificationPollTimer);
    state.customerWizard.mobileVerificationPollTimer = null;
  }
}

async function customerRefreshMobileVerificationStatus() {
  const verificationId = state.customerWizard.mobileVerificationId;
  if (!verificationId) return false;
  try {
    const status = await api(`/api/customer/mobile-verify/status?id=${encodeURIComponent(verificationId)}`);
    if (status.verified) {
      state.customerWizard.mobileVerified = true;
      customerStopMobileVerificationPolling();
      const panel = document.querySelector("#customer-mobile-verify-status");
      if (panel) {
        panel.innerHTML = `<p class="ok">${customerCopy("mobileVerified")}</p>`;
      }
      renderCustomerStepErrors();
      return true;
    }
    return false;
  } catch (error) {
    state.customerWizard.errors[5] = {
      ...(state.customerWizard.errors[5] || {}),
      mobile: error.message,
    };
    renderCustomerStepErrors();
    return false;
  }
}

function customerVerifyMobile() {
  const mobile = customerFieldValue("#customer-mobile");
  if (!customerPhoneIsValid(mobile)) {
    state.customerWizard.errors[5] = {
      ...(state.customerWizard.errors[5] || {}),
      mobile: "Enter a valid mobile number before verification.",
      general: "Enter a valid mobile number before verification.",
    };
    renderCustomerStepErrors();
    return;
  }
  customerStopMobileVerificationPolling();
  state.customerWizard.mobileVerified = false;
  state.customerWizard.mobileVerificationSent = true;
  api("/api/customer/mobile-verify/start", {
    method: "POST",
    body: JSON.stringify({
      mobile,
      language: state.customerWizard.language || "en",
    }),
  }).then((result) => {
    state.customerWizard.mobileVerificationId = result.verificationId;
    state.customerWizard.mobileVerificationCode = result.code;
    const waUrl = result.whatsappUrl;
    const panel = document.querySelector("#customer-mobile-verify-status");
    if (panel) {
      panel.innerHTML = `
        <p class="hint">${customerCopy("mobileCode")}: <strong>${escapeHtml(result.code)}</strong></p>
        <p class="hint">Open WhatsApp, send the message to the server, then wait for verification.</p>
        <p><a class="button primary" target="_blank" rel="noreferrer" href="${waUrl}">${customerCopy("sendCode")}</a></p>
        <p class="hint">${customerCopy("mobileVerified")}: ${state.customerWizard.mobileVerified ? "yes" : "waiting"}</p>
      `;
    }
    customerRefreshMobileVerificationStatus();
    state.customerWizard.mobileVerificationPollTimer = window.setInterval(customerRefreshMobileVerificationStatus, 2500);
    renderCustomerStepErrors();
  }).catch((error) => {
    state.customerWizard.errors[5] = {
      ...(state.customerWizard.errors[5] || {}),
      mobile: error.message,
      general: error.message,
    };
    renderCustomerStepErrors();
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

function formDataToNestedObject(formData) {
  const result = {};
  for (const [key, value] of formData.entries()) {
    if (!key.includes(".")) {
      result[key] = value;
      continue;
    }
    const [section, field] = key.split(".", 2);
    result[section] = result[section] || {};
    result[section][field] = value;
  }
  return result;
}

function auditorText(value, fallback = "—") {
  const text = String(value ?? "").trim();
  return text ? escapeHtml(text) : `<span class="hint">${fallback}</span>`;
}

function auditorInputValue(value) {
  return escapeAttr(value ?? "");
}

function auditorDateInputValue(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const direct = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return direct ? direct[1] : text;
}

function auditorFieldId(activationId, section, field) {
  return `auditor-${activationId}-${section}-${field}`;
}

function renderAuditorFieldRow({ activationId, section, field, label, original, value, textarea = false, type = "text", placeholder = "" }) {
  const inputId = auditorFieldId(activationId, section, field);
  const inputValue = type === "date" ? auditorDateInputValue(value) : auditorInputValue(value);
  const inputHtml = textarea
    ? `<textarea id="${inputId}" name="${section}.${field}" placeholder="${escapeAttr(placeholder)}" readonly>${escapeHtml(value)}</textarea>`
    : `<input id="${inputId}" name="${section}.${field}" type="${type}" value="${inputValue}" placeholder="${escapeAttr(placeholder)}" readonly />`;
  return `
    <tr>
      <td class="auditor-field-name">${escapeHtml(label)}</td>
      <td class="auditor-field-original">${auditorText(original)}</td>
      <td class="auditor-field-editable">
        ${inputHtml}
      </td>
      <td class="auditor-field-action">
        <button class="button" type="button" data-auditor-edit="${inputId}">Edit</button>
      </td>
    </tr>
  `;
}

function auditorValue(review, activation, section, field) {
  return review?.[section]?.[field] ?? activation?.[section]?.[field] ?? "";
}

function auditorOriginalValue(activation, section, field) {
  return activation?.[section]?.[field] ?? "";
}

function auditorDocumentPreview(url, label) {
  if (!url) {
    return `
      <div class="auditor-doc-card missing">
        <span class="chip danger-chip">Missing</span>
        <strong>${escapeHtml(label)}</strong>
      </div>
    `;
  }
  return `
    <a class="auditor-doc-card" href="${escapeAttr(url)}" target="_blank" rel="noreferrer">
      <img src="${escapeAttr(url)}" alt="${escapeAttr(label)}" />
      <strong>${escapeHtml(label)}</strong>
    </a>
  `;
}

function closeAuditorModal() {
  document.querySelector("#auditor-modal")?.remove();
  state.auditorModalActivation = null;
}

function openAuditorModal(html) {
  closeAuditorModal();
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop auditor-modal" id="auditor-modal">
      <div class="modal-card auditor-modal-card">
        ${html}
      </div>
    </div>
  `);
  const overlay = document.querySelector("#auditor-modal");
  overlay.addEventListener("click", (event) => {
    if (event.target.id === "auditor-modal") closeAuditorModal();
  });
  overlay.querySelector("[data-close-auditor-modal]")?.addEventListener("click", closeAuditorModal);
  overlay.querySelectorAll("[data-auditor-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = overlay.querySelector(`#${CSS.escape(button.dataset.auditorEdit)}`);
      if (!input) return;
      input.readOnly = !input.readOnly;
      input.classList.toggle("is-editable", !input.readOnly);
      if (!input.readOnly) input.focus();
      button.textContent = input.readOnly ? "Edit" : "Lock";
    });
  });
}

function openAuditorActivationModal(activationId) {
  const activation = state.auditorActivations.find((item) => item.id === activationId);
  if (!activation) return;
  state.auditorModalActivation = activationId;
  const review = activation.review || {};
  const customer = review.customer || activation.customer || {};
  const car = review.car || activation.car || {};
  const ocr = review.ocr || activation.ocr || {};
  const documents = activation.documents || {};
  const summaryChips = [
    activation.status ? `<span class="chip status">${escapeHtml(activation.status)}</span>` : "",
    (review.customer?.mobileVerified ?? activation.customer?.mobileVerified)
      ? `<span class="chip ok-chip">Customer mobile verified</span>`
      : `<span class="chip">Customer mobile pending</span>`,
    activation.status === "approved"
      ? `<span class="chip ok-chip">Activation approved</span>`
      : activation.status === "rejected"
        ? `<span class="chip danger-chip">Activation rejected</span>`
        : `<span class="chip">Activation review pending</span>`,
    review?.editedAt ? `<span class="chip">Reviewed ${new Date(review.editedAt).toLocaleString()}</span>` : `<span class="chip">No review yet</span>`,
  ].filter(Boolean).join("");
  openAuditorModal(`
    <div class="section-title">
      <div>
        <p class="eyebrow">Activation request</p>
        <h2>${escapeHtml(activation.vin)}</h2>
        <p class="hint">Compare the scanned documents with the original and edited data before you approve.</p>
      </div>
      <div class="actions wrap">
        <button class="button" type="button" data-resend-customer-email>Resend customer email</button>
        <button class="button" type="button" data-resend-notifications>Resend emails</button>
        <button class="button" type="button" data-close-auditor-modal>Close</button>
      </div>
    </div>
    <div class="chip-list auditor-summary-chips">${summaryChips}</div>
    <div class="auditor-modal-grid">
      <section class="auditor-modal-section full-span">
        <h3>Scanned documents</h3>
        <div class="auditor-doc-grid">
          ${Object.entries(DOC_LABELS).map(([key, label]) => auditorDocumentPreview(documents[key], label)).join("")}
        </div>
      </section>
      <form id="auditor-review-form" class="auditor-modal-form">
        <input type="hidden" name="activationId" value="${escapeAttr(activation.id)}" />
        <section class="auditor-modal-section">
          <h3>Customer data</h3>
          <table class="auditor-edit-table">
            <thead>
              <tr><th>Field</th><th>Original</th><th>Edited</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "customer",
                field: "name",
                label: "Name",
                original: auditorOriginalValue(activation, "customer", "name"),
                value: auditorValue(review, activation, "customer", "name"),
                placeholder: "Customer name",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "customer",
                field: "phone",
                label: "Phone",
                original: auditorOriginalValue(activation, "customer", "phone"),
                value: auditorValue(review, activation, "customer", "phone"),
                placeholder: "Phone number",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "customer",
                field: "email",
                label: "Email",
                original: auditorOriginalValue(activation, "customer", "email"),
                value: auditorValue(review, activation, "customer", "email"),
                placeholder: "Email",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "customer",
                field: "address",
                label: "Address",
                original: auditorOriginalValue(activation, "customer", "address"),
                value: auditorValue(review, activation, "customer", "address") || activation.ocr?.customerAddressAr || "",
                textarea: true,
                placeholder: "Customer address",
              })}
            </tbody>
          </table>
        </section>
        <section class="auditor-modal-section">
          <h3>Car data</h3>
          <table class="auditor-edit-table">
            <thead>
              <tr><th>Field</th><th>Original</th><th>Edited</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "vin",
                label: "VIN",
                original: auditorOriginalValue(activation, "car", "vin"),
                value: auditorValue(review, activation, "car", "vin") || activation.vin,
                placeholder: "VIN",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "engineNumber",
                label: "Engine number",
                original: auditorOriginalValue(activation, "car", "engineNumber"),
                value: auditorValue(review, activation, "car", "engineNumber"),
                placeholder: "Engine number",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "brand",
                label: "Brand",
                original: auditorOriginalValue(activation, "car", "brand"),
                value: auditorValue(review, activation, "car", "brand"),
                placeholder: "Brand",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "model",
                label: "Model",
                original: auditorOriginalValue(activation, "car", "model"),
                value: auditorValue(review, activation, "car", "model"),
                placeholder: "Model",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "year",
                label: "Year",
                original: auditorOriginalValue(activation, "car", "year"),
                value: auditorValue(review, activation, "car", "year"),
                placeholder: "Year",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "color",
                label: "Color",
                original: auditorOriginalValue(activation, "car", "color"),
                value: auditorValue(review, activation, "car", "color"),
                placeholder: "Color",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "warrantyMonths",
                label: "Warranty months",
                original: auditorOriginalValue(activation, "car", "warrantyMonths"),
                value: auditorValue(review, activation, "car", "warrantyMonths") || activation.car?.warrantyMonths || 36,
                type: "number",
                placeholder: "36",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "car",
                field: "warrantyStartDate",
                label: "Warranty start date",
                original: activation.warrantyStartDate || auditorOriginalValue(activation, "car", "warrantyStartDate"),
                value: auditorValue(review, activation, "car", "warrantyStartDate") || activation.warrantyStartDate || activation.car?.warrantyStartDate || "",
                type: "date",
                placeholder: "YYYY-MM-DD",
              })}
            </tbody>
          </table>
        </section>
        <section class="auditor-modal-section">
          <h3>OCR output</h3>
          <table class="auditor-edit-table">
            <thead>
              <tr><th>Field</th><th>Original</th><th>Edited</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "customerNameAr",
                label: "Customer name",
                original: auditorOriginalValue(activation, "ocr", "customerNameAr"),
                value: auditorValue(review, activation, "ocr", "customerNameAr"),
                placeholder: "Arabic customer name",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "customerAddressAr",
                label: "Customer address",
                original: auditorOriginalValue(activation, "ocr", "customerAddressAr"),
                value: auditorValue(review, activation, "ocr", "customerAddressAr") || activation.ocr?.customerAddressAr || "",
                textarea: true,
                placeholder: "Arabic customer address",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "nationalId",
                label: "National ID",
                original: auditorOriginalValue(activation, "ocr", "nationalId"),
                value: auditorValue(review, activation, "ocr", "nationalId"),
                placeholder: "National ID",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "plateNumber",
                label: "Plate number",
                original: auditorOriginalValue(activation, "ocr", "plateNumber"),
                value: auditorValue(review, activation, "ocr", "plateNumber"),
                placeholder: "Plate number",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "vin",
                label: "VIN",
                original: auditorOriginalValue(activation, "ocr", "vin"),
                value: auditorValue(review, activation, "ocr", "vin") || activation.vin,
                placeholder: "VIN",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "chassisNumber",
                label: "Chassis number",
                original: auditorOriginalValue(activation, "ocr", "chassisNumber"),
                value: auditorValue(review, activation, "ocr", "chassisNumber"),
                placeholder: "Chassis number",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "engineNumber",
                label: "Engine number",
                original: auditorOriginalValue(activation, "ocr", "engineNumber"),
                value: auditorValue(review, activation, "ocr", "engineNumber"),
                placeholder: "Engine number",
              })}
              ${renderAuditorFieldRow({
                activationId: activation.id,
                section: "ocr",
                field: "licenseOwnerNameAr",
                label: "License owner name",
                original: auditorOriginalValue(activation, "ocr", "licenseOwnerNameAr"),
                value: auditorValue(review, activation, "ocr", "licenseOwnerNameAr"),
                placeholder: "Arabic license owner name",
              })}
            </tbody>
          </table>
        </section>
        <section class="auditor-modal-section full-span">
          <h3>Notes</h3>
          <textarea id="auditor-notes" name="notes" placeholder="Auditor notes">${escapeHtml(review.notes || activation.auditor?.notes || "")}</textarea>
        </section>
      </form>
    </div>
    <div class="actions wrap auditor-modal-actions">
      <button class="button primary" type="button" id="auditor-save">Save review</button>
      <button class="button" type="button" id="auditor-approve">Approve</button>
      <button class="button danger" type="button" id="auditor-reject">Reject</button>
    </div>
  `);
  const form = document.querySelector("#auditor-review-form");
  document.querySelector("#auditor-save").addEventListener("click", () => saveAuditorReview(activation.id, form));
  document.querySelector("#auditor-approve").addEventListener("click", () => saveAuditorDecision(activation.id, "approve", form));
  document.querySelector("#auditor-reject").addEventListener("click", () => saveAuditorDecision(activation.id, "reject", form));
  document.querySelector("[data-resend-customer-email]")?.addEventListener("click", async () => {
    try {
      const result = await api("/api/admin/activations/resend-customer-email", {
        method: "POST",
        body: JSON.stringify({ activationId: activation.id }),
      });
      alert(`Customer email resent for ${result.activationId}`);
    } catch (error) {
      alert(error.message);
    }
  });
  document.querySelector("[data-resend-notifications]")?.addEventListener("click", async () => {
    try {
      const result = await api("/api/admin/activations/resend-notifications", {
        method: "POST",
        body: JSON.stringify({ activationId: activation.id }),
      });
      alert(`Notification resend completed for ${result.activationId}`);
    } catch (error) {
      alert(error.message);
    }
  });
}

function extractTokenFromQr(value) {
  try {
    const parsed = new URL(value);
    return parsed.searchParams.get("t") || value;
  } catch {
    return value;
  }
}

async function scanQrToInput(inputSelector) {
  const input = document.querySelector(inputSelector);
  if (!navigator.mediaDevices?.getUserMedia) {
    alert("Camera is not available on this URL. Use an HTTPS Tailscale Funnel URL, upload a QR image, or paste the token manually.");
    return;
  }
  const detector = "BarcodeDetector" in window ? new BarcodeDetector({ formats: ["qr_code"] }) : null;
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "environment" },
    audio: false,
  });
  const overlay = document.createElement("div");
  overlay.className = "qr-scan-modal";
  overlay.innerHTML = `
    <div class="qr-scan-box">
      <video autoplay playsinline></video>
      <div class="scan-frame"></div>
      <button class="button danger" type="button">Cancel</button>
    </div>
  `;
  document.body.append(overlay);
  const video = overlay.querySelector("video");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  video.srcObject = stream;
  let stopped = false;
  const stop = () => {
    stopped = true;
    stream.getTracks().forEach((track) => track.stop());
    overlay.remove();
  };
  overlay.querySelector("button").addEventListener("click", stop);
  const tick = async () => {
    if (stopped) return;
    try {
      if (detector) {
        const codes = await detector.detect(video);
        if (codes.length) {
          input.value = extractTokenFromQr(codes[0].rawValue);
          stop();
          input.dispatchEvent(new Event("change"));
          if (inputSelector === "#customer-token") await lookupCar();
          return;
        }
      } else if (window.jsQR && video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = window.jsQR(imageData.data, imageData.width, imageData.height);
        if (code?.data) {
          input.value = extractTokenFromQr(code.data);
          stop();
          input.dispatchEvent(new Event("change"));
          if (inputSelector === "#customer-token") await lookupCar();
          return;
        }
      }
    } catch {
      stop();
      alert("Could not scan QR. Upload a QR image or paste the token manually.");
      return;
    }
    requestAnimationFrame(tick);
  };
  video.addEventListener("loadedmetadata", tick, { once: true });
}

function decodeQrFromFileInput(fileInputSelector, targetInputSelector, afterDecode) {
  const fileInput = document.querySelector(fileInputSelector);
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Please choose a PNG or JPG QR image.");
      fileInput.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = window.jsQR?.(imageData.data, imageData.width, imageData.height);
        if (!code?.data) {
          alert("Could not read a QR code from this image.");
          fileInput.value = "";
          return;
        }
        const input = document.querySelector(targetInputSelector);
        input.value = extractTokenFromQr(code.data);
        fileInput.value = "";
        if (targetInputSelector === "#customer-token") await lookupCar();
        if (afterDecode) await afterDecode();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function loadConfig() {
  state.config = await api("/api/config");
  await fetchSessionUser();
}

async function adminView() {
  return renderAdminSection("overview");
}

async function renderAdminSection(sectionKey) {
  const current = state.session || await fetchSessionUser();
  if (!current) return navigate("/login");
  if (!canAccessAdminSection(sectionKey)) return navigate(roleHomePath(current.role));
  renderTemplate("admin-view");
  if (!isMobileAdminShell()) closeAdminSidebar();
  bindAdminSidebar(sectionKey === "reports" ? location.pathname : ADMIN_SECTIONS[sectionKey]?.path);
  if (sectionKey === "overview") {
    renderAdminHead("Operations dashboard", "Admin workspace", "View the live state of cars, activations, QR linking, and system access.", `
      <div class="actions wrap">
        <button class="button" id="refresh-admin">Refresh data</button>
        <a class="button" href="/qr/new">Open QR generator</a>
        <a class="button" href="/auditor">Open auditor</a>
      </div>
    `);
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="admin-kpis" id="admin-kpis"></section>
      <section class="grid two">
        <div class="panel">
          <h2>Admin role access</h2>
          <p class="hint">Use the sidebar to move through separated admin pages. Admin can still access QR, Auditor, and PDI workspaces directly.</p>
          <div class="actions wrap">
            <a class="button primary" href="/admin/import">Import cars data</a>
            <a class="button" href="/admin/security">Manage security users</a>
            <a class="button" href="/admin/reports">Open reports</a>
          </div>
        </div>
        <div class="panel">
          <h2>Workspace shortcuts</h2>
          <div class="actions wrap">
            <a class="button" href="/qr/new">QR Generator</a>
            <a class="button" href="/qr/manage">Manage QR</a>
            <a class="button" href="/auditor">Auditor</a>
            <a class="button" href="/pdi">PDI</a>
          </div>
        </div>
      </section>
    `;
    document.querySelector("#refresh-admin").addEventListener("click", refreshAdminOverview);
    await refreshAdminOverview();
    return;
  }
  if (sectionKey === "import") {
    const editCatalog = canEditCatalog();
    renderAdminHead("Master data", "Import cars data", "Upload the car master Excel sheet or add one vehicle manually and save it into the system.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <div class="section-title">
            <div>
              <h2>Import Cars Data</h2>
              <p class="hint">Upload an Excel file with columns like vin, engineNumber, brand, model, year, color, warrantyMonths.</p>
            </div>
          </div>
          ${editCatalog ? `
            <input id="cars-xlsx-file" type="file" accept=".xlsx,.xls" />
            <div class="actions">
              <button class="button primary" id="import-cars-file">Import Excel file</button>
              <button class="button" id="download-template">Download XLSX template</button>
            </div>
          ` : `<p class="hint">This role can view catalog data but cannot import or edit records.</p>`}
        </div>
        <div class="panel">
          <h2>Manual Car Data</h2>
          <p class="hint">Add one vehicle record manually when the Excel sheet is not ready.</p>
          ${editCatalog ? `<div class="actions"><button class="button primary" id="open-car-modal">Add car manually</button></div>` : `<p class="hint">Manual car creation is disabled for this role.</p>`}
        </div>
      </section>
      <section class="panel">
        <div class="section-title">
          <h2>Imported cars preview</h2>
          <button class="button" id="refresh-cars-preview">Refresh</button>
        </div>
        <div id="cars-table" class="table"></div>
      </section>
    `;
    if (editCatalog) {
      document.querySelector("#import-cars-file").addEventListener("click", importCarsWorkbook);
      document.querySelector("#download-template").addEventListener("click", downloadCarsTemplate);
      document.querySelector("#open-car-modal").addEventListener("click", openManualCarModal);
    }
    document.querySelector("#refresh-cars-preview").addEventListener("click", refreshCarsTable);
    await refreshCarsTable();
    return;
  }
  if (sectionKey === "brands") {
    const editCatalog = canEditCatalog();
    renderAdminHead("Catalog settings", "Brands", "Create and manage the brand list used by admin settings and model mapping.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <h2>Add brand</h2>
          ${editCatalog ? `
            <input id="brand-name" placeholder="Brand name" />
            <div class="actions">
              <button class="button primary" id="save-brand">Save brand</button>
            </div>
          ` : `<p class="hint">Brand edits are disabled for this role.</p>`}
          <div id="brand-result"></div>
        </div>
        <div class="panel">
          <div class="section-title">
            <h2>Brands</h2>
            <button class="button" id="refresh-brands">Refresh</button>
          </div>
          <div id="brands-table" class="table"></div>
        </div>
      </section>
    `;
    if (editCatalog) document.querySelector("#save-brand").addEventListener("click", saveBrand);
    document.querySelector("#refresh-brands").addEventListener("click", refreshBrandsPage);
    await refreshBrandsPage();
    return;
  }
  if (sectionKey === "models") {
    const editCatalog = canEditCatalog();
    renderAdminHead("Catalog settings", "Models", "Link every model to a brand and define the owner manual for that model.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <h2>Add model</h2>
          ${editCatalog ? `
            <select id="model-brand"></select>
            <input id="model-name" placeholder="Model name" />
            <input id="model-manual-file" type="file" accept="application/pdf,.pdf" />
            <div class="actions">
              <button class="button primary" id="save-model">Save model</button>
            </div>
          ` : `<p class="hint">Model edits are disabled for this role.</p>`}
          <div id="model-result"></div>
        </div>
        <div class="panel">
          <div class="section-title">
            <h2>Models</h2>
            <button class="button" id="refresh-models">Refresh</button>
          </div>
          <div id="models-table" class="table"></div>
        </div>
      </section>
    `;
    if (editCatalog) document.querySelector("#save-model").addEventListener("click", saveModel);
    document.querySelector("#refresh-models").addEventListener("click", refreshModelsPage);
    await refreshModelsPage();
    return;
  }
  if (sectionKey === "security") {
    renderAdminHead("Security and access", "Security users", "Manage staff accounts here. Role permissions stay available from the roles popup.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="security-shell">
        <div class="panel">
          <div class="section-title">
            <div>
              <h2>Security Users</h2>
              <p class="hint">Click a user card to view or edit details.</p>
            </div>
            <div class="actions wrap">
              <button class="button" id="refresh-staff-users">Refresh</button>
              <button class="button" id="open-staff-roles" type="button">Roles</button>
              <button class="button primary" id="new-staff-user-button" type="button">+</button>
            </div>
          </div>
          <div id="staff-users-grid" class="security-card-grid"></div>
        </div>
      </section>
    `;
    document.querySelector("#refresh-staff-users").addEventListener("click", refreshStaffUsers);
    document.querySelector("#open-staff-roles").addEventListener("click", openStaffRolesModal);
    document.querySelector("#new-staff-user-button").addEventListener("click", openCreateStaffUserModal);
    await refreshStaffUsers();
    return;
  }
  if (sectionKey === "notifications") {
    renderAdminHead("Notifications and email", "SMTP settings", "Configure the outgoing mail server used for customer and auditor notifications.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <div class="section-title">
            <div>
              <h2>SMTP settings</h2>
              <p class="hint">Emails stay off until the SMTP server is enabled and saved.</p>
            </div>
            <span class="chip">Email delivery</span>
          </div>
          <div class="form-grid two-up">
            <label class="full-span smtp-toggle">
              <span>Enabled</span>
              <input id="smtp-enabled" type="checkbox" />
            </label>
            <input id="smtp-host" placeholder="smtp.example.com" />
            <input id="smtp-port" type="number" min="1" max="65535" placeholder="587" />
            <label class="full-span smtp-toggle">
              <span>Secure connection</span>
              <input id="smtp-secure" type="checkbox" />
            </label>
            <label class="full-span smtp-toggle">
              <span>Allow invalid certificate</span>
              <input id="smtp-allow-invalid-cert" type="checkbox" />
            </label>
            <input id="smtp-user" placeholder="SMTP username" />
            <input id="smtp-pass" type="password" placeholder="Leave blank to keep current password" />
            <input id="smtp-from-name" placeholder="From name" />
            <input id="smtp-from-email" placeholder="from@example.com" />
            <input id="smtp-reply-to" placeholder="replyto@example.com" />
            <textarea id="smtp-auditor-recipients" class="full-span" rows="3" placeholder="auditor1@example.com, auditor2@example.com"></textarea>
          </div>
          <p class="hint">Use commas or new lines for multiple auditor recipients.</p>
        </div>
        <div class="panel">
          <div class="section-title">
            <div>
              <h2>Quick test</h2>
              <p class="hint">Send a live test email after saving the SMTP details.</p>
            </div>
            <button class="button" id="refresh-smtp-settings">Reload</button>
          </div>
          <input id="smtp-test-recipient" placeholder="test@example.com" />
          <div class="actions wrap">
            <button class="button primary" id="save-smtp-settings" type="button">Save SMTP settings</button>
            <button class="button" id="test-smtp-settings" type="button">Send test email</button>
          </div>
          <div id="smtp-result"></div>
        </div>
        <div class="panel full-span">
          <div class="section-title">
            <div>
              <h2>Email templates</h2>
              <p class="hint">Create reusable email bodies with automatic links for status, manual download, and certificate download.</p>
            </div>
            <button class="button" id="save-smtp-template" type="button">Save template</button>
          </div>
          <div class="form-grid two-up">
            <select id="smtp-template-key" class="full-span"></select>
            <input id="smtp-template-subject" class="full-span" placeholder="Subject" />
            <div class="full-span smtp-body-switch">
              <button class="button" type="button" data-smtp-body-tab="text">Plain text</button>
              <button class="button" type="button" data-smtp-body-tab="html">HTML</button>
            </div>
            <div class="full-span smtp-body-panel" data-smtp-body-panel="text">
              <label>Plain text body</label>
              <textarea id="smtp-template-text" rows="10" placeholder="Plain text body"></textarea>
            </div>
            <div class="full-span smtp-body-panel" data-smtp-body-panel="html">
              <label>HTML body</label>
              <textarea id="smtp-template-html" rows="10" placeholder="HTML body"></textarea>
            </div>
          </div>
          <p class="hint">Changes to the selected template body save automatically while you type. Use the button if you want to force a save now.</p>
          <div class="grid two compact">
            <div class="panel template-help">
              <h3>Available variables</h3>
              <div class="template-var-table" id="smtp-template-vars"></div>
            </div>
            <div class="panel template-help">
              <h3>Preview links</h3>
              <p class="hint">Use the raw URL variables when you want to build your own anchor tags.</p>
              <ul class="template-link-list">
                <li><code>{{statusUrl}}</code> customer warranty status page</li>
                <li><code>{{certificateUrl}}</code> warranty certificate download</li>
                <li><code>{{manualUrl}}</code> owner manual download</li>
                <li><code>{{auditorUrl}}</code> auditor workspace link</li>
              </ul>
            </div>
          </div>
          <div id="smtp-template-result"></div>
        </div>
      </section>
    `;
    document.querySelector("#refresh-smtp-settings").addEventListener("click", refreshNotificationsPage);
    document.querySelector("#save-smtp-settings").addEventListener("click", saveNotificationsSettings);
    document.querySelector("#test-smtp-settings").addEventListener("click", testNotificationsEmail);
    document.querySelector("#save-smtp-template").addEventListener("click", saveNotificationsTemplate);
    document.querySelector("#smtp-template-key").addEventListener("change", async () => {
      await loadSelectedSmtpTemplate();
    });
    document.querySelectorAll("[data-smtp-body-tab]").forEach((button) => {
      button.addEventListener("click", () => setSmtpTemplateBodyTab(button.dataset.smtpBodyTab));
    });
    document.querySelector("#smtp-template-subject").addEventListener("input", queueSmtpTemplateAutosave);
    document.querySelector("#smtp-template-text").addEventListener("input", () => {
      syncSmtpTemplateHtmlFromText();
      queueSmtpTemplateAutosave();
    });
    document.querySelector("#smtp-template-html").addEventListener("input", queueSmtpTemplateAutosave);
    await refreshNotificationsPage();
    return;
  }
  if (sectionKey === "reports") {
    state.reportPage = reportPageFromPath(location.pathname);
    await renderReportsWorkspace();
    return;
    const canExportReports = hasPermission("reports.export");
    renderAdminHead("Operational reporting", "Reports", "Filter live records and export XLSX snapshots for cars, customer records, QR tokens, and audit events.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two compact" id="report-kpis"></section>
      <section class="report-grid">
        <div class="report-panel">
          <div class="section-title">
            <div>
              <h3>Cars report</h3>
              <p class="hint">Includes activation status beside the car record.</p>
            </div>
            <div class="actions wrap">
              <button class="button" id="refresh-reports">Refresh</button>
              ${canExportReports ? `<button class="button primary" id="export-cars-xlsx">Export XLSX</button>` : ""}
            </div>
          </div>
          <div class="report-filters">
            <input id="report-cars-search" placeholder="Search VIN, engine, brand, customer" />
            <select id="report-cars-activation">
              <option value="">All activation statuses</option>
              <option value="no_activation">No activation</option>
              <option value="pending_whatsapp_verification">Pending WhatsApp</option>
              <option value="pending_auditor_review">Pending review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="whatsapp_expired">WhatsApp expired</option>
            </select>
            <select id="report-cars-status">
              <option value="">All car statuses</option>
              <option value="imported">Imported</option>
              <option value="linked_to_qr">Linked to QR</option>
              <option value="pending_customer_activation">Pending activation</option>
              <option value="activated">Activated</option>
              <option value="activation_rejected">Activation rejected</option>
            </select>
          </div>
          <div id="cars-table" class="table"></div>
        </div>
        <div class="report-panel">
          <div class="section-title">
            <div>
              <h3>Customer report</h3>
              <p class="hint">All customer fields, activation state, and WhatsApp verification.</p>
            </div>
            <div class="actions wrap">
              ${canExportReports ? `<button class="button primary" id="export-customers-xlsx">Export XLSX</button>` : ""}
            </div>
          </div>
          <div class="report-filters">
            <input id="report-customers-search" placeholder="Search ID, VIN, name, phone, email, address" />
            <select id="report-customers-status">
              <option value="">All activation statuses</option>
              <option value="pending_whatsapp_verification">Pending WhatsApp</option>
              <option value="pending_auditor_review">Pending review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="whatsapp_expired">WhatsApp expired</option>
            </select>
            <select id="report-customers-whatsapp">
              <option value="">All WhatsApp states</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
            </select>
          </div>
          <div id="customers-table" class="table"></div>
        </div>
        <div class="report-panel">
          <div class="section-title">
            <div>
              <h3>QR report</h3>
              <p class="hint">Filter by token status and whether the QR is linked.</p>
            </div>
            <div class="actions wrap">
              ${canExportReports ? `<button class="button primary" id="export-qr-xlsx">Export XLSX</button>` : ""}
            </div>
          </div>
          <div class="report-filters">
            <input id="report-qr-search" placeholder="Search token, VIN, or linked by" />
            <select id="report-qr-status">
              <option value="">All statuses</option>
              <option value="printed">Printed</option>
              <option value="linked_to_vin">Linked to VIN</option>
              <option value="activated">Activated</option>
              <option value="lost">Lost</option>
              <option value="replaced">Replaced</option>
            </select>
            <select id="report-qr-linked">
              <option value="">All link states</option>
              <option value="linked">Linked</option>
              <option value="unlinked">Unlinked</option>
            </select>
          </div>
          <div id="qr-report-table" class="table"></div>
        </div>
        <div class="report-panel">
          <div class="section-title">
            <div>
              <h3>Auditor report</h3>
              <p class="hint">Search by actor, action, or metadata.</p>
            </div>
            <div class="actions wrap">
              ${canExportReports ? `<button class="button primary" id="export-auditor-xlsx">Export XLSX</button>` : ""}
            </div>
          </div>
          <div class="report-filters">
            <input id="report-auditor-search" placeholder="Search actor, action, or metadata" />
            <select id="report-auditor-decision">
              <option value="">All actions</option>
              <option value="car_saved">Car saved</option>
              <option value="cars_imported">Cars imported</option>
              <option value="qr_batch_committed">QR batch committed</option>
              <option value="activation_created">Activation created</option>
              <option value="activation_review_saved">Review saved</option>
              <option value="activation_approved">Activation approved</option>
              <option value="activation_rejected">Activation rejected</option>
            </select>
          </div>
          <div id="audit-log-table" class="table"></div>
        </div>
      </section>
    `;
    const reportInputs = [
      "#report-cars-search",
      "#report-cars-activation",
      "#report-cars-status",
      "#report-customers-search",
      "#report-customers-status",
      "#report-customers-whatsapp",
      "#report-qr-search",
      "#report-qr-status",
      "#report-qr-linked",
      "#report-auditor-search",
      "#report-auditor-decision",
    ];
    reportInputs.forEach((selector) => {
      document.querySelector(selector)?.addEventListener("input", refreshAdminReports);
      document.querySelector(selector)?.addEventListener("change", refreshAdminReports);
    });
    document.querySelector("#export-cars-xlsx")?.addEventListener("click", () => downloadWithStaff(`/api/admin/export/reports/cars.xlsx?${reportQueryString({
      q: document.querySelector("#report-cars-search")?.value,
      activationStatus: document.querySelector("#report-cars-activation")?.value,
      carStatus: document.querySelector("#report-cars-status")?.value,
    })}`, "cars-report.xlsx"));
    document.querySelector("#export-customers-xlsx")?.addEventListener("click", () => downloadWithStaff(`/api/admin/export/reports/customers.xlsx?${reportQueryString({
      q: document.querySelector("#report-customers-search")?.value,
      status: document.querySelector("#report-customers-status")?.value,
      whatsapp: document.querySelector("#report-customers-whatsapp")?.value,
    })}`, "customers-report.xlsx"));
    document.querySelector("#export-qr-xlsx")?.addEventListener("click", () => downloadWithStaff(`/api/admin/export/reports/qr.xlsx?${reportQueryString({
      q: document.querySelector("#report-qr-search")?.value,
      status: document.querySelector("#report-qr-status")?.value,
      linked: document.querySelector("#report-qr-linked")?.value,
    })}`, "qr-report.xlsx"));
    document.querySelector("#export-auditor-xlsx")?.addEventListener("click", () => downloadWithStaff(`/api/admin/export/reports/auditor.xlsx?${reportQueryString({
      q: document.querySelector("#report-auditor-search")?.value,
      decision: document.querySelector("#report-auditor-decision")?.value,
      reviewer: document.querySelector("#report-auditor-reviewer")?.value,
      status: document.querySelector("#report-auditor-status")?.value,
    })}`, "audit-report.xlsx"));
    document.querySelector("#refresh-reports").addEventListener("click", refreshAdminReports);
    await refreshAdminReports();
  }
}

function bindAdminSidebar(activePath) {
  document.querySelectorAll(".admin-sidebar-nav a").forEach((link) => {
    const href = link.getAttribute("href");
    const matchedSection = Object.entries(ADMIN_SECTIONS).find(([, value]) => value.path === href)?.[0];
    const isQrLink = href === "/qr/new" || href === "/qr/manage";
    const isAuditorLink = href === "/auditor";
    const isPdiLink = href === "/pdi";
    const isReportChildLink = href.startsWith("/admin/reports/") && href !== "/admin/reports";
    const visible = isQrLink
      ? canAccessQrWorkspace()
      : isAuditorLink
        ? hasPermission("activations.review")
      : isPdiLink
        ? hasPermission("pdi.link")
        : isReportChildLink
          ? hasPermission("reports.view")
          : (!matchedSection || canAccessAdminSection(matchedSection));
    const isReportsLink = href === "/admin/reports" && activePath.startsWith("/admin/reports");
    link.style.display = visible ? "" : "none";
    link.classList.toggle("active", href === activePath || isReportsLink);
    if (!visible) return;
    if (href.startsWith("/")) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        if (isMobileAdminShell()) closeAdminSidebar();
        navigate(href).catch((error) => {
          app.innerHTML = `<p class="error">${error.message}</p>`;
        });
      });
    }
  });
}

function renderAdminHead(eyebrow, title, text, actionsHtml = "") {
  document.querySelector("#admin-head").innerHTML = `
    <div>
      <p class="eyebrow">${eyebrow}</p>
      <h1>${title}</h1>
      <p>${text}</p>
    </div>
    <div class="actions wrap admin-head-actions">
      <button class="button admin-menu-toggle" id="admin-menu-toggle" type="button">Menu</button>
      ${actionsHtml}
    </div>
  `;
  document.querySelector("#admin-menu-toggle")?.addEventListener("click", toggleAdminSidebar);
}

async function refreshAdminOverview() {
  const [cars, activations, qrTokens] = await Promise.all([
    api("/api/admin/cars"),
    api("/api/admin/activations"),
    api("/api/admin/qr"),
  ]);
  const linkedQr = qrTokens.filter((item) => item.vin);
  const pendingActivations = activations.filter((item) => item.status === "pending_whatsapp_verification" || item.status === "pending_auditor_review");
  const verifiedActivations = activations.filter((item) => item.whatsapp?.verified);
  const approvedActivations = activations.filter((item) => item.status === "approved");
  document.querySelector("#admin-kpis").innerHTML = [
    { label: "Cars data", value: cars.length, tone: "teal" },
    { label: "Customer activations", value: activations.length, tone: "amber" },
    { label: "Pending actions", value: pendingActivations.length, tone: "red" },
    { label: "WhatsApp verified", value: verifiedActivations.length, tone: "violet" },
    { label: "Approved", value: approvedActivations.length, tone: "green" },
    { label: "QR linked VIN", value: linkedQr.length, tone: "blue" },
  ].map((item) => `
    <article class="kpi-card ${item.tone}">
      <span>${item.label}</span>
      <strong>${item.value}</strong>
    </article>
  `).join("");
}

async function refreshCarsTable() {
  const cars = await api("/api/admin/cars");
  document.querySelector("#cars-table").innerHTML = table(cars, [
    { label: "VIN", key: "vin" },
    { label: "Engine", key: "engineNumber" },
    { label: "Vehicle", render: (r) => `${r.brand} ${r.model} ${r.year}` },
    { label: "Color", key: "color" },
    { label: "Status", key: "status" },
  ]);
}

async function refreshBrandsPage() {
  const data = await api("/api/admin/settings/brands");
  const editCatalog = canEditCatalog();
  document.querySelector("#brands-table").innerHTML = table(data.brands, [
    { label: "Brand", key: "name" },
    { label: "Updated", key: "updatedAt" },
    { label: "Action", render: (item) => editCatalog ? `<button class="button danger" onclick="deleteBrand('${item.id}')">Delete</button>` : "<span class='hint'>View only</span>" },
  ]);
}

async function saveBrand() {
  if (!canEditCatalog()) {
    document.querySelector("#brand-result").innerHTML = renderErrorBlock("This role cannot edit catalog data");
    return;
  }
  try {
    const data = await api("/api/admin/settings/brands/save", {
      method: "POST",
      body: JSON.stringify({ name: document.querySelector("#brand-name").value }),
    });
    document.querySelector("#brand-result").innerHTML = card("Brand saved", `<p>${data.brands[data.brands.length - 1]?.name || ""}</p>`);
    document.querySelector("#brand-name").value = "";
    await refreshBrandsPage();
  } catch (error) {
    document.querySelector("#brand-result").innerHTML = `<p class="error">${error.message}</p>`;
  }
}

window.deleteBrand = async function deleteBrand(id) {
  if (!canEditCatalog()) return alert("This role cannot edit catalog data");
  if (!confirm("Delete this brand?")) return;
  try {
    await api("/api/admin/settings/brands/delete", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
    await refreshBrandsPage();
  } catch (error) {
    alert(error.message);
  }
};

async function refreshModelsPage() {
  const data = await api("/api/admin/settings/models");
  const editCatalog = canEditCatalog();
  const brandSelect = document.querySelector("#model-brand");
  if (brandSelect) {
    brandSelect.innerHTML = `<option value="">Select brand</option>${data.brands.map((brand) => `<option value="${brand.id}">${brand.name}</option>`).join("")}`;
  }
  document.querySelector("#models-table").innerHTML = table(data.models, [
    { label: "Brand", key: "brandName" },
    { label: "Model", key: "name" },
    { label: "Owner manual", render: (item) => item.manualUrl ? `<a href="${item.manualUrl}" target="_blank" rel="noreferrer">${item.manualFileName || "Open PDF"}</a>` : "<span class='hint'>none</span>" },
    { label: "Updated", key: "updatedAt" },
    { label: "Action", render: (item) => editCatalog ? `<button class="button danger" onclick="deleteModel('${item.id}')">Delete</button>` : "<span class='hint'>View only</span>" },
  ]);
}

async function saveModel() {
  if (!canEditCatalog()) {
    document.querySelector("#model-result").innerHTML = renderErrorBlock("This role cannot edit catalog data");
    return;
  }
  try {
    const file = document.querySelector("#model-manual-file").files?.[0];
    const manualFileDataUrl = file ? await readFileAsDataUrl(file) : "";
    if (file && file.type !== "application/pdf") throw new Error("Owner manual must be a PDF file");
    await api("/api/admin/settings/models/save", {
      method: "POST",
      body: JSON.stringify({
        brandId: document.querySelector("#model-brand").value,
        name: document.querySelector("#model-name").value,
        manualFileDataUrl,
      }),
    });
    document.querySelector("#model-result").innerHTML = card("Model saved", `<p>Model record saved successfully.</p>`);
    document.querySelector("#model-name").value = "";
    document.querySelector("#model-manual-file").value = "";
    await refreshModelsPage();
  } catch (error) {
    document.querySelector("#model-result").innerHTML = `<p class="error">${error.message}</p>`;
  }
}

window.deleteModel = async function deleteModel(id) {
  if (!canEditCatalog()) return alert("This role cannot edit catalog data");
  if (!confirm("Delete this model?")) return;
  try {
    await api("/api/admin/settings/models/delete", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
    await refreshModelsPage();
  } catch (error) {
    alert(error.message);
  }
};

async function importCarsWorkbook() {
  if (!canEditCatalog()) {
    alert("This role cannot edit catalog data");
    return;
  }
  const file = document.querySelector("#cars-xlsx-file").files?.[0];
  if (!file) {
    alert("Choose an Excel file first.");
    return;
  }
  const bytes = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(bytes);
  try {
    const result = await api("/api/admin/cars/import", {
      method: "POST",
      body: JSON.stringify({ fileBase64: base64 }),
    });
    alert(`Imported ${result.imported} cars`);
    document.querySelector("#cars-xlsx-file").value = "";
    await refreshCarsTable();
  } catch (error) {
    alert(error.message);
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function downloadCarsTemplate(event) {
  if (!canEditCatalog()) {
    event.preventDefault();
    alert("This role cannot edit catalog data");
    return;
  }
  event.preventDefault();
  downloadWithStaff("/api/admin/cars/template.xlsx", "cars-template.xlsx");
}

function openManualCarModal() {
  if (!canEditCatalog()) {
    alert("This role cannot edit catalog data");
    return;
  }
  document.body.insertAdjacentHTML("beforeend", document.querySelector("#car-modal-template").innerHTML);
  document.querySelector("#close-car-modal").addEventListener("click", closeManualCarModal);
  document.querySelector("#car-modal").addEventListener("click", (event) => {
    if (event.target.id === "car-modal") closeManualCarModal();
  });
  document.querySelector("#save-manual-car").addEventListener("click", saveManualCar);
  loadManualCarOptions().catch((error) => {
    document.querySelector("#manual-car-result").innerHTML = `<p class="error">${error.message}</p>`;
  });
}

function closeManualCarModal() {
  document.querySelector("#car-modal")?.remove();
}

async function saveManualCar() {
  if (!canEditCatalog()) {
    document.querySelector("#manual-car-result").innerHTML = renderErrorBlock("This role cannot edit catalog data");
    return;
  }
  const vin = document.querySelector("#manual-car-vin").value.trim();
  const engineNumber = document.querySelector("#manual-car-engine").value.trim();
  const brandSelect = document.querySelector("#manual-car-brand");
  const modelSelect = document.querySelector("#manual-car-model");
  const brand = brandSelect.selectedOptions[0]?.textContent.trim() || "";
  const model = modelSelect.selectedOptions[0]?.textContent.trim() || "";
  const year = document.querySelector("#manual-car-year").value.trim();
  const color = document.querySelector("#manual-car-color").value.trim();
  const warrantyMonths = document.querySelector("#manual-car-warranty").value;
  if (vin.length !== 17) {
    document.querySelector("#manual-car-result").innerHTML = renderErrorBlock("VIN must be exactly 17 characters.");
    return;
  }
  if (!brandSelect.value || !brand) {
    document.querySelector("#manual-car-result").innerHTML = renderErrorBlock("Choose a saved brand.");
    return;
  }
  if (!modelSelect.value || !model) {
    document.querySelector("#manual-car-result").innerHTML = renderErrorBlock("Choose a saved model.");
    return;
  }
  const payload = {
    vin,
    engineNumber,
    brand,
    model,
    year,
    color,
    warrantyMonths,
  };
  try {
    const result = await api("/api/admin/cars/save", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    document.querySelector("#manual-car-result").innerHTML = card("Car saved", `
      <p><strong>${result.car.brand} ${result.car.model}</strong></p>
      <p>VIN: ${result.car.vin}</p>
    `);
    await refreshCarsTable();
  } catch (error) {
    document.querySelector("#manual-car-result").innerHTML = renderErrorBlock(error.message);
  }
}

async function loadManualCarOptions() {
  if (!canEditCatalog()) throw new Error("This role cannot edit catalog data");
  const data = await api("/api/admin/settings/models");
  const brandSelect = document.querySelector("#manual-car-brand");
  const modelSelect = document.querySelector("#manual-car-model");
  brandSelect.innerHTML = `<option value="">Select brand</option>${data.brands.map((brand) => `<option value="${brand.id}">${brand.name}</option>`).join("")}`;
  modelSelect.innerHTML = `<option value="">Select model</option>`;
  modelSelect.disabled = true;
  const applyModels = () => {
    if (!brandSelect.value) {
      modelSelect.innerHTML = `<option value="">Select model</option>`;
      modelSelect.disabled = true;
      return;
    }
    const filtered = data.models.filter((model) => model.brandId === brandSelect.value);
    modelSelect.innerHTML = `<option value="">Select model</option>${filtered.map((model) => `<option value="${model.id}">${model.name}</option>`).join("")}`;
    modelSelect.disabled = false;
  };
  brandSelect.addEventListener("change", applyModels);
  applyModels();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected file"));
    reader.readAsDataURL(file);
  });
}

function renderErrorBlock(message) {
  return `<div class="error-block">${String(message || "").split("\n").map((line) => `<div>${line}</div>`).join("")}</div>`;
}

async function downloadWithStaff(path, filename) {
  const res = await fetch(path, {
    credentials: "same-origin",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: res.statusText }));
    alert(data.error || res.statusText);
    return;
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadCars(event) {
  event.preventDefault();
  downloadWithStaff("/api/admin/export/cars.csv", "cars.csv");
}

function downloadActivations(event) {
  event.preventDefault();
  downloadWithStaff("/api/admin/export/activations.csv", "activations.csv");
}

function reportValue(value, fallback = "<span class='hint'>-</span>") {
  const text = String(value ?? "").trim();
  return text ? escapeHtml(text) : fallback;
}

function reportStatusChip(value) {
  const text = String(value ?? "").trim();
  return `<span class="chip">${escapeHtml(text || "-")}</span>`;
}

function reportQueryString(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    const text = String(value ?? "").trim();
    if (text) query.set(key, text);
  });
  return query.toString();
}

function reportDownload(url, filename) {
  return downloadWithStaff(url, filename);
}

function reportActivationStatus(activation) {
  return activation?.status || "no_activation";
}

function reportCustomerSource(activation) {
  return activation?.review?.customer || activation?.customer || {};
}

function filterCarsReportData(cars, activations, filters) {
  const q = String(filters.q || "").trim().toLowerCase();
  const activationStatus = String(filters.activationStatus || "").trim();
  const carStatus = String(filters.carStatus || "").trim();
  return cars.filter((car) => {
    const activation = activations.find((item) => item.vin === car.vin);
    const haystack = [
      car.vin,
      car.engineNumber,
      car.brand,
      car.model,
      car.year,
      car.color,
      car.status,
      activation?.status,
      activation?.customer?.name,
      activation?.customer?.phone,
      activation?.customer?.email,
      activation?.customer?.address,
    ].join(" ").toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (activationStatus && reportActivationStatus(activation) !== activationStatus) return false;
    if (carStatus && String(car.status || "").trim() !== carStatus) return false;
    return true;
  }).map((car) => {
    const activation = activations.find((item) => item.vin === car.vin) || null;
    return { car, activation };
  });
}

function filterCustomersReportData(activations, filters) {
  const q = String(filters.q || "").trim().toLowerCase();
  const status = String(filters.status || "").trim();
  const whatsapp = String(filters.whatsapp || "").trim();
  return activations.filter((activation) => {
    const customer = reportCustomerSource(activation);
    const haystack = [
      activation.id,
      activation.vin,
      activation.status,
      customer.name,
      customer.phone,
      customer.email,
      customer.address,
      activation.whatsapp?.verifiedPhone,
      activation.auditor?.notes,
    ].join(" ").toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (status && activation.status !== status) return false;
    if (whatsapp && (activation.whatsapp?.verified ? "verified" : "pending") !== whatsapp) return false;
    return true;
  });
}

function filterQrReportData(qrTokens, filters) {
  const q = String(filters.q || "").trim().toLowerCase();
  const status = String(filters.status || "").trim();
  const linked = String(filters.linked || "").trim();
  return qrTokens.filter((qr) => {
    const haystack = [
      qr.token,
      qr.vin,
      qr.status,
      qr.linkedBy,
    ].join(" ").toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (status && qr.status !== status) return false;
    if (linked && (qr.vin ? "linked" : "unlinked") !== linked) return false;
    return true;
  });
}

function filterAuditReportData(auditLog, filters) {
  const q = String(filters.q || "").trim().toLowerCase();
  const action = String(filters.action || "").trim();
  return auditLog.filter((item) => {
    const haystack = [
      item.createdAt,
      item.actor,
      item.action,
      JSON.stringify(item.meta || {}),
    ].join(" ").toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (action && item.action !== action) return false;
    return true;
  });
}

function filterAuditorReportData(activations, filters) {
  const q = String(filters.q || "").trim().toLowerCase();
  const decision = String(filters.decision || "").trim();
  const reviewer = String(filters.reviewer || "").trim();
  const status = String(filters.status || "").trim();
  return activations.filter((activation) => {
    const review = activation.review || {};
    const auditor = activation.auditor || {};
    if (!review.editedAt && !auditor.decidedAt) return false;
    const customer = review.customer || activation.customer || {};
    const car = review.car || activation.car || {};
    const haystack = [
      activation.id,
      activation.vin,
      activation.status,
      auditor.by,
      auditor.notes,
      review.notes,
      customer.name,
      customer.phone,
      customer.email,
      customer.address,
      car.brand,
      car.model,
      car.year,
      JSON.stringify(review.ocr || {}),
    ].join(" ").toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (decision && (activation.status || "") !== decision) return false;
    if (reviewer && String(auditor.by || "").trim().toLowerCase() !== reviewer) return false;
    if (status && String(activation.status || "").trim() !== status) return false;
    return true;
  });
}

async function renderReportsWorkspace() {
  const page = state.reportPage || "home";
  const canExportReports = hasPermission("reports.export");
  const [cars, activations, qrTokens, auditLog] = await Promise.all([
    api("/api/admin/cars"),
    api("/api/admin/activations"),
    api("/api/admin/qr"),
    api("/api/admin/audit-log"),
  ]);

  const kpis = [
    { label: "Cars", value: cars.length, tone: "teal" },
    { label: "Customers", value: activations.length, tone: "amber" },
    { label: "QR tokens", value: qrTokens.length, tone: "violet" },
    { label: "Audit events", value: auditLog.length, tone: "blue" },
  ];

  renderAdminHead(
    "Operational reporting",
    reportPageTitle(page),
    reportPageDescription(page),
    page === "home" ? "" : `<div class="actions wrap"><a class="button" href="/admin/reports">All reports</a><button class="button" id="refresh-reports" type="button">Refresh</button>${canExportReports ? "<button class='button primary' id='export-active-report' type='button'>Export XLSX</button>" : ""}</div>`
  );

  if (page === "home") {
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two compact" id="report-kpis"></section>
      <section class="panel">
        <div class="section-title">
          <div>
            <h2>Choose a report</h2>
            <p class="hint">Each report opens on its own page with dedicated filters and an XLSX export.</p>
          </div>
        </div>
        <div class="report-home-grid">
          ${Object.entries(REPORT_PAGES).filter(([key]) => key !== "home").map(([, info]) => `
            <a class="report-home-card" href="${info.path}">
              <strong>${escapeHtml(info.label)}</strong>
              <span class="hint">${escapeHtml(reportPageDescription(info.label.toLowerCase()) || "")}</span>
            </a>
          `).join("")}
        </div>
      </section>
    `;
    document.querySelector("#report-kpis").innerHTML = kpis.map((item) => `
      <article class="kpi-card ${item.tone}">
        <span>${item.label}</span>
        <strong>${item.value}</strong>
      </article>
    `).join("");
    return;
  }

  const sections = {
    cars: {
      title: "Cars report",
      hint: "Includes activation status beside the car record.",
      filters: `
        <input id="report-cars-search" placeholder="Search VIN, engine, brand, customer" />
        <select id="report-cars-activation">
          <option value="">All activation statuses</option>
          <option value="no_activation">No activation</option>
          <option value="pending_whatsapp_verification">Pending WhatsApp</option>
          <option value="pending_auditor_review">Pending review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="whatsapp_expired">WhatsApp expired</option>
        </select>
        <select id="report-cars-status">
          <option value="">All car statuses</option>
          <option value="imported">Imported</option>
          <option value="linked_to_qr">Linked to QR</option>
          <option value="pending_customer_activation">Pending activation</option>
          <option value="activated">Activated</option>
          <option value="activation_rejected">Activation rejected</option>
        </select>
      `,
      export: () => `/api/admin/export/reports/cars.xlsx?${reportQueryString({
        q: document.querySelector("#report-cars-search")?.value,
        activationStatus: document.querySelector("#report-cars-activation")?.value,
        carStatus: document.querySelector("#report-cars-status")?.value,
      })}`,
      table: () => {
        const filtered = filterCarsReportData(cars, activations, {
          q: document.querySelector("#report-cars-search")?.value,
          activationStatus: document.querySelector("#report-cars-activation")?.value,
          carStatus: document.querySelector("#report-cars-status")?.value,
        });
        return table(filtered.map(({ car, activation }) => ({
          vin: car.vin,
          engineNumber: car.engineNumber,
          vehicle: `${car.brand} ${car.model} ${car.year}`.trim(),
          color: car.color,
          carStatus: car.status,
          activationStatus: reportActivationStatus(activation),
          customerName: activation?.customer?.name || "",
          customerPhone: activation?.customer?.phone || "",
        })), [
          { label: "VIN", render: (r) => reportValue(r.vin) },
          { label: "Engine", render: (r) => reportValue(r.engineNumber) },
          { label: "Vehicle", render: (r) => reportValue(r.vehicle) },
          { label: "Color", render: (r) => reportValue(r.color) },
          { label: "Car status", render: (r) => reportStatusChip(r.carStatus) },
          { label: "Activation status", render: (r) => reportStatusChip(r.activationStatus) },
          { label: "Customer", render: (r) => `${reportValue(r.customerName)}<br>${reportValue(r.customerPhone)}` },
        ]);
      },
    },
    customers: {
      title: "Customer report",
      hint: "All customer fields, activation state, and WhatsApp verification.",
      filters: `
        <input id="report-customers-search" placeholder="Search ID, VIN, name, phone, email, address" />
        <select id="report-customers-status">
          <option value="">All activation statuses</option>
          <option value="pending_whatsapp_verification">Pending WhatsApp</option>
          <option value="pending_auditor_review">Pending review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="whatsapp_expired">WhatsApp expired</option>
        </select>
        <select id="report-customers-whatsapp">
          <option value="">All WhatsApp states</option>
          <option value="verified">Verified</option>
          <option value="pending">Pending</option>
        </select>
      `,
      export: () => `/api/admin/export/reports/customers.xlsx?${reportQueryString({
        q: document.querySelector("#report-customers-search")?.value,
        status: document.querySelector("#report-customers-status")?.value,
        whatsapp: document.querySelector("#report-customers-whatsapp")?.value,
      })}`,
      table: () => {
        const filtered = filterCustomersReportData(activations, {
          q: document.querySelector("#report-customers-search")?.value,
          status: document.querySelector("#report-customers-status")?.value,
          whatsapp: document.querySelector("#report-customers-whatsapp")?.value,
        });
        return table(filtered.map((activation) => {
          const customer = reportCustomerSource(activation);
          const car = cars.find((item) => item.vin === activation.vin) || {};
          return {
            id: activation.id,
            vin: activation.vin,
            customerName: customer.name || "",
            customerPhone: customer.phone || "",
            customerEmail: customer.email || "",
            customerAddress: customer.address || "",
            car: `${car.brand || ""} ${car.model || ""} ${car.year || ""}`.trim(),
            activationStatus: activation.status,
            whatsapp: activation.whatsapp?.verified ? "verified" : "pending",
            approvedAt: activation.auditor?.decidedAt || "",
          };
        }), [
          { label: "Activation ID", render: (r) => reportValue(r.id) },
          { label: "VIN", render: (r) => reportValue(r.vin) },
          { label: "Customer name", render: (r) => reportValue(r.customerName) },
          { label: "Phone", render: (r) => reportValue(r.customerPhone) },
          { label: "Email", render: (r) => reportValue(r.customerEmail) },
          { label: "Address", render: (r) => reportValue(r.customerAddress) },
          { label: "Car", render: (r) => reportValue(r.car) },
          { label: "Activation", render: (r) => reportStatusChip(r.activationStatus) },
          { label: "WhatsApp", render: (r) => reportStatusChip(r.whatsapp) },
          { label: "Approved", render: (r) => reportValue(r.approvedAt) },
        ]);
      },
    },
    qr: {
      title: "QR report",
      hint: "Filter by token status and whether the QR is linked.",
      filters: `
        <input id="report-qr-search" placeholder="Search token, VIN, or linked by" />
        <select id="report-qr-status">
          <option value="">All statuses</option>
          <option value="printed">Printed</option>
          <option value="linked_to_vin">Linked to VIN</option>
          <option value="activated">Activated</option>
          <option value="lost">Lost</option>
          <option value="replaced">Replaced</option>
        </select>
        <select id="report-qr-linked">
          <option value="">All link states</option>
          <option value="linked">Linked</option>
          <option value="unlinked">Unlinked</option>
        </select>
      `,
      export: () => `/api/admin/export/reports/qr.xlsx?${reportQueryString({
        q: document.querySelector("#report-qr-search")?.value,
        status: document.querySelector("#report-qr-status")?.value,
        linked: document.querySelector("#report-qr-linked")?.value,
      })}`,
      table: () => {
        const filtered = filterQrReportData(qrTokens, {
          q: document.querySelector("#report-qr-search")?.value,
          status: document.querySelector("#report-qr-status")?.value,
          linked: document.querySelector("#report-qr-linked")?.value,
        });
        return table(filtered, [
          { label: "Token", render: (r) => `<small>${reportValue(r.token)}</small>` },
          { label: "VIN", render: (r) => reportValue(r.vin, "<span class='hint'>not linked</span>") },
          { label: "Status", render: (r) => reportStatusChip(r.status) },
          { label: "Linked by", render: (r) => reportValue(r.linkedBy) },
          { label: "Linked at", render: (r) => reportValue(r.linkedAt) },
          { label: "Created", render: (r) => reportValue(r.createdAt) },
        ]);
      },
    },
    auditor: {
      title: "Auditor report",
      hint: "Review the auditor's work, edited fields, notes, and decisions.",
      filters: `
        <input id="report-auditor-search" placeholder="Search activation, VIN, reviewer, or notes" />
        <select id="report-auditor-decision">
          <option value="">All decisions</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <input id="report-auditor-reviewer" placeholder="Reviewer username" />
        <select id="report-auditor-status">
          <option value="">All activation statuses</option>
          <option value="pending_auditor_review">Pending review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      `,
      export: () => `/api/admin/export/reports/auditor.xlsx?${reportQueryString({
        q: document.querySelector("#report-auditor-search")?.value,
        decision: document.querySelector("#report-auditor-decision")?.value,
        reviewer: document.querySelector("#report-auditor-reviewer")?.value,
        status: document.querySelector("#report-auditor-status")?.value,
      })}`,
      table: () => {
        const filtered = filterAuditorReportData(activations, {
          q: document.querySelector("#report-auditor-search")?.value,
          decision: document.querySelector("#report-auditor-decision")?.value,
          reviewer: document.querySelector("#report-auditor-reviewer")?.value,
          status: document.querySelector("#report-auditor-status")?.value,
        });
        return table(filtered.map((activation) => {
          const review = activation.review || {};
          const auditor = activation.auditor || {};
          const customer = review.customer || activation.customer || {};
          const car = review.car || cars.find((item) => item.vin === activation.vin) || {};
          const original = review.original || {};
          const changedCount = ["customer", "car", "ocr"].reduce((count, section) => {
            const originalSection = original[section] || {};
            const reviewSection = review[section] || {};
            return count + Object.keys(reviewSection).filter((key) => String(reviewSection[key] ?? "") !== String(originalSection[key] ?? "")).length;
          }, 0);
          return {
            id: activation.id,
            vin: activation.vin,
            reviewer: auditor.by || review.by || "",
            decision: activation.status,
            reviewedAt: review.editedAt || "",
            decidedAt: auditor.decidedAt || "",
            notes: auditor.notes || review.notes || "",
            changedCount,
            customerName: customer.name || "",
            customerPhone: customer.phone || "",
            car: `${car.brand || ""} ${car.model || ""} ${car.year || ""}`.trim(),
          };
        }), [
          { label: "Activation ID", render: (r) => reportValue(r.id) },
          { label: "VIN", render: (r) => reportValue(r.vin) },
          { label: "Reviewer", render: (r) => reportValue(r.reviewer) },
          { label: "Decision", render: (r) => reportStatusChip(r.decision) },
          { label: "Reviewed at", render: (r) => reportValue(r.reviewedAt) },
          { label: "Decided at", render: (r) => reportValue(r.decidedAt) },
          { label: "Changed fields", render: (r) => reportValue(r.changedCount) },
          { label: "Customer", render: (r) => `${reportValue(r.customerName)}<br>${reportValue(r.customerPhone)}` },
          { label: "Car", render: (r) => reportValue(r.car) },
          { label: "Notes", render: (r) => `<small>${reportValue(r.notes, "<span class='hint'>-</span>")}</small>` },
        ]);
      },
    },
  };

  const section = sections[page];
  if (!section) return navigate("/admin/reports");
  document.querySelector("#admin-page-content").innerHTML = `
    ${page === "home" ? "" : `<section class="panel report-nav-panel">${reportPageNav(page)}</section>`}
    ${page === "home" ? `<section class="grid two compact" id="report-kpis"></section>` : ""}
    ${page === "home" ? "" : `
      <section class="panel report-sheet">
        <div class="section-title">
          <div>
            <h2>${escapeHtml(section.title)}</h2>
            <p class="hint">${escapeHtml(section.hint)}</p>
          </div>
          <div class="actions wrap">
            <button class="button" id="refresh-reports" type="button">Refresh</button>
            ${canExportReports ? `<button class="button primary" id="export-active-report" type="button">Export XLSX</button>` : ""}
          </div>
        </div>
        <div class="report-filters">${section.filters}</div>
        <div class="table" id="active-report-table"></div>
      </section>
    `}
  `;

  if (page === "home") {
    document.querySelector("#report-kpis").innerHTML = kpis.map((item) => `
      <article class="kpi-card ${item.tone}">
        <span>${item.label}</span>
        <strong>${item.value}</strong>
      </article>
    `).join("");
    return;
  }

  const refresh = async () => {
    document.querySelector("#active-report-table").innerHTML = section.table();
  };
  const inputIds = {
    cars: ["#report-cars-search", "#report-cars-activation", "#report-cars-status"],
    customers: ["#report-customers-search", "#report-customers-status", "#report-customers-whatsapp"],
    qr: ["#report-qr-search", "#report-qr-status", "#report-qr-linked"],
    auditor: ["#report-auditor-search", "#report-auditor-decision", "#report-auditor-reviewer", "#report-auditor-status"],
  }[page] || [];
  inputIds.forEach((selector) => {
    document.querySelector(selector)?.addEventListener("input", refresh);
    document.querySelector(selector)?.addEventListener("change", refresh);
  });
  document.querySelector("#refresh-reports")?.addEventListener("click", refresh);
  document.querySelector("#export-active-report")?.addEventListener("click", () => {
    downloadWithStaff(section.export(), `${page}-report.xlsx`);
  });
  await refresh();
}

async function refreshAdminReports() {
  return renderReportsWorkspace();
}

async function refreshStaffRoles() {
  const data = await api("/api/admin/settings/staff-roles");
  state.staffRoleData = data;
  const grid = document.querySelector("#staff-roles-grid");
  if (!grid) return;
  grid.innerHTML = data.roles.map((role) => securityRoleCard(role)).join("");
  grid.querySelectorAll("[data-role]").forEach((cardEl) => {
    cardEl.addEventListener("click", () => openRolePermissions(cardEl.dataset.role));
  });
}

async function openStaffRolesModal() {
  const data = state.staffRoleData || await api("/api/admin/settings/staff-roles");
  state.staffRoleData = data;
  openSecurityModal(`
    <div class="section-title">
      <div>
        <p class="eyebrow">Security roles</p>
        <h2>Role permissions</h2>
        <p class="hint">Select a role card to edit permissions or rotate its key.</p>
      </div>
      <button class="button" data-close-security-modal>Close</button>
    </div>
    <div class="security-card-grid">
      ${data.roles.map((role) => securityRoleCard(role)).join("")}
    </div>
  `);
  document.querySelectorAll("#security-modal [data-role]").forEach((cardEl) => {
    cardEl.addEventListener("click", () => {
      closeSecurityModal();
      openRolePermissions(cardEl.dataset.role);
    });
  });
}

window.openRolePermissions = async function openRolePermissions(role) {
  const data = state.staffRoleData || await api("/api/admin/settings/staff-roles");
  state.staffRoleData = data;
  const current = data.roles.find((item) => item.role === role);
  if (!current) return;
  state.securityModal = { kind: "role", role };
  openSecurityModal(`
    <div class="section-title">
      <div>
        <p class="eyebrow">Security role</p>
        <h2>${current.label}</h2>
        <p class="hint">${current.role}</p>
      </div>
      <button class="button" data-close-security-modal>Close</button>
    </div>
    <div class="chip-list security-modal-meta">
      <span class="chip">${current.hasKey ? "key set" : "key missing"}</span>
      <span class="chip">${current.permissions.length} permissions</span>
      <span class="chip">updated ${current.updatedAt ? new Date(current.updatedAt).toLocaleString() : "-"}</span>
    </div>
    <div class="permission-grid">
      ${(data.permissions || []).map((permission) => `
        <label class="permission-item">
          <input type="checkbox" data-role-permission="${permission.permission}" ${current.permissions.includes(permission.permission) ? "checked" : ""} />
          <span>${permission.label}</span>
        </label>
      `).join("")}
    </div>
    <div class="actions wrap">
      <button class="button" id="rotate-role-key">Rotate key</button>
      <button class="button primary" id="save-role-permissions">Save permissions</button>
    </div>
  `);
  document.querySelector("#rotate-role-key").addEventListener("click", async () => {
    closeSecurityModal();
    await rotateStaffRole(role);
  });
  document.querySelector("#save-role-permissions").addEventListener("click", async () => {
    const selected = [...document.querySelectorAll("[data-role-permission]:checked")].map((input) => input.dataset.rolePermission);
    try {
      await api("/api/admin/settings/staff-roles/permissions", {
        method: "POST",
        body: JSON.stringify({ role, permissions: selected }),
      });
      await refreshStaffRoles();
      openRolePermissions(role);
    } catch (error) {
      alert(error.message);
    }
  });
};

window.rotateStaffRole = async function rotateStaffRole(role) {
  if (!confirm(`Rotate ${role} access key? Existing saved keys for this role will stop working for new logins.`)) return;
  try {
    const result = await api("/api/admin/settings/staff-roles/rotate", {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    await refreshStaffRoles();
    alert(`New key for ${result.label}:\n${result.key}`);
    await openRolePermissions(role);
  } catch (error) {
    alert(error.message);
  }
};

async function refreshStaffUsers() {
  const data = await api("/api/admin/settings/staff-users");
  state.staffUsersData = data;
  const roleSelect = document.querySelector("#new-staff-role");
  if (roleSelect) {
    roleSelect.innerHTML = data.roles.map((role) => `<option value="${role}">${ROLE_LABELS[role] || role}</option>`).join("");
  }
  const grid = document.querySelector("#staff-users-grid");
  if (!grid) return;
  grid.innerHTML = data.users.map((user) => securityUserCard(user)).join("");
  grid.querySelectorAll("[data-user-id]").forEach((cardEl) => {
    cardEl.addEventListener("click", () => openStaffUserModal(cardEl.dataset.userId));
  });
}

async function refreshNotificationsPage() {
  const data = await api("/api/admin/settings/smtp");
  state.smtpSettingsData = data.smtp;
  const smtp = data.smtp || {};
  const templates = smtp.templates || {};
  const setValue = (selector, value) => {
    const input = document.querySelector(selector);
    if (!input) return;
    if (input.type === "checkbox") input.checked = Boolean(value);
    else input.value = value ?? "";
  };
  setValue("#smtp-enabled", smtp.enabled);
  setValue("#smtp-host", smtp.host);
  setValue("#smtp-port", smtp.port);
  setValue("#smtp-secure", smtp.secure);
  setValue("#smtp-allow-invalid-cert", smtp.allowInvalidCert);
  setValue("#smtp-user", smtp.user);
  setValue("#smtp-pass", "");
  setValue("#smtp-from-name", smtp.fromName);
  setValue("#smtp-from-email", smtp.fromEmail);
  setValue("#smtp-reply-to", smtp.replyTo);
  setValue("#smtp-auditor-recipients", smtp.auditorRecipients);
  setValue("#smtp-test-recipient", smtp.testRecipient);
  const templateSelect = document.querySelector("#smtp-template-key");
  if (templateSelect) {
    templateSelect.innerHTML = Object.entries(SMTP_TEMPLATE_LABELS).map(([key, label]) => `<option value="${key}">${label}</option>`).join("");
    if (!state.smtpTemplateKey || !SMTP_TEMPLATE_LABELS[state.smtpTemplateKey]) state.smtpTemplateKey = "activationCreatedCustomer";
    templateSelect.value = state.smtpTemplateKey;
  }
  renderSmtpTemplateEditor(templates, state.smtpTemplateKey || "activationCreatedCustomer");
  const result = document.querySelector("#smtp-result");
  if (result) {
    result.innerHTML = smtp.enabled
      ? `<p class="hint">SMTP is enabled. Last updated ${smtp.updatedAt ? new Date(smtp.updatedAt).toLocaleString() : "-"}</p>`
      : `<p class="hint">SMTP is disabled until you save the settings and enable it.</p>`;
  }
}

function renderSmtpTemplateEditor(templates, key) {
  const template = templates?.[key] || {};
  const subject = document.querySelector("#smtp-template-subject");
  const text = document.querySelector("#smtp-template-text");
  const html = document.querySelector("#smtp-template-html");
  const vars = document.querySelector("#smtp-template-vars");
  if (subject) subject.value = template.subject || "";
  if (text) text.value = template.text || "";
  if (html) html.value = template.html || "";
  state.smtpTemplateDirty = false;
  document.querySelector("#save-smtp-template")?.classList.remove("pending");
  setSmtpTemplateBodyTab(state.smtpTemplateBodyTab || "text", true);
  if (vars) {
    vars.innerHTML = `
      <table class="template-var-table-inner">
        <thead>
          <tr>
            <th>Variable</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          ${SMTP_TEMPLATE_VARS.map((item) => `
            <tr>
              <td><code>${item.variable}</code></td>
              <td>${escapeHtml(item.description)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }
}

function setSmtpTemplateBodyTab(tab, silent = false) {
  state.smtpTemplateBodyTab = tab === "html" ? "html" : "text";
  document.querySelectorAll("[data-smtp-body-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.smtpBodyTab === state.smtpTemplateBodyTab);
  });
  document.querySelectorAll("[data-smtp-body-panel]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.smtpBodyPanel !== state.smtpTemplateBodyTab);
  });
  if (!silent) {
    const focused = document.querySelector(state.smtpTemplateBodyTab === "html" ? "#smtp-template-html" : "#smtp-template-text");
    focused?.focus();
  }
}

function plainTextToHtml(text) {
  const escaped = escapeHtml(String(text || ""));
  return escaped
    .split(/\n\s*\n/g)
    .map((block) => `<p>${block.replace(/\n/g, "<br>")}</p>`)
    .join("") || "<p></p>";
}

function syncSmtpTemplateHtmlFromText() {
  const text = document.querySelector("#smtp-template-text");
  const html = document.querySelector("#smtp-template-html");
  if (!text || !html) return;
  html.value = plainTextToHtml(text.value);
}

async function loadSelectedSmtpTemplate() {
  if (state.smtpTemplateDirty) {
    if (state.smtpTemplateSaveTimer) clearTimeout(state.smtpTemplateSaveTimer);
    await saveNotificationsTemplate({ quiet: true }).catch(() => null);
  }
  state.smtpTemplateKey = document.querySelector("#smtp-template-key")?.value || "activationCreatedCustomer";
  renderSmtpTemplateEditor(state.smtpSettingsData?.templates || {}, state.smtpTemplateKey);
}

function queueSmtpTemplateAutosave() {
  state.smtpTemplateDirty = true;
  document.querySelector("#save-smtp-template")?.classList.add("pending");
  if (state.smtpTemplateSaveTimer) clearTimeout(state.smtpTemplateSaveTimer);
  state.smtpTemplateSaveTimer = setTimeout(() => {
    saveNotificationsTemplate({ quiet: true }).catch(() => null);
  }, 800);
}

async function saveNotificationsSettings() {
  const result = document.querySelector("#smtp-result");
  try {
    const currentTemplates = {
      ...(state.smtpSettingsData?.templates || {}),
    };
    const currentKey = document.querySelector("#smtp-template-key")?.value || "activationCreatedCustomer";
    syncSmtpTemplateHtmlFromText();
    currentTemplates[currentKey] = {
      subject: document.querySelector("#smtp-template-subject")?.value || "",
      text: document.querySelector("#smtp-template-text")?.value || "",
      html: document.querySelector("#smtp-template-html")?.value || "",
    };
    const payload = {
      enabled: document.querySelector("#smtp-enabled").checked,
      host: document.querySelector("#smtp-host").value,
      port: document.querySelector("#smtp-port").value,
      secure: document.querySelector("#smtp-secure").checked,
      allowInvalidCert: document.querySelector("#smtp-allow-invalid-cert").checked,
      user: document.querySelector("#smtp-user").value,
      pass: document.querySelector("#smtp-pass").value,
      fromName: document.querySelector("#smtp-from-name").value,
      fromEmail: document.querySelector("#smtp-from-email").value,
      replyTo: document.querySelector("#smtp-reply-to").value,
      auditorRecipients: document.querySelector("#smtp-auditor-recipients").value,
      testRecipient: document.querySelector("#smtp-test-recipient").value,
      templates: currentTemplates,
    };
    const data = await api("/api/admin/settings/smtp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.smtpSettingsData = data.smtp;
    if (result) {
      result.innerHTML = card("SMTP saved", `
        <p>Settings updated successfully.</p>
        <p class="hint">Password is preserved when the password field is left blank.</p>
      `);
    }
    await refreshNotificationsPage();
  } catch (error) {
    if (result) result.innerHTML = `<p class="error">${error.message}</p>`;
  }
}

async function saveNotificationsTemplate({ quiet = false } = {}) {
  const result = document.querySelector("#smtp-template-result");
  try {
    const currentTemplates = {
      ...(state.smtpSettingsData?.templates || {}),
    };
    const currentKey = document.querySelector("#smtp-template-key")?.value || "activationCreatedCustomer";
    syncSmtpTemplateHtmlFromText();
    currentTemplates[currentKey] = {
      subject: document.querySelector("#smtp-template-subject")?.value || "",
      text: document.querySelector("#smtp-template-text")?.value || "",
      html: document.querySelector("#smtp-template-html")?.value || "",
    };
    const payload = {
      enabled: document.querySelector("#smtp-enabled").checked,
      host: document.querySelector("#smtp-host").value,
      port: document.querySelector("#smtp-port").value,
      secure: document.querySelector("#smtp-secure").checked,
      allowInvalidCert: document.querySelector("#smtp-allow-invalid-cert").checked,
      user: document.querySelector("#smtp-user").value,
      pass: document.querySelector("#smtp-pass").value,
      fromName: document.querySelector("#smtp-from-name").value,
      fromEmail: document.querySelector("#smtp-from-email").value,
      replyTo: document.querySelector("#smtp-reply-to").value,
      auditorRecipients: document.querySelector("#smtp-auditor-recipients").value,
      testRecipient: document.querySelector("#smtp-test-recipient").value,
      templates: currentTemplates,
    };
    const data = await api("/api/admin/settings/smtp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.smtpSettingsData = data.smtp;
    state.smtpTemplateDirty = false;
    document.querySelector("#save-smtp-template")?.classList.remove("pending");
    if (result) {
      result.innerHTML = card(quiet ? "Template auto-saved" : "Template saved", `<p>${SMTP_TEMPLATE_LABELS[currentKey] || currentKey} updated successfully.</p>`);
    }
    if (quiet) {
      renderSmtpTemplateEditor(state.smtpSettingsData?.templates || {}, state.smtpTemplateKey || currentKey);
    } else {
      await refreshNotificationsPage();
    }
  } catch (error) {
    if (result) result.innerHTML = `<p class="error">${error.message}</p>`;
  }
}

async function testNotificationsEmail() {
  const result = document.querySelector("#smtp-result");
  try {
    const recipient = document.querySelector("#smtp-test-recipient").value || state.smtpSettingsData?.testRecipient || "";
    const data = await api("/api/admin/settings/smtp/test", {
      method: "POST",
      body: JSON.stringify({ recipient }),
    });
    if (result) {
      result.innerHTML = card("Test email sent", `
        <p>Sent to <strong>${escapeHtml(data.recipient)}</strong>.</p>
      `);
    }
  } catch (error) {
    if (result) result.innerHTML = `<p class="error">${error.message}</p>`;
  }
}

function openCreateStaffUserModal() {
  state.securityModal = { kind: "create" };
  openSecurityModal(`
    <div class="section-title">
      <div>
        <p class="eyebrow">Create staff user</p>
        <h2>New staff account</h2>
        <p class="hint">Create a named account with a role and password.</p>
      </div>
      <button class="button" data-close-security-modal>Close</button>
    </div>
    <div class="form-grid two-up">
      <input id="new-staff-username" placeholder="username" />
      <input id="new-staff-display-name" placeholder="display name" />
      <select id="new-staff-role">
        <option value="admin">Admin</option>
        <option value="auditor">Auditor</option>
        <option value="pdi">PDI</option>
        <option value="sales">Logistics/Sales</option>
      </select>
      <input id="new-staff-password" placeholder="password optional" />
    </div>
    <div class="actions wrap">
      <button class="button primary" id="create-staff-user" type="button">Create user</button>
    </div>
    <div id="staff-user-result"></div>
  `);
  document.querySelector("#create-staff-user").addEventListener("click", createStaffUser);
}

function openStaffUserModal(userId) {
  const data = state.staffUsersData;
  const user = data?.users?.find((item) => item.id === userId);
  if (!user) return;
  state.securityModal = { kind: "user", userId };
  openSecurityModal(`
    <div class="section-title">
      <div>
        <p class="eyebrow">Staff user</p>
        <h2>${user.displayName || user.username}</h2>
        <p class="hint">${user.username}</p>
      </div>
      <button class="button" data-close-security-modal>Close</button>
    </div>
    <div class="form-grid two-up">
      <input id="edit-staff-username" value="${user.username}" disabled />
      <input id="edit-staff-display-name" value="${user.displayName || ""}" />
      <select id="edit-staff-role">
        ${data.roles.map((role) => `<option value="${role}" ${role === user.role ? "selected" : ""}>${ROLE_LABELS[role] || role}</option>`).join("")}
      </select>
      <select id="edit-staff-active">
        <option value="true" ${user.active ? "selected" : ""}>Active</option>
        <option value="false" ${!user.active ? "selected" : ""}>Disabled</option>
      </select>
    </div>
    <div class="security-inline-password">
      <label for="edit-staff-password">Password</label>
      <input id="edit-staff-password" type="password" placeholder="leave blank to keep current password" />
      <p class="hint">Set a new password here, or use Reset password to generate one.</p>
    </div>
    <div class="actions wrap">
      <button class="button" id="reset-staff-password">Reset password</button>
      <button class="button danger" id="delete-staff-user">Delete user</button>
      <button class="button primary" id="save-staff-user">Save changes</button>
    </div>
    <div id="staff-user-result"></div>
  `);
  document.querySelector("#save-staff-user").addEventListener("click", saveStaffUserEdit);
  document.querySelector("#reset-staff-password").addEventListener("click", async () => {
    await resetStaffPassword(userId);
    await refreshStaffUsers();
    closeSecurityModal();
    openStaffUserModal(userId);
  });
  document.querySelector("#delete-staff-user").addEventListener("click", async () => {
    if (!confirm("Delete this staff user?")) return;
    await deleteStaffUser(userId);
    closeSecurityModal();
  });
}

async function createStaffUser() {
  try {
    const result = await api("/api/admin/settings/staff-users/create", {
      method: "POST",
      body: JSON.stringify({
        username: document.querySelector("#new-staff-username").value,
        displayName: document.querySelector("#new-staff-display-name").value,
        role: document.querySelector("#new-staff-role").value,
        password: document.querySelector("#new-staff-password").value,
      }),
    });
    document.querySelector("#staff-user-result").innerHTML = card("New staff user", `
      <p><strong>${result.user.displayName || result.user.username}</strong> (${result.user.role})</p>
      <pre>${result.password}</pre>
      <p class="hint">Save this password now. It will not be shown again.</p>
    `);
    await refreshStaffUsers();
  } catch (error) {
    document.querySelector("#staff-user-result").innerHTML = `<p class="error">${error.message}</p>`;
  }
}

async function saveStaffUserEdit() {
  const userId = state.securityModal?.userId;
  try {
    const password = document.querySelector("#edit-staff-password").value;
    const result = await api("/api/admin/settings/staff-users/update", {
      method: "POST",
      body: JSON.stringify({
        userId,
        displayName: document.querySelector("#edit-staff-display-name").value,
        role: document.querySelector("#edit-staff-role").value,
        active: document.querySelector("#edit-staff-active").value === "true",
        password,
      }),
    });
    document.querySelector("#staff-user-result").innerHTML = card("User updated", `
      <p><strong>${result.user.displayName || result.user.username}</strong> (${result.user.role})</p>
      <p class="hint">Saved successfully.</p>
    `);
    await refreshStaffUsers();
  } catch (error) {
    document.querySelector("#staff-user-result").innerHTML = `<p class="error">${error.message}</p>`;
  }
}

window.resetStaffPassword = async function resetStaffPassword(userId) {
  if (!confirm("Reset this user password? Existing sessions for this user will be revoked.")) return;
  try {
    const result = await api("/api/admin/settings/staff-users/reset-password", {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
    document.querySelector("#staff-user-result").innerHTML = card("Password reset", `
      <pre>${result.password}</pre>
      <p class="hint">Save this password now. It will not be shown again.</p>
    `);
    await refreshStaffUsers();
  } catch (error) {
    alert(error.message);
  }
};

window.toggleStaffUser = async function toggleStaffUser(userId, active) {
  try {
    await api("/api/admin/settings/staff-users/set-active", {
      method: "POST",
      body: JSON.stringify({ userId, active }),
    });
    await refreshStaffUsers();
  } catch (error) {
    alert(error.message);
  }
};

window.deleteStaffUser = async function deleteStaffUser(userId) {
  if (!confirm("Delete this staff user?")) return;
  try {
    await api("/api/admin/settings/staff-users/delete", {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
    await refreshStaffUsers();
  } catch (error) {
    alert(error.message);
  }
};

async function qrView() {
  return qrGenerateView();
}

async function fetchQrTokens() {
  return api("/api/admin/qr");
}

async function fetchQrPrintTasks() {
  return api("/api/admin/qr/print-tasks");
}

async function updateQrPrintTaskStatus(taskId, status) {
  if (!taskId || !status) return null;
  return api("/api/admin/qr/print-tasks/status", {
    method: "POST",
    body: JSON.stringify({ taskId, status }),
  });
}

function formatQrStamp(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

function qrTimeline(qr) {
  const points = [
    ["Created", qr.createdAt],
    ["Printed", qr.printedAt],
    ["Linked", qr.linkedAt],
    ["Rebased", qr.rebasedAt],
    ["Updated", qr.updatedAt],
    ["Flagged", qr.flaggedAt],
  ].filter(([, value]) => value);
  if (!points.length) return "";
  return `
    <div class="qr-timeline">
      ${points.map(([label, value]) => `<span><strong>${label}:</strong> ${formatQrStamp(value)}</span>`).join("")}
    </div>
  `;
}

function qrPrintTaskStatusLabel(status) {
  return ({
    queued: "Queued",
    print_dialog_opened: "Print dialog opened",
    completed: "Completed",
  })[String(status || "").trim()] || (status || "Unknown");
}

function renderQrPrintTasks(tasks) {
  if (!tasks.length) {
    return `<p class="hint">No print tasks yet.</p>`;
  }
  return `
    <div class="qr-print-task-list">
      ${tasks.map((task) => `
        <article class="panel qr-print-task-card">
          <div class="section-title">
            <div>
              <h3>${escapeHtml(task.id)}</h3>
              <p class="hint">${escapeHtml(qrPrintTaskStatusLabel(task.status))}</p>
            </div>
            <span class="chip">${Number(task.count || task.tokens?.length || 0)} QR</span>
          </div>
          <p><strong>Created:</strong> ${escapeHtml(formatQrStamp(task.createdAt) || "-")}</p>
          <p><strong>By:</strong> ${escapeHtml(task.createdBy || "-")}</p>
          <p><strong>Tokens:</strong> ${escapeHtml((task.tokens || []).join(", ") || "-")}</p>
        </article>
      `).join("")}
    </div>
  `;
}

async function refreshQrPrintTasks() {
  const tasks = await fetchQrPrintTasks();
  state.qrPrintTasks = tasks;
  document.querySelectorAll("[data-qr-print-tasks]").forEach((node) => {
    node.innerHTML = renderQrPrintTasks(tasks);
  });
  return tasks;
}

function setQrSelection(token, selected) {
  const current = new Set(state.qrSelection || []);
  if (selected) current.add(token);
  else current.delete(token);
  state.qrSelection = [...current];
  const counter = document.querySelector("#qr-selected-count");
  if (counter) counter.textContent = `${state.qrSelection.length} selected`;
}

function clearQrSelection() {
  state.qrSelection = [];
  document.querySelectorAll("[data-qr-select]").forEach((input) => {
    input.checked = false;
  });
  const counter = document.querySelector("#qr-selected-count");
  if (counter) counter.textContent = "0 selected";
}

async function bulkUpdateQrStatus(status) {
  const tokens = state.qrSelection || [];
  if (!tokens.length) {
    alert("Select at least one QR token.");
    return;
  }
  if (!confirm(`Update ${tokens.length} selected QR tokens to ${status}?`)) return;
  try {
    await api("/api/admin/qr/bulk-status", {
      method: "POST",
      body: JSON.stringify({ tokens, status }),
    });
    clearQrSelection();
    await refreshQrManage();
  } catch (error) {
    alert(error.message);
  }
}

function qrCard(qr, options = {}) {
  const manage = Boolean(options.manage);
  const draft = Boolean(options.draft);
  const preview = Boolean(options.preview);
  const selected = state.qrSelection?.includes(qr.token);
  return `
    <article class="qr-card ${preview ? "qr-preview-card" : ""}" data-qr-token="${qr.token}">
      ${draft ? `<span class="chip">Draft</span>` : ""}
      ${manage ? `<label class="qr-select"><input type="checkbox" data-qr-select="${qr.token}" ${selected ? "checked" : ""}> Select</label>` : ""}
      ${qr.qrDataUrl ? `<img class="qr-image" src="${qr.qrDataUrl}" alt="QR code for ${qr.token}">` : `<div class="qr-box">QR<br>${qr.token.slice(-6)}</div>`}
      <div class="qr-card-head">
        <strong>${qr.status}</strong>
        <small>${qr.vin ? `VIN ${qr.vin}` : "not linked"}</small>
      </div>
      <p><small>${qr.token}</small></p>
      <p><small>${qr.url}</small></p>
      ${qrTimeline(qr)}
      <div class="actions wrap qr-card-actions">
        <button class="button" data-copy-qr-token="${qr.token}">Copy token</button>
        <button class="button" data-copy-qr-url="${qr.url}">Copy URL</button>
        <button class="button" data-download-qr="${qr.token}">Download</button>
        ${draft ? `
          <button class="button primary" data-save-draft-qr="${qr.token}">Save printed</button>
        ` : ""}
        ${manage ? `
          <button class="button" data-qr-status="printed" data-qr-token="${qr.token}">Printed</button>
          <button class="button danger" data-qr-status="lost" data-qr-token="${qr.token}">Lost</button>
        ` : ""}
      </div>
    </article>
  `;
}

function bindQrCardActions(root) {
  root.querySelectorAll("[data-qr-select]").forEach((input) => {
    input.addEventListener("change", () => setQrSelection(input.dataset.qrSelect, input.checked));
  });
  root.querySelectorAll("[data-copy-qr-token]").forEach((button) => {
    button.addEventListener("click", async () => {
      await navigator.clipboard.writeText(button.dataset.copyQrToken);
      button.textContent = "Copied";
      setTimeout(() => { button.textContent = "Copy token"; }, 900);
    });
  });
  root.querySelectorAll("[data-copy-qr-url]").forEach((button) => {
    button.addEventListener("click", async () => {
      await navigator.clipboard.writeText(button.dataset.copyQrUrl);
      button.textContent = "Copied";
      setTimeout(() => { button.textContent = "Copy URL"; }, 900);
    });
  });
  root.querySelectorAll("[data-download-qr]").forEach((button) => {
    button.addEventListener("click", async () => {
      const token = button.dataset.downloadQr;
      const card = state.qrTokens?.find((item) => item.token === token);
      if (!card?.qrDataUrl) return;
      const a = document.createElement("a");
      a.href = card.qrDataUrl;
      a.download = `${token}.png`;
      a.click();
    });
  });
  root.querySelectorAll("[data-save-draft-qr]").forEach((button) => {
    button.addEventListener("click", async () => {
      const token = button.dataset.saveDraftQr;
      await commitQrDrafts([token]);
    });
  });
  root.querySelectorAll("[data-qr-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      await updateQrStatus(button.dataset.qrToken, button.dataset.qrStatus);
    });
  });
}

async function updateQrStatus(token, status) {
  if (!token || !status) return;
  try {
    await api("/api/admin/qr/status", {
      method: "POST",
      body: JSON.stringify({ token, status }),
    });
    await refreshQrManage();
  } catch (error) {
    alert(error.message);
  }
}

async function refreshQrGenerate() {
  const tokens = state.qrDraftTokens || [];
  const grid = document.querySelector("#qr-list");
  if (!grid) return;
  grid.innerHTML = tokens.length ? tokens.map((qr) => qrCard(qr, { draft: true })).join("") : `
    <div class="panel">
      <p class="hint">No draft QR batch yet. Generate tokens to create a printable batch.</p>
    </div>
  `;
  bindQrCardActions(grid);
}

function closeQrPreviewModal() {
  document.querySelector("#qr-preview-modal")?.remove();
}

function openQrPreviewModal() {
  const tokens = state.qrDraftTokens || [];
  if (!tokens.length) {
    alert("Generate a QR batch first.");
    return;
  }
  closeQrPreviewModal();
  document.body.insertAdjacentHTML("beforeend", `
    <div class="qr-preview-modal" id="qr-preview-modal">
      <div class="qr-preview-panel">
        <div class="section-title qr-preview-toolbar">
          <div>
            <h2>Print preview</h2>
            <p class="hint">Review the sheet before printing or saving the batch.</p>
          </div>
          <div class="actions wrap">
            <button class="button" type="button" data-close-qr-preview>Close</button>
            <button class="button primary" type="button" data-print-qr-preview>Print</button>
          </div>
        </div>
        <section class="qr-grid qr-preview-sheet">
          ${tokens.map((qr) => qrCard(qr, { draft: true, preview: true })).join("")}
        </section>
      </div>
    </div>
  `);
  const overlay = document.querySelector("#qr-preview-modal");
  overlay.addEventListener("click", (event) => {
    if (event.target.id === "qr-preview-modal") closeQrPreviewModal();
  });
  overlay.querySelector("[data-close-qr-preview]")?.addEventListener("click", closeQrPreviewModal);
  overlay.querySelector("[data-print-qr-preview]")?.addEventListener("click", () => window.print());
}

async function commitQrDrafts(tokens, options = {}) {
  const printAfter = Boolean(options.printAfter);
  const batch = Array.isArray(tokens) && tokens.length ? tokens : (state.qrDraftTokens || []).map((item) => item.token);
  if (!batch.length) {
    alert("Generate a QR batch first.");
    return;
  }
  try {
    const result = await api("/api/admin/qr/commit", {
      method: "POST",
      body: JSON.stringify({ tokens: batch, createPrintTask: printAfter }),
    });
    await refreshQrManage();
    await refreshQrPrintTasks().catch(() => null);
    if (printAfter) {
      const printTaskId = result.printTask?.id || "";
      if (printTaskId) {
        await updateQrPrintTaskStatus(printTaskId, "print_dialog_opened").catch(() => null);
      }
      const finish = async () => {
        window.removeEventListener("afterprint", finish);
        if (printTaskId) {
          await updateQrPrintTaskStatus(printTaskId, "completed").catch(() => null);
        }
        state.qrDraftTokens = [];
        await refreshQrGenerate();
        await refreshQrPrintTasks().catch(() => null);
        navigate("/qr/manage");
      };
      window.addEventListener("afterprint", finish);
      window.print();
      return result;
    }
    state.qrDraftTokens = [];
    await refreshQrGenerate();
    if (result.inserted) navigate("/qr/manage");
  } catch (error) {
    alert(error.message);
  }
}

async function qrGenerateView() {
  if (!(await ensurePermission("qr.manage", "admin"))) return;
  renderTemplate("admin-view");
  if (!isMobileAdminShell()) closeAdminSidebar();
  state.qrDraftTokens = [];
  bindAdminSidebar("/qr/new");
  renderAdminHead("QR operations", "QR Generator", "Generate secure QR tokens for printing. PDI links the token to a VIN later.", `
    <div class="actions wrap">
      <a class="button" href="/qr/manage">Manage printed QR</a>
    </div>
  `);
  document.querySelector("#admin-page-content").innerHTML = `
    <section class="panel">
      <div class="section-title">
        <div>
          <h2>Generate QR tokens</h2>
          <p class="hint">Create new tokens, print a sheet, or rebase URLs after the public hostname changes.</p>
        </div>
        <div class="actions wrap">
          <button class="button" id="rebase-qr">Rebase URLs</button>
        </div>
      </div>
      <label>Number of tokens</label>
      <input id="qr-count" type="number" min="1" max="100" value="6" />
      <div class="actions wrap">
        <button class="button primary" id="generate-qr">Generate tokens</button>
        <button class="button" id="preview-qr-batch">Print preview</button>
        <button class="button primary" id="commit-qr-batch">Print & save</button>
      </div>
    </section>
    <section class="qr-grid" id="qr-list"></section>
    <section class="panel">
      <div class="section-title">
        <div>
          <h2>Recent print tasks</h2>
          <p class="hint">Tasks created from Print & save appear here.</p>
        </div>
      </div>
      <div data-qr-print-tasks></div>
    </section>
  `;
  document.querySelector("#generate-qr").addEventListener("click", async () => {
    const count = document.querySelector("#qr-count").value;
    const drafts = await api("/api/admin/qr/generate", {
      method: "POST",
      body: JSON.stringify({ count }),
    });
    state.qrDraftTokens = drafts;
    await refreshQrGenerate();
  });
  document.querySelector("#preview-qr-batch").addEventListener("click", openQrPreviewModal);
  document.querySelector("#commit-qr-batch").addEventListener("click", () => commitQrDrafts(null, { printAfter: true }));
  document.querySelector("#rebase-qr").addEventListener("click", async () => {
    const publicBaseUrl = state.config?.publicBaseUrl || "";
    await api("/api/admin/qr/rebase", {
      method: "POST",
      body: JSON.stringify({ publicBaseUrl }),
    });
    await refreshQrGenerate();
  });
  await refreshQrGenerate();
  await refreshQrPrintTasks();
}

async function refreshQrManage() {
  const [tokens, tasks] = await Promise.all([
    fetchQrTokens(),
    fetchQrPrintTasks().catch(() => []),
  ]);
  state.qrTokens = tokens;
  state.qrPrintTasks = tasks;
  const search = document.querySelector("#qr-search")?.value.trim().toLowerCase() || "";
  const statusFilter = document.querySelector("#qr-status-filter")?.value || "";
  const filtered = tokens.filter((qr) => {
    const haystack = `${qr.token} ${qr.vin || ""} ${qr.status}`.toLowerCase();
    if (search && !haystack.includes(search)) return false;
    if (statusFilter && qr.status !== statusFilter) return false;
    return true;
  });
  const grid = document.querySelector("#qr-manage-list");
  if (!grid) return;
  grid.innerHTML = filtered.map((qr) => qrCard(qr, { manage: true })).join("");
  bindQrCardActions(grid);
  const counter = document.querySelector("#qr-selected-count");
  if (counter) counter.textContent = `${state.qrSelection.length} selected`;
  document.querySelectorAll("[data-qr-print-tasks]").forEach((node) => {
    node.innerHTML = renderQrPrintTasks(tasks);
  });
}

async function qrManageView() {
  if (!(await ensurePermission("qr.manage", "admin"))) return;
  renderTemplate("admin-view");
  if (!isMobileAdminShell()) closeAdminSidebar();
  bindAdminSidebar("/qr/manage");
  renderAdminHead("QR operations", "Printed QR Status", "Track printed tokens, search by token or VIN, and batch update the selected cards.", `
    <div class="actions wrap">
      <a class="button" href="/qr/new">Generate new QR</a>
    </div>
  `);
  document.querySelector("#admin-page-content").innerHTML = `
    <section class="panel">
      <div class="section-title">
        <div>
          <h2>Manage printed QR</h2>
          <p class="hint">Search tokens, filter by status, and update batches from the selected cards.</p>
        </div>
        <div class="actions wrap">
          <button class="button" id="refresh-qr-manage">Refresh</button>
          <button class="button" id="rebase-qr-manage">Rebase URLs</button>
        </div>
      </div>
      <div class="qr-page-toolbar">
        <input id="qr-search" placeholder="Search token or VIN" />
        <select id="qr-status-filter">
          <option value="">All statuses</option>
          <option value="printed">Printed</option>
          <option value="linked_to_vin">Linked to VIN</option>
          <option value="activated">Activated</option>
          <option value="lost">Lost</option>
          <option value="replaced">Replaced</option>
        </select>
        <span class="hint" id="qr-selected-count">0 selected</span>
        <button class="button" id="qr-select-visible">Select visible</button>
        <button class="button" id="qr-clear-selection">Clear</button>
      </div>
      <div class="actions wrap">
        <button class="button" data-bulk-qr-status="printed">Mark printed</button>
        <button class="button danger" data-bulk-qr-status="lost">Mark lost</button>
        <button class="button danger" data-bulk-qr-status="replaced">Mark replaced</button>
      </div>
    </section>
    <section class="panel">
      <div class="section-title">
        <div>
          <h2>Recent print tasks</h2>
          <p class="hint">Track QR print batches created from the generator.</p>
        </div>
      </div>
      <div data-qr-print-tasks></div>
    </section>
    <section class="qr-grid" id="qr-manage-list"></section>
  `;
  document.querySelector("#qr-search").addEventListener("input", refreshQrManage);
  document.querySelector("#qr-status-filter").addEventListener("change", refreshQrManage);
  document.querySelector("#refresh-qr-manage").addEventListener("click", refreshQrManage);
  document.querySelector("#rebase-qr-manage").addEventListener("click", async () => {
    const publicBaseUrl = state.config?.publicBaseUrl || "";
    await api("/api/admin/qr/rebase", {
      method: "POST",
      body: JSON.stringify({ publicBaseUrl }),
    });
    await refreshQrManage();
  });
  document.querySelector("#qr-select-visible").addEventListener("click", () => {
    document.querySelectorAll("#qr-manage-list [data-qr-select]").forEach((input) => {
      input.checked = true;
      setQrSelection(input.dataset.qrSelect, true);
    });
  });
  document.querySelector("#qr-clear-selection").addEventListener("click", () => {
    clearQrSelection();
    refreshQrManage();
  });
  document.querySelectorAll("[data-bulk-qr-status]").forEach((button) => {
    button.addEventListener("click", () => bulkUpdateQrStatus(button.dataset.bulkQrStatus));
  });
  await refreshQrManage();
}

async function pdiView() {
  if (!(await ensureStaff("pdi"))) return;
  renderTemplate("admin-view");
  if (!isMobileAdminShell()) closeAdminSidebar();
  bindAdminSidebar("/pdi");
  renderAdminHead("PDI workspace", "PDI QR Linking", "Link printed QR tokens to VINs and keep the workflow inside the same shell as the admin pages.", `
    <div class="actions wrap">
      <a class="button" href="/qr/new">QR Generator</a>
      <a class="button" href="/qr/manage">QR Status</a>
    </div>
  `);
  document.querySelector("#admin-page-content").innerHTML = `
    <section class="panel narrow">
      <label>PDI user</label>
      <input id="pdi-user" value="pdi_user" />
      <label>QR token</label>
      <input id="pdi-token" placeholder="Paste token from QR URL" />
      <button class="button" id="scan-pdi-qr">Scan QR with camera</button>
      <label>Or upload QR image</label>
      <input id="upload-pdi-qr" type="file" accept="image/png,image/jpeg" />
      <label>VIN / chassis</label>
      <input id="pdi-vin" placeholder="VIN/chassis already uploaded by admin" />
      <button class="button primary" id="link-pdi">Link QR to VIN</button>
      <pre id="pdi-result"></pre>
    </section>
  `;
  const params = new URLSearchParams(location.search);
  if (params.get("t")) document.querySelector("#pdi-token").value = params.get("t");
  document.querySelector("#scan-pdi-qr").addEventListener("click", () => scanQrToInput("#pdi-token"));
  decodeQrFromFileInput("#upload-pdi-qr", "#pdi-token");
  document.querySelector("#link-pdi").addEventListener("click", async () => {
    try {
      const payload = {
        pdiUser: document.querySelector("#pdi-user").value,
        token: document.querySelector("#pdi-token").value,
        vin: document.querySelector("#pdi-vin").value,
      };
      const result = await api("/api/pdi/link", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      document.querySelector("#pdi-result").textContent = JSON.stringify(result, null, 2);
    } catch (error) {
      document.querySelector("#pdi-result").innerHTML = `<span class="error">${error.message}</span>`;
    }
  });
}

async function activateView() {
  renderTemplate("activate-view");
  state.car = null;
  state.documents = {};
  state.cameraStream = null;
  customerStopMobileVerificationPolling();
  state.customerWizard.step = 1;
  state.customerWizard.language = "";
  state.customerWizard.entityType = "individual";
  state.customerWizard.mobileVerified = false;
  state.customerWizard.mobileVerificationCode = "";
  state.customerWizard.mobileVerificationId = "";
  state.customerWizard.mobileVerificationSent = false;
  state.customerWizard.captureModal = null;
  state.customerWizard.pendingUploads = {};
  clearCustomerWizardErrors();
  const params = new URLSearchParams(location.search);
  const token = params.get("t") || "";
  state.token = token;
  document.querySelector("#customer-token").value = token;
  renderCustomerStepVisibility();
  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.addEventListener("click", () => {
      state.customerWizard.language = button.dataset.lang;
      state.customerWizard.step = 2;
      clearCustomerStepErrors(1);
      renderCustomerStepVisibility();
      setCustomerWizardStep(2);
    });
  });
  document.querySelectorAll("[data-entity-type]").forEach((button) => {
    button.addEventListener("click", () => {
      state.customerWizard.entityType = button.dataset.entityType;
      renderCustomerStepVisibility();
      renderDocStatus();
    });
  });
  document.querySelector("#customer-next-2").addEventListener("click", () => setCustomerWizardStep(3));
  document.querySelector("#customer-next-3").addEventListener("click", async () => {
    if (await validateCustomerStep(3)) setCustomerWizardStep(4);
  });
  document.querySelector("#customer-next-4").addEventListener("click", async () => {
    if (await validateCustomerStep(4)) setCustomerWizardStep(5);
  });
  document.querySelector("#customer-next-5").addEventListener("click", async () => {
    if (await validateCustomerStep(5)) setCustomerWizardStep(6);
  });
  document.querySelector("#customer-submit").addEventListener("click", submitActivation);
  document.querySelector("#customer-mobile-verify").addEventListener("click", customerVerifyMobile);
  document.querySelector("#doc-status").addEventListener("click", (event) => {
    const button = event.target.closest("[data-doc]");
    if (button) startCustomerCaptureModal(button.dataset.doc);
  });
  document.querySelector("#scan-customer-qr").addEventListener("click", async () => {
    await scanQrToInput("#customer-token");
  });
  decodeQrFromFileInput("#upload-customer-qr", "#customer-token");
  [
    "#customer-token",
    "#customer-vin-lookup",
    "#customer-full-name",
    "#customer-address",
    "#customer-neighborhood",
    "#customer-city",
    "#customer-governorate",
    "#customer-email",
    "#customer-mobile",
  ].forEach((selector) => {
    document.querySelector(selector)?.addEventListener("input", () => {
      if (selector === "#customer-token" || selector === "#customer-vin-lookup") {
        state.car = null;
        document.querySelector("#car-card").innerHTML = "";
        clearCustomerStepErrors(1);
        clearCustomerStepErrors(3);
      }
      if (selector === "#customer-full-name" || selector === "#customer-address" || selector === "#customer-neighborhood" || selector === "#customer-city" || selector === "#customer-governorate" || selector === "#customer-email" || selector === "#customer-mobile") {
        clearCustomerStepErrors(5);
      }
      if (selector === "#customer-mobile") {
        customerStopMobileVerificationPolling();
        state.customerWizard.mobileVerified = false;
        state.customerWizard.mobileVerificationId = "";
        state.customerWizard.mobileVerificationCode = "";
        document.querySelector("#customer-mobile-verify-status").innerHTML = "";
        state.customerWizard.errors[5] = {};
      }
      renderCustomerStepErrors();
    });
  });
  if (token) {
    document.querySelector("#customer-token").value = token;
    lookupCar().catch(() => {});
  }
  renderCustomerStepVisibility();
}

async function lookupCar() {
  const token = customerFieldValue("#customer-token");
  const vin = customerFieldValue("#customer-vin-lookup");
  const routeToken = new URLSearchParams(location.search).get("t") || "";
  state.customerWizard.errors[3] = {};
  renderCustomerStepErrors();
  try {
    const qs = token ? `token=${encodeURIComponent(token)}` : `vin=${encodeURIComponent(vin)}`;
    const result = await api(`/api/customer/lookup?${qs}`);
    state.car = result.car;
    state.token = token;
    clearCustomerStepErrors(1);
    document.querySelector("#car-card").innerHTML = card(customerCopy("carTitle"), `
      <p><strong>VIN:</strong> ${result.car.vin}</p>
      <p><strong>Vehicle:</strong> ${result.car.brand} ${result.car.model} ${result.car.year}</p>
      <p><strong>Color:</strong> ${result.car.color}</p>
      <p><strong>Engine:</strong> ${result.car.engineNumber}</p>
    `);
    return true;
  } catch (error) {
    state.car = null;
    const blockedQrMessage = error?.data?.code === "qr_status_blocked"
      ? customerQrFailureMessage(error.data?.qrStatus)
      : "";
    if (blockedQrMessage && token && routeToken && token === routeToken) {
      state.customerWizard.errors[1] = { general: blockedQrMessage };
      state.customerWizard.errors[3] = {};
      renderCustomerStepErrors();
      document.querySelector("#car-card").innerHTML = "";
      setCustomerWizardStep(1);
      return false;
    }
    const message = blockedQrMessage || error.message;
    state.customerWizard.errors[3] = {
      token: token ? message : "",
      vin: !token && vin ? message : "",
      general: message,
    };
    renderCustomerStepErrors();
    document.querySelector("#car-card").innerHTML = `<p class="error">${message}</p>`;
    return false;
  }
}
async function submitActivation() {
  const carOk = await validateCustomerStep(3);
  const docsOk = await validateCustomerStep(4);
  const customerOk = await validateCustomerStep(5);
  if (!state.customerWizard.language) return setCustomerWizardStep(1);
  if (!carOk) return setCustomerWizardStep(3);
  if (!docsOk) return setCustomerWizardStep(4);
  if (!customerOk) return setCustomerWizardStep(5);
  try {
    const result = await api("/api/customer/activation", {
      method: "POST",
      body: JSON.stringify(buildActivationPayload()),
    });
    customerStopMobileVerificationPolling();
    state.customerWizard.step = 6;
    renderCustomerStepVisibility();
    renderCustomerCompletion(result);
    document.querySelector("#activation-result").innerHTML = "";
  } catch (error) {
    document.querySelector("#activation-result").innerHTML = `<p class="error">${error.message}</p>`;
  }
}

async function statusView() {
  renderTemplate("status-view");
  const params = new URLSearchParams(location.search);
  if (params.get("id")) document.querySelector("#status-id").value = params.get("id");
  document.querySelector("#check-status").addEventListener("click", refreshStatus);
  if (params.get("id")) await refreshStatus();
}

async function refreshStatus() {
  const id = document.querySelector("#status-id").value.trim();
  const target = document.querySelector("#status-result");
  if (!id) {
    target.innerHTML = "<p class='error'>Enter activation ID.</p>";
    return;
  }
  try {
    const status = await api(`/api/customer/status?id=${encodeURIComponent(id)}`);
    const whatsappLabel = status.whatsappStatusLabel || (status.whatsappVerified ? "verified" : "pending");
    const whatsappMarkup = status.whatsappStatus === "verified"
      ? "<span class='ok'>verified</span>"
      : escapeHtml(whatsappLabel);
    const downloads = status.status === "approved" ? `
      <div class="actions wrap">
        <a class="button primary" href="${status.certificateUrl}">Download warranty certificate</a>
        ${status.vehicle.manualUrl ? `<a class="button" href="${status.vehicle.manualUrl}" target="_blank" rel="noreferrer">Download owner manual</a>` : ""}
      </div>
    ` : "";
    target.innerHTML = card("Current status", `
      <p><strong>Status:</strong> <span class="status">${status.status}</span></p>
      <p><strong>WhatsApp:</strong> ${whatsappMarkup}</p>
      <p><strong>Vehicle:</strong> ${status.vehicle.brand} ${status.vehicle.model} ${status.vehicle.year}</p>
      <p><strong>VIN:</strong> ${status.vin}</p>
      ${status.auditorNotes ? `<p><strong>Auditor notes:</strong> ${status.auditorNotes}</p>` : ""}
      ${downloads}
    `);
  } catch (error) {
    target.innerHTML = `<p class="error">${error.message}</p>`;
  }
}

async function auditorView() {
  if (!(await ensurePermission("activations.review", "auditor"))) return;
  renderTemplate("admin-view");
  if (!isMobileAdminShell()) closeAdminSidebar();
  bindAdminSidebar("/auditor");
  renderAdminHead("Activation review", "Auditor", "Review scanned documents, customer data, car data, and OCR output before approving or rejecting.", `
    <div class="actions wrap">
      <button class="button" id="refresh-auditor" type="button">Refresh</button>
    </div>
  `);
  document.querySelector("#refresh-auditor").addEventListener("click", refreshAuditor);
  await refreshAuditor();
}

async function refreshAuditor() {
  const activations = await api("/api/admin/activations");
  state.auditorActivations = [...activations].sort((a, b) => {
    const rank = (activation) => {
      if (activation.status === "pending_auditor_review") return 0;
      if (activation.status === "pending_whatsapp_verification") return 1;
      if (activation.status === "approved") return 2;
      return 3;
    };
    return rank(a) - rank(b) || new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
  });
  document.querySelector("#admin-page-content").innerHTML = `
    <section class="panel auditor-list-panel">
      <div class="section-title">
        <div>
          <h2>Activation requests</h2>
          <p class="hint">Open a request to review the scans, compare the original values, and edit the fields directly in the popup.</p>
        </div>
        <span class="chip">${state.auditorActivations.length} requests</span>
      </div>
      <div id="auditor-list" class="auditor-request-grid"></div>
    </section>
  `;
  document.querySelector("#auditor-list").innerHTML = state.auditorActivations.map((activation) => `
    <button class="auditor-request-card" type="button" data-activation-id="${escapeAttr(activation.id)}">
      <div class="auditor-request-head">
        <div>
          <p class="eyebrow">${escapeHtml(activation.status || "request")}</p>
          <h3>${escapeHtml(activation.vin || "Unknown VIN")}</h3>
        </div>
        <span class="chip ${activation.status === "approved" ? "ok-chip" : activation.status === "rejected" ? "danger-chip" : ""}">${escapeHtml(activation.status || "unknown")}</span>
      </div>
      <div class="auditor-request-meta">
        <span><strong>Customer:</strong> ${escapeHtml(activation.customer?.name || "-")}</span>
        <span><strong>Phone:</strong> ${escapeHtml(activation.customer?.phone || "-")}</span>
        <span><strong>Car:</strong> ${escapeHtml([activation.car?.brand, activation.car?.model, activation.car?.year].filter(Boolean).join(" ") || "-")}</span>
        <span><strong>Docs:</strong> ${Object.values(activation.documents || {}).filter(Boolean).length}</span>
      </div>
      <div class="chip-list">
        ${(activation.review?.customer?.mobileVerified ?? activation.customer?.mobileVerified)
          ? `<span class="chip ok-chip">Customer mobile verified</span>`
          : `<span class="chip">Customer mobile pending</span>`}
        ${activation.status === "approved"
          ? `<span class="chip ok-chip">Activation approved</span>`
          : activation.status === "rejected"
            ? `<span class="chip danger-chip">Activation rejected</span>`
            : `<span class="chip">Activation review pending</span>`}
        ${activation.review?.editedAt ? `<span class="chip">Review saved</span>` : `<span class="chip">Needs review</span>`}
      </div>
    </button>
  `).join("");
  document.querySelectorAll("[data-activation-id]").forEach((button) => {
    button.addEventListener("click", () => openAuditorActivationModal(button.dataset.activationId));
  });
}

async function saveAuditorReview(activationId, form) {
  const payload = formDataToNestedObject(new FormData(form));
  try {
    await api("/api/auditor/review-save", {
      method: "POST",
      body: JSON.stringify({
        activationId,
        ...payload,
      }),
    });
    await refreshAuditor();
    closeAuditorModal();
  } catch (error) {
    alert(error.message);
  }
};

async function saveAuditorDecision(activationId, decision, form) {
  const payload = formDataToNestedObject(new FormData(form));
  try {
    await api("/api/auditor/review-save", {
      method: "POST",
      body: JSON.stringify({
        activationId,
        ...payload,
      }),
    });
    await api("/api/auditor/decision", {
      method: "POST",
      body: JSON.stringify({
        activationId,
        decision,
        notes: payload.notes || "",
      }),
    });
    await refreshAuditor();
    closeAuditorModal();
  } catch (error) {
    alert(error.message);
  }
}

async function route() {
  await loadConfig();
  if (state.session) await refreshSessionUser({ reroute: false });
  const path = location.pathname;
  startPresenceTracking();
  const current = state.session;
  const adminSectionForPath = {
    "/admin": "overview",
    "/admin/import": "import",
    "/admin/brands": "brands",
    "/admin/models": "models",
    "/admin/security": "security",
    "/admin/notifications": "notifications",
    "/admin/reports": "reports",
    "/admin/reports/cars": "reports",
    "/admin/reports/customers": "reports",
    "/admin/reports/qr": "reports",
    "/admin/reports/auditor": "reports",
  }[path] || (path.startsWith("/admin/reports/") ? "reports" : undefined);
  if (path === "/login") {
    if (current?.role) return navigate(rolePath(current.role));
    const params = new URLSearchParams(location.search);
    return renderLogin(params.get("role"));
  }
  if (adminSectionForPath) {
    if (!current?.role) return navigate("/login");
    if (!canAccessAdminSection(adminSectionForPath)) return navigate(roleHomePath(current.role));
    return renderAdminSection(adminSectionForPath);
  }
  if (path === "/qr") return navigate("/qr/new");
  if (path === "/qr/new") return qrGenerateView();
  if (path === "/qr/manage") return qrManageView();
  if (path === "/pdi") return pdiView();
  if (path === "/activate") return activateView();
  if (path === "/status") return statusView();
  if (path === "/auditor") return auditorView();
  renderTemplate("home-view");
}

window.addEventListener("popstate", route);
window.addEventListener("focus", () => {
  startPresenceTracking();
  if (state.session) refreshSessionUser({ reroute: true }).catch(() => null);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopPresenceTracking({ notifyLeave: true });
    return;
  }
  startPresenceTracking();
  if (state.session) refreshSessionUser({ reroute: true }).catch(() => null);
});
window.addEventListener("pagehide", () => {
  stopPresenceTracking({ notifyLeave: true });
});
route().catch((error) => {
  app.innerHTML = `<p class="error">${error.message}</p>`;
});
