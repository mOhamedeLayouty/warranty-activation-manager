const app = document.querySelector("#app");
const state = {
  config: null,
  car: null,
  token: "",
  documents: {},
  ocrTest: {
    documents: {},
    result: null,
  },
  cameraStream: null,
  session: null,
};

const ROLE_LABELS = {
  admin: "Admin",
  auditor: "Auditor",
  pdi: "PDI",
};

const ROLE_DESTINATIONS = {
  admin: "/admin",
  auditor: "/auditor",
  pdi: "/pdi",
};

const ADMIN_SECTIONS = {
  overview: { path: "/admin", label: "Overview" },
  import: { path: "/admin/import", label: "Import Cars Data" },
  brands: { path: "/admin/brands", label: "Brands" },
  models: { path: "/admin/models", label: "Models" },
  ocrTest: { path: "/admin/ocr-test", label: "OCR Test" },
  security: { path: "/admin/security", label: "Security Users" },
  reports: { path: "/admin/reports", label: "Reports" },
};

const DOC_LABELS = {
  national_id_front: "National ID front",
  national_id_back: "National ID back",
  car_license_front: "Car license front",
  car_license_back: "Car license back",
  invoice: "Buying invoice",
};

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
    throw new Error(message);
  }
  return data;
}

function getStaffAuth() {
  const role = sessionStorage.getItem("wamRole");
  const username = sessionStorage.getItem("wamUsername");
  const displayName = sessionStorage.getItem("wamDisplayName");
  return role ? { role, username, displayName } : null;
}

function setSessionUser(user) {
  state.session = user || null;
  if (!user) {
    sessionStorage.removeItem("wamRole");
    sessionStorage.removeItem("wamUsername");
    sessionStorage.removeItem("wamDisplayName");
  } else {
    sessionStorage.setItem("wamRole", user.role);
    sessionStorage.setItem("wamUsername", user.username);
    sessionStorage.setItem("wamDisplayName", user.displayName || "");
  }
  renderAuthSlot();
  renderPrimaryNav();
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
  slot.innerHTML = `
    <a class="button" href="${ROLE_DESTINATIONS[state.session.role]}">${ROLE_LABELS[state.session.role]}</a>
    <span class="hint">${state.session.displayName || state.session.username} (${state.session.role})</span>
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

function rolePath(role) {
  return ROLE_DESTINATIONS[role] || "/login";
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
  if (!(await ensureStaff("admin"))) return;
  renderTemplate("admin-view");
  bindAdminSidebar(sectionKey);
  if (sectionKey === "overview") {
    renderAdminHead("Operations dashboard", "Admin workspace", "View the live state of cars, activations, QR linking, and system access.", `
      <div class="actions wrap">
        <button class="button" id="refresh-admin">Refresh data</button>
        <a class="button" href="/qr">Open QR generator</a>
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
            <a class="button" href="/admin/ocr-test">Run OCR test</a>
            <a class="button" href="/admin/security">Manage security users</a>
            <a class="button" href="/admin/reports">Open reports</a>
          </div>
        </div>
        <div class="panel">
          <h2>Workspace shortcuts</h2>
          <div class="actions wrap">
            <a class="button" href="/qr">QR Generator</a>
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
          <input id="cars-xlsx-file" type="file" accept=".xlsx,.xls" />
          <div class="actions">
            <button class="button primary" id="import-cars-file">Import Excel file</button>
            <button class="button" id="download-template">Download XLSX template</button>
          </div>
        </div>
        <div class="panel">
          <h2>Manual Car Data</h2>
          <p class="hint">Add one vehicle record manually when the Excel sheet is not ready.</p>
          <div class="actions">
            <button class="button primary" id="open-car-modal">Add car manually</button>
          </div>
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
    document.querySelector("#import-cars-file").addEventListener("click", importCarsWorkbook);
    document.querySelector("#download-template").addEventListener("click", downloadCarsTemplate);
    document.querySelector("#open-car-modal").addEventListener("click", openManualCarModal);
    document.querySelector("#refresh-cars-preview").addEventListener("click", refreshCarsTable);
    await refreshCarsTable();
    return;
  }
  if (sectionKey === "brands") {
    renderAdminHead("Catalog settings", "Brands", "Create and manage the brand list used by admin settings and model mapping.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <h2>Add brand</h2>
          <input id="brand-name" placeholder="Brand name" />
          <div class="actions">
            <button class="button primary" id="save-brand">Save brand</button>
          </div>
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
    document.querySelector("#save-brand").addEventListener("click", saveBrand);
    document.querySelector("#refresh-brands").addEventListener("click", refreshBrandsPage);
    await refreshBrandsPage();
    return;
  }
  if (sectionKey === "models") {
    renderAdminHead("Catalog settings", "Models", "Link every model to a brand and define the owner manual for that model.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <h2>Add model</h2>
          <select id="model-brand"></select>
          <input id="model-name" placeholder="Model name" />
          <input id="model-manual-file" type="file" accept="application/pdf,.pdf" />
          <div class="actions">
            <button class="button primary" id="save-model">Save model</button>
          </div>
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
    document.querySelector("#save-model").addEventListener("click", saveModel);
    document.querySelector("#refresh-models").addEventListener("click", refreshModelsPage);
    await refreshModelsPage();
    return;
  }
  if (sectionKey === "ocrTest") {
    state.ocrTest = {
      documents: {},
      result: null,
    };
    renderAdminHead(
      "OCR validation",
      "OCR Test",
      "Upload ID, license, or invoice images, run the live Tesseract pass, and inspect the extracted fields before those files ever enter a real activation.",
      `
        <div class="actions wrap">
          <button class="button primary" id="run-ocr-test" type="button">Run OCR test</button>
          <button class="button" id="clear-ocr-test" type="button">Clear all</button>
          <button class="button" id="download-ocr-test" type="button" disabled>Download JSON</button>
        </div>
      `,
    );
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="panel">
        <div class="section-title">
          <div>
            <h2>Scan Set</h2>
            <p class="hint">Use the device camera or upload a JPG/PNG. Nothing on this page creates a customer activation or saves OCR output into the database.</p>
          </div>
        </div>
        <div class="ocr-doc-grid" id="ocr-test-doc-grid"></div>
      </section>
      <section class="panel">
        <div class="section-title">
          <div>
            <h2>OCR Output</h2>
            <p class="hint">Review extracted values, validation checks, and raw text per document.</p>
          </div>
        </div>
        <div id="ocr-test-result"></div>
      </section>
    `;
    document.querySelector("#run-ocr-test").addEventListener("click", runOcrTest);
    document.querySelector("#clear-ocr-test").addEventListener("click", clearOcrTestDocuments);
    document.querySelector("#download-ocr-test").addEventListener("click", downloadOcrTestResult);
    renderOcrTestDocGrid();
    renderOcrTestResult();
    return;
  }
  if (sectionKey === "security") {
    renderAdminHead("Security and access", "Security users", "Rotate role credentials and manage the staff accounts that can enter each protected workspace.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="grid two">
        <div class="panel">
          <div class="section-title">
            <div>
              <h2>Security Roles</h2>
              <p class="hint">Rotate role credentials and review the current access map.</p>
            </div>
            <button class="button" id="refresh-staff-roles">Refresh</button>
          </div>
          <div id="staff-roles-table" class="table"></div>
          <div id="staff-role-result"></div>
        </div>
        <div class="panel">
          <div class="section-title">
            <div>
              <h2>Security Users</h2>
              <p class="hint">Create, disable, reset, and manage staff accounts.</p>
            </div>
            <button class="button" id="refresh-staff-users">Refresh</button>
          </div>
          <div class="grid two compact">
            <div>
              <input id="new-staff-username" placeholder="username" />
              <input id="new-staff-display-name" placeholder="display name" />
              <select id="new-staff-role">
                <option value="admin">Admin</option>
                <option value="auditor">Auditor</option>
                <option value="pdi">PDI</option>
              </select>
              <input id="new-staff-password" placeholder="password optional" />
              <button class="button primary" id="create-staff-user">Create staff user</button>
            </div>
            <div id="staff-user-result"></div>
          </div>
          <div id="staff-users-table" class="table"></div>
        </div>
      </section>
    `;
    document.querySelector("#refresh-staff-roles").addEventListener("click", refreshStaffRoles);
    document.querySelector("#refresh-staff-users").addEventListener("click", refreshStaffUsers);
    document.querySelector("#create-staff-user").addEventListener("click", createStaffUser);
    await Promise.all([refreshStaffRoles(), refreshStaffUsers()]);
    return;
  }
  if (sectionKey === "reports") {
    renderAdminHead("Operational reporting", "Reports", "Review cars data, customer data, activation status, QR linked VIN state, and audit events.");
    document.querySelector("#admin-page-content").innerHTML = `
      <section class="panel">
        <div class="section-title">
          <div>
            <h2>Exports</h2>
            <p class="hint">Download current operational data from the system.</p>
          </div>
          <div class="actions wrap">
            <a class="button" id="export-cars" href="/api/admin/export/cars.csv">Export cars</a>
            <a class="button" id="export-activations" href="/api/admin/export/activations.csv">Export activations</a>
            <button class="button" id="refresh-reports">Refresh</button>
          </div>
        </div>
      </section>
      <section class="report-grid">
        <div class="report-panel">
          <h3>Cars Data</h3>
          <div id="cars-table" class="table"></div>
        </div>
        <div class="report-panel">
          <h3>Customer Data & Activation Status</h3>
          <div id="activations-table" class="table"></div>
        </div>
        <div class="report-panel">
          <h3>QR Linked VIN</h3>
          <div id="qr-report-table" class="table"></div>
        </div>
        <div class="report-panel">
          <h3>System Audit Log</h3>
          <div id="audit-log-table" class="table"></div>
        </div>
      </section>
    `;
    document.querySelector("#export-cars").addEventListener("click", downloadCars);
    document.querySelector("#export-activations").addEventListener("click", downloadActivations);
    document.querySelector("#refresh-reports").addEventListener("click", refreshAdminReports);
    await refreshAdminReports();
  }
}

function bindAdminSidebar(sectionKey) {
  document.querySelectorAll(".admin-sidebar-nav a").forEach((link) => {
    const href = link.getAttribute("href");
    link.classList.toggle("active", href === ADMIN_SECTIONS[sectionKey]?.path);
    if (href.startsWith("/admin")) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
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
    ${actionsHtml}
  `;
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
  document.querySelector("#brands-table").innerHTML = table(data.brands, [
    { label: "Brand", key: "name" },
    { label: "Updated", key: "updatedAt" },
    { label: "Action", render: (item) => `<button class="button danger" onclick="deleteBrand('${item.id}')">Delete</button>` },
  ]);
}

async function saveBrand() {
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
  const brandSelect = document.querySelector("#model-brand");
  if (brandSelect) {
    brandSelect.innerHTML = `<option value="">Select brand</option>${data.brands.map((brand) => `<option value="${brand.id}">${brand.name}</option>`).join("")}`;
  }
  document.querySelector("#models-table").innerHTML = table(data.models, [
    { label: "Brand", key: "brandName" },
    { label: "Model", key: "name" },
    { label: "Owner manual", render: (item) => item.manualUrl ? `<a href="${item.manualUrl}" target="_blank" rel="noreferrer">${item.manualFileName || "Open PDF"}</a>` : "<span class='hint'>none</span>" },
    { label: "Updated", key: "updatedAt" },
    { label: "Action", render: (item) => `<button class="button danger" onclick="deleteModel('${item.id}')">Delete</button>` },
  ]);
}

async function saveModel() {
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
  event.preventDefault();
  downloadWithStaff("/api/admin/cars/template.xlsx", "cars-template.xlsx");
}

function openManualCarModal() {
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

function ocrDocTypes() {
  return ["national_id_front", "national_id_back", "car_license_front", "car_license_back", "invoice"];
}

function bindOcrTestDocEvents() {
  document.querySelectorAll("[data-ocr-doc-input]").forEach((input) => {
    input.addEventListener("change", handleOcrTestUpload);
  });
  document.querySelectorAll("[data-ocr-doc-clear]").forEach((button) => {
    button.addEventListener("click", () => clearOcrTestDocument(button.dataset.ocrDocClear));
  });
}

function renderOcrTestDocGrid() {
  const target = document.querySelector("#ocr-test-doc-grid");
  if (!target) return;
  target.innerHTML = ocrDocTypes().map((docType) => {
    const preview = state.ocrTest.documents[docType];
    return `
      <article class="ocr-doc-card">
        <div class="section-title">
          <h3>${DOC_LABELS[docType] || docType}</h3>
          <button class="button" type="button" data-ocr-doc-clear="${docType}">Clear</button>
        </div>
        ${preview
          ? `<img class="ocr-preview" src="${preview}" alt="${DOC_LABELS[docType] || docType} preview">`
          : `<div class="ocr-preview empty">No image selected</div>`}
        <input data-ocr-doc-input="${docType}" type="file" accept="image/png,image/jpeg" capture="environment" />
      </article>
    `;
  }).join("");
  bindOcrTestDocEvents();
}

async function handleOcrTestUpload(event) {
  const file = event.target.files?.[0];
  const docType = event.target.dataset.ocrDocInput;
  if (!file || !docType) return;
  if (!file.type.startsWith("image/")) {
    document.querySelector("#ocr-test-result").innerHTML = renderErrorBlock("Please choose a JPG or PNG image.");
    event.target.value = "";
    return;
  }
  try {
    state.ocrTest.documents[docType] = await readFileAsDataUrl(file);
    state.ocrTest.result = null;
    renderOcrTestDocGrid();
    renderOcrTestResult();
  } catch (error) {
    document.querySelector("#ocr-test-result").innerHTML = renderErrorBlock(error.message);
  }
}

function clearOcrTestDocument(docType) {
  delete state.ocrTest.documents[docType];
  state.ocrTest.result = null;
  renderOcrTestDocGrid();
  renderOcrTestResult();
}

function clearOcrTestDocuments() {
  state.ocrTest = {
    documents: {},
    result: null,
  };
  renderOcrTestDocGrid();
  renderOcrTestResult();
}

async function runOcrTest() {
  const documents = state.ocrTest.documents || {};
  if (!Object.keys(documents).length) {
    document.querySelector("#ocr-test-result").innerHTML = renderErrorBlock("Upload at least one document image first.");
    return;
  }
  const runButton = document.querySelector("#run-ocr-test");
  const downloadButton = document.querySelector("#download-ocr-test");
  runButton.disabled = true;
  runButton.textContent = "Running...";
  if (downloadButton) downloadButton.disabled = true;
  try {
    const result = await api("/api/admin/ocr/test", {
      method: "POST",
      body: JSON.stringify({ documents }),
    });
    state.ocrTest.result = result;
    renderOcrTestResult();
  } catch (error) {
    document.querySelector("#ocr-test-result").innerHTML = renderErrorBlock(error.message);
  } finally {
    runButton.disabled = false;
    runButton.textContent = "Run OCR test";
    if (downloadButton) downloadButton.disabled = !state.ocrTest.result;
  }
}

function renderOcrCheck(label, check) {
  const tone = !check?.present ? "fail" : check.valid ? "pass" : "review";
  const status = !check?.present ? "Not found" : check.valid ? "Pass" : "Review";
  const value = check?.value || "<span class='hint'>none</span>";
  return `
    <article class="ocr-check-item">
      <header>
        <strong>${label}</strong>
        <span class="ocr-flag ${tone}">${status}</span>
      </header>
      <div class="ocr-check-value">${value}</div>
    </article>
  `;
}

function renderOcrTestResult() {
  const target = document.querySelector("#ocr-test-result");
  const downloadButton = document.querySelector("#download-ocr-test");
  if (!target) return;
  if (!state.ocrTest.result) {
    target.innerHTML = "<p class='hint'>Upload one or more images, then run the OCR test.</p>";
    if (downloadButton) downloadButton.disabled = true;
    return;
  }
  const result = state.ocrTest.result;
  const validation = result.validation || {};
  const checks = validation.checks || {};
  const warnings = validation.warnings || [];
  const documentStates = Object.entries(validation.documents || {});
  target.innerHTML = `
    <div class="ocr-summary-grid">
      <article class="ocr-stat">
        <span>Submitted</span>
        <strong>${validation.submittedDocuments || 0}</strong>
      </article>
      <article class="ocr-stat">
        <span>Readable</span>
        <strong>${validation.readableDocuments || 0}</strong>
      </article>
      <article class="ocr-stat">
        <span>Errors</span>
        <strong>${validation.documentsWithErrors || 0}</strong>
      </article>
    </div>
    <div class="ocr-output-grid">
      <section class="ocr-output-block">
        <h3>Validation</h3>
        <div class="ocr-check-list">
          ${renderOcrCheck(checks.customerName?.label || "Customer name", checks.customerName)}
          ${renderOcrCheck(checks.customerAddress?.label || "Customer address", checks.customerAddress)}
          ${renderOcrCheck(checks.nationalId?.label || "National ID", checks.nationalId)}
          ${renderOcrCheck(checks.vin?.label || "VIN / chassis", checks.vin)}
          ${renderOcrCheck(checks.engineNumber?.label || "Engine number", checks.engineNumber)}
          ${renderOcrCheck(checks.plateNumber?.label || "Plate number", checks.plateNumber)}
        </div>
        ${warnings.length ? `<div class="error-block">${warnings.map((item) => `<div>${item}</div>`).join("")}</div>` : "<p class='hint'>No validation warnings for the detected patterns.</p>"}
      </section>
      <section class="ocr-output-block">
        <h3>Document OCR status</h3>
        <div class="ocr-doc-status-list">
          ${documentStates.map(([docType, info]) => `
            <article class="ocr-doc-status-item">
              <header>
                <strong>${DOC_LABELS[docType] || docType}</strong>
                <span class="ocr-flag ${info.error ? "fail" : info.hasText ? "pass" : "review"}">${info.error ? "Error" : info.hasText ? "Text found" : "No text"}</span>
              </header>
              <div class="hint">${info.characters || 0} characters read${info.error ? `, ${info.error}` : ""}</div>
            </article>
          `).join("")}
        </div>
      </section>
      <section class="ocr-output-block">
        <h3>Extracted fields</h3>
        <pre id="ocr-test-extracted"></pre>
      </section>
      <section class="ocr-output-block">
        <h3>Raw OCR text</h3>
        <pre id="ocr-test-raw-text"></pre>
      </section>
      <section class="ocr-output-block">
        <h3>Regional OCR</h3>
        <pre id="ocr-test-raw-regions"></pre>
      </section>
      <section class="ocr-output-block">
        <h3>Field candidates</h3>
        <pre id="ocr-test-field-candidates"></pre>
      </section>
      <section class="ocr-output-block full-span">
        <h3>Full JSON</h3>
        <pre id="ocr-test-json"></pre>
      </section>
    </div>
  `;
  document.querySelector("#ocr-test-extracted").textContent = JSON.stringify(result.extracted || {}, null, 2);
  document.querySelector("#ocr-test-raw-text").textContent = JSON.stringify(result.rawText || {}, null, 2);
  document.querySelector("#ocr-test-raw-regions").textContent = JSON.stringify(result.rawRegions || {}, null, 2);
  document.querySelector("#ocr-test-field-candidates").textContent = JSON.stringify(result.fieldCandidates || {}, null, 2);
  document.querySelector("#ocr-test-json").textContent = JSON.stringify(result, null, 2);
  if (downloadButton) downloadButton.disabled = false;
}

function downloadOcrTestResult() {
  if (!state.ocrTest.result) return;
  const blob = new Blob([JSON.stringify(state.ocrTest.result, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ocr-test-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  a.click();
  URL.revokeObjectURL(url);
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

async function refreshAdminReports() {
  const [cars, activations, qrTokens, auditLog] = await Promise.all([
    api("/api/admin/cars"),
    api("/api/admin/activations"),
    api("/api/admin/qr"),
    api("/api/admin/audit-log"),
  ]);
  document.querySelector("#cars-table").innerHTML = table(cars, [
    { label: "VIN", key: "vin" },
    { label: "Engine", key: "engineNumber" },
    { label: "Vehicle", render: (r) => `${r.brand} ${r.model} ${r.year}` },
    { label: "Status", key: "status" },
  ]);
  document.querySelector("#activations-table").innerHTML = table(activations, [
    { label: "ID", key: "id" },
    { label: "VIN", key: "vin" },
    { label: "Customer", render: (r) => `${r.customer?.name || ""}<br>${r.customer?.phone || ""}` },
    { label: "Status", render: (r) => `<span class="status">${r.status}</span>` },
    { label: "WhatsApp", render: (r) => r.whatsapp?.verified ? `<span class="ok">verified</span>` : "pending" },
    { label: "Created", key: "createdAt" },
  ]);
  document.querySelector("#qr-report-table").innerHTML = table(qrTokens, [
    { label: "Token", render: (r) => `<small>${r.token}</small>` },
    { label: "VIN", render: (r) => r.vin || "<span class='hint'>not linked</span>" },
    { label: "Status", key: "status" },
    { label: "Linked by", render: (r) => r.linkedBy || "<span class='hint'>-</span>" },
  ]);
  document.querySelector("#audit-log-table").innerHTML = table(auditLog.slice(0, 20), [
    { label: "When", key: "createdAt" },
    { label: "Actor", key: "actor" },
    { label: "Action", key: "action" },
    { label: "Details", render: (r) => `<small>${JSON.stringify(r.meta || {})}</small>` },
  ]);
}

async function refreshStaffRoles() {
  const data = await api("/api/admin/settings/staff-roles");
  document.querySelector("#staff-roles-table").innerHTML = table(data.roles, [
    { label: "Role", render: (r) => `${r.label}<br><small>${r.role}</small>` },
    { label: "Key", render: (r) => r.hasKey ? "<span class='ok'>set</span>" : "<span class='error'>missing</span>" },
    { label: "Updated", key: "updatedAt" },
    {
      label: "Action",
      render: (r) => `<button class="button danger" onclick="rotateStaffRole('${r.role}')">Rotate key</button>`,
    },
  ]);
}

window.rotateStaffRole = async function rotateStaffRole(role) {
  if (!confirm(`Rotate ${role} access key? Existing saved keys for this role will stop working for new logins.`)) return;
  try {
    const result = await api("/api/admin/settings/staff-roles/rotate", {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    document.querySelector("#staff-role-result").innerHTML = card("New staff key", `
      <p><strong>${result.label}</strong></p>
      <pre>${result.key}</pre>
      <p class="hint">Save this key now. It will not be shown again after refresh.</p>
    `);
    await refreshStaffRoles();
  } catch (error) {
    alert(error.message);
  }
};

async function refreshStaffUsers() {
  const data = await api("/api/admin/settings/staff-users");
  document.querySelector("#staff-users-table").innerHTML = table(data.users, [
    { label: "User", render: (u) => `${u.displayName || ""}<br><small>${u.username}</small>` },
    { label: "Role", key: "role" },
    { label: "Status", render: (u) => u.active ? "<span class='ok'>active</span>" : "<span class='error'>disabled</span>" },
    { label: "Updated", key: "updatedAt" },
    {
      label: "Action",
      render: (u) => `
        <button class="button" onclick="resetStaffPassword('${u.id}')">Reset password</button>
        <button class="button danger" onclick="toggleStaffUser('${u.id}', ${u.active ? "false" : "true"})">${u.active ? "Disable" : "Enable"}</button>
        <button class="button danger" onclick="deleteStaffUser('${u.id}')">Delete</button>
      `,
    },
  ]);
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
    document.querySelector("#new-staff-username").value = "";
    document.querySelector("#new-staff-display-name").value = "";
    document.querySelector("#new-staff-password").value = "";
    await refreshStaffUsers();
  } catch (error) {
    alert(error.message);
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
  if (!(await ensureStaff("admin"))) return;
  renderTemplate("qr-view");
  document.querySelector("#generate-qr").addEventListener("click", async () => {
    const count = document.querySelector("#qr-count").value;
    await api("/api/admin/qr/generate", {
      method: "POST",
      body: JSON.stringify({ count }),
    });
    await refreshQr();
  });
  await refreshQr();
}

async function refreshQr() {
  const tokens = await api("/api/admin/qr");
  document.querySelector("#qr-list").innerHTML = tokens.map((qr) => `
    <article class="qr-card">
      ${qr.qrDataUrl ? `<img class="qr-image" src="${qr.qrDataUrl}" alt="QR code for ${qr.token}">` : `<div class="qr-box">QR<br>${qr.token.slice(-6)}</div>`}
      <strong>${qr.status}</strong>
      <p><small>${qr.token}</small></p>
      <p><small>${qr.url}</small></p>
      <p>VIN: ${qr.vin || "not linked"}</p>
    </article>
  `).join("");
}

async function pdiView() {
  if (!(await ensureStaff("pdi"))) return;
  renderTemplate("pdi-view");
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
  const params = new URLSearchParams(location.search);
  const token = params.get("t") || "";
  state.token = token;
  document.querySelector("#customer-token").value = token;
  document.querySelector("#lookup-car").addEventListener("click", lookupCar);
  document.querySelector("#scan-customer-qr").addEventListener("click", async () => {
    await scanQrToInput("#customer-token");
    await lookupCar();
  });
  decodeQrFromFileInput("#upload-customer-qr", "#customer-token", lookupCar);
  document.querySelector("#submit-activation").addEventListener("click", submitActivation);
  document.querySelectorAll("[data-doc]").forEach((button) => {
    button.addEventListener("click", () => captureDocument(button.dataset.doc));
  });
  document.querySelector("#manual-doc-upload").addEventListener("change", handleManualUpload);
  await startCamera();
  if (token) await lookupCar();
}

function handleManualUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("Please choose a JPG or PNG image.");
    return;
  }
  const docType = document.querySelector("#upload-doc-type").value;
  const reader = new FileReader();
  reader.onload = () => {
    state.documents[docType] = reader.result;
    renderDocStatus();
    event.target.value = "";
  };
  reader.readAsDataURL(file);
}

async function lookupCar() {
  const token = document.querySelector("#customer-token").value.trim();
  const vin = document.querySelector("#customer-vin-lookup").value.trim();
  try {
    const qs = token ? `token=${encodeURIComponent(token)}` : `vin=${encodeURIComponent(vin)}`;
    const result = await api(`/api/customer/lookup?${qs}`);
    state.car = result.car;
    state.token = token;
    document.querySelector("#car-card").innerHTML = card("Car verified", `
      <p><strong>VIN:</strong> ${result.car.vin}</p>
      <p><strong>Vehicle:</strong> ${result.car.brand} ${result.car.model} ${result.car.year}</p>
      <p><strong>Color:</strong> ${result.car.color}</p>
      <p><strong>Engine:</strong> ${result.car.engineNumber}</p>
    `);
  } catch (error) {
    document.querySelector("#car-card").innerHTML = `<p class="error">${error.message}</p>`;
  }
}

async function startCamera() {
  const video = document.querySelector("#camera");
  if (!video || !navigator.mediaDevices?.getUserMedia) return;
  try {
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
    video.srcObject = state.cameraStream;
  } catch {
    document.querySelector(".scanner").insertAdjacentHTML("beforeend", "<p class='error'>Camera unavailable. Use a browser with camera permission.</p>");
  }
}

function captureDocument(docType) {
  const video = document.querySelector("#camera");
  const canvas = document.querySelector("#snapshot");
  if (!video?.videoWidth) {
    alert("Camera is not ready yet.");
    return;
  }
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  state.documents[docType] = canvas.toDataURL("image/jpeg", 0.82);
  renderDocStatus();
}

function renderDocStatus() {
  document.querySelector("#doc-status").innerHTML = Object.keys(DOC_LABELS).map((key) => {
    const ok = state.documents[key];
    return `<span class="chip">${ok ? "✓" : "○"} ${DOC_LABELS[key]}</span>`;
  }).join("");
}

async function submitActivation() {
  if (!state.car) {
    alert("Verify the car first.");
    return;
  }
  try {
    const payload = {
      vin: state.car.vin,
      token: state.token,
      customer: {
        name: document.querySelector("#customer-name").value,
        phone: document.querySelector("#customer-phone").value,
        email: document.querySelector("#customer-email").value,
      },
      documents: state.documents,
    };
    const result = await api("/api/customer/activation", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    document.querySelector("#activation-result").innerHTML = card("WhatsApp verification", `
      <p>Your activation request was created.</p>
      <p><strong>Activation ID:</strong> ${result.activation.id}</p>
      <p><strong>Token:</strong> ${result.activation.whatsapp.token}</p>
      <p>Click the button, press Send in WhatsApp, then return to the website.</p>
      <p><a class="button primary" target="_blank" rel="noreferrer" href="${result.whatsappUrl}">Open WhatsApp</a></p>
      <p><a class="button" href="/status?id=${encodeURIComponent(result.activation.id)}">Check activation status</a></p>
      <p class="hint">For testing, use the WhatsApp flow or the admin import tools.</p>
    `);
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
    const downloads = status.status === "approved" ? `
      <div class="actions wrap">
        <a class="button primary" href="${status.certificateUrl}">Download warranty certificate</a>
        ${status.vehicle.manualUrl ? `<a class="button" href="${status.vehicle.manualUrl}" target="_blank" rel="noreferrer">Download owner manual</a>` : ""}
      </div>
    ` : "";
    target.innerHTML = card("Current status", `
      <p><strong>Status:</strong> <span class="status">${status.status}</span></p>
      <p><strong>WhatsApp:</strong> ${status.whatsappVerified ? "<span class='ok'>verified</span>" : "pending"}</p>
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
  if (!(await ensureStaff("auditor"))) return;
  renderTemplate("auditor-view");
  document.querySelector("#refresh-auditor").addEventListener("click", refreshAuditor);
  await refreshAuditor();
}

async function refreshAuditor() {
  const activations = await api("/api/admin/activations");
  document.querySelector("#auditor-list").innerHTML = activations.map((activation) => `
    <article class="panel">
      <h2>${activation.vin} <span class="status">${activation.status}</span></h2>
      <p><strong>Customer:</strong> ${activation.customer.name} / ${activation.customer.phone}</p>
      <p><strong>WhatsApp:</strong> ${activation.whatsapp.verified ? "verified from " + activation.whatsapp.verifiedPhone : "pending"}</p>
      <pre>${JSON.stringify(activation.ocr, null, 2)}</pre>
      <div class="chips">
        ${Object.entries(activation.documents || {}).map(([key, url]) => url ? `<a class="chip" target="_blank" href="${url}">${DOC_LABELS[key] || key}</a>` : "").join("")}
      </div>
      <textarea id="notes-${activation.id}" placeholder="Auditor notes"></textarea>
      <div class="actions">
        <button class="button primary" onclick="auditorDecision('${activation.id}', 'approve')">Approve</button>
        <button class="button danger" onclick="auditorDecision('${activation.id}', 'reject')">Reject</button>
        ${activation.status === "approved" ? `<a class="button" href="/api/customer/certificate?id=${activation.id}">Download certificate</a>` : ""}
      </div>
    </article>
  `).join("");
}

window.auditorDecision = async function auditorDecision(activationId, decision) {
  const notes = document.querySelector(`#notes-${activationId}`).value;
  try {
    await api("/api/auditor/decision", {
      method: "POST",
      body: JSON.stringify({ activationId, decision, notes }),
    });
    await refreshAuditor();
  } catch (error) {
    alert(error.message);
  }
};

async function route() {
  await loadConfig();
  const path = location.pathname;
  const current = state.session;
  if (path === "/login") {
    if (current?.role) return navigate(rolePath(current.role));
    const params = new URLSearchParams(location.search);
    return renderLogin(params.get("role"));
  }
  if (path === "/admin") return renderAdminSection("overview");
  if (path === "/admin/import") return renderAdminSection("import");
  if (path === "/admin/brands") return renderAdminSection("brands");
  if (path === "/admin/models") return renderAdminSection("models");
  if (path === "/admin/ocr-test") return renderAdminSection("ocrTest");
  if (path === "/admin/security") return renderAdminSection("security");
  if (path === "/admin/reports") return renderAdminSection("reports");
  if (path === "/qr") return qrView();
  if (path === "/pdi") return pdiView();
  if (path === "/activate") return activateView();
  if (path === "/status") return statusView();
  if (path === "/auditor") return auditorView();
  renderTemplate("home-view");
}

window.addEventListener("popstate", route);
route().catch((error) => {
  app.innerHTML = `<p class="error">${error.message}</p>`;
});
