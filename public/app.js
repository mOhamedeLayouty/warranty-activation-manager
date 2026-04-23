const app = document.querySelector("#app");
const state = {
  config: null,
  car: null,
  token: "",
  documents: {},
  cameraStream: null,
};

const DOC_LABELS = {
  national_id_front: "National ID front",
  national_id_back: "National ID back",
  car_license_front: "Car license front",
  car_license_back: "Car license back",
  invoice: "Buying invoice",
};

async function api(path, options = {}) {
  const staff = getStaffAuth();
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(staff ? { "X-WAM-Role": staff.role, "X-WAM-Key": staff.key } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error || res.statusText);
  return data;
}

function getStaffAuth() {
  const role = sessionStorage.getItem("wamRole");
  const key = sessionStorage.getItem("wamKey");
  return role && key ? { role, key } : null;
}

function ensureStaff(role) {
  const current = getStaffAuth();
  if (current?.role === role && current.key) return;
  const key = prompt(`Enter ${role} access key`);
  if (!key) throw new Error(`${role} access key is required`);
  sessionStorage.setItem("wamRole", role);
  sessionStorage.setItem("wamKey", key);
}

function staffDownloadUrl(path) {
  const staff = getStaffAuth();
  if (!staff) return path;
  return path;
}

function renderTemplate(id) {
  app.innerHTML = "";
  app.append(document.querySelector(`#${id}`).content.cloneNode(true));
  document.querySelectorAll("nav a").forEach((a) => {
    a.classList.toggle("active", a.getAttribute("href") === location.pathname);
  });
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
}

async function adminView() {
  ensureStaff("admin");
  renderTemplate("admin-view");
  document.querySelector("#import-cars").addEventListener("click", async () => {
    try {
      const content = document.querySelector("#cars-csv").value;
      const result = await api("/api/admin/cars/import", {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      alert(`Imported ${result.imported} cars`);
      await refreshAdmin();
    } catch (error) {
      alert(error.message);
    }
  });
  document.querySelector("#simulate-whatsapp").addEventListener("click", async () => {
    try {
      const from = document.querySelector("#sim-from").value;
      const text = document.querySelector("#sim-text").value;
      const result = await api("/api/whatsapp/webhook", {
        method: "POST",
        body: JSON.stringify({ from, text }),
      });
      alert(`Received ${result.received}, verified ${result.verified.length}`);
      await refreshAdmin();
    } catch (error) {
      alert(error.message);
    }
  });
  document.querySelector("#refresh-admin").addEventListener("click", refreshAdmin);
  document.querySelector("#export-cars").addEventListener("click", downloadCars);
  document.querySelector("#export-activations").addEventListener("click", downloadActivations);
  await refreshAdmin();
}

async function downloadWithStaff(path, filename) {
  const staff = getStaffAuth();
  const res = await fetch(path, {
    headers: staff ? { "X-WAM-Role": staff.role, "X-WAM-Key": staff.key } : {},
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

async function refreshAdmin() {
  const [cars, activations] = await Promise.all([
    api("/api/admin/cars"),
    api("/api/admin/activations"),
  ]);
  document.querySelector("#cars-table").innerHTML = table(cars, [
    { label: "VIN", key: "vin" },
    { label: "Engine", key: "engineNumber" },
    { label: "Vehicle", render: (r) => `${r.brand} ${r.model} ${r.year}` },
    { label: "Color", key: "color" },
    { label: "Status", key: "status" },
  ]);
  document.querySelector("#activations-table").innerHTML = table(activations, [
    { label: "ID", key: "id" },
    { label: "VIN", key: "vin" },
    { label: "Customer", render: (r) => `${r.customer?.name || ""}<br>${r.customer?.phone || ""}` },
    { label: "Status", render: (r) => `<span class="status">${r.status}</span>` },
    { label: "WhatsApp", render: (r) => r.whatsapp?.verified ? `<span class="ok">verified</span>` : "pending" },
  ]);
}

async function qrView() {
  ensureStaff("admin");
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

function pdiView() {
  ensureStaff("pdi");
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
      <p class="hint">For local testing, copy the token into Admin → Webhook Simulator.</p>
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
  ensureStaff("auditor");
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
  if (path === "/admin") return adminView();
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
