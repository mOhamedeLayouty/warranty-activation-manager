# Warranty Activation Manager

Free-first MVP for customer self-service car warranty activation.

## What Is Included

- Admin car data import from CSV.
- Real QR image generation for printing.
- PDI public view to link QR token to uploaded VIN/chassis.
- Browser QR scanning for PDI and customer pages when the browser supports `BarcodeDetector`.
- JavaScript QR scanning fallback using `jsQR` for browsers without native QR support.
- Customer activation flow with QR primary path and VIN fallback.
- In-browser camera capture for:
  - National ID front
  - National ID back
  - Car license front
  - Car license back
  - Buying invoice
- Customer-initiated WhatsApp verification.
- WhatsApp webhook endpoint and local webhook simulator.
- Free/local OCR-first placeholder that keeps scans for customer/auditor review.
- Auditor approval/rejection.
- Simple warranty certificate download after approval.
- Customer status page with certificate and owner manual links after approval.

## Free-First Decisions

### WhatsApp

The MVP uses customer-initiated WhatsApp verification:

1. The website generates a token.
2. Customer clicks the WhatsApp button.
3. Customer sends the token to the company WhatsApp number.
4. The server receives the inbound message through `/api/whatsapp/webhook`.
5. The activation request becomes `pending_auditor_review`.

This avoids paid outbound OTP messages. For local testing, use Admin > Webhook Simulator.

### OCR

The MVP does not call paid OCR APIs. It stores clean document captures and marks OCR as `free-local-first`.

Next production step:

- Install Tesseract OCR with Arabic language data on the onsite server.
- Replace the placeholder in `localOcrFirstPass()` inside `server.js`.
- Keep auditor review for low-confidence Arabic names or mismatches.

OpenAI OCR can be added later only as a fallback for difficult scans.

## Run Locally

```powershell
cd E:\WAM
npm start
```

Open:

```text
http://localhost:3000
```

## Fresh Clone Setup

On a new machine, the shortest path is:

1. Clone the repo from GitHub.
2. Run the installer:

```bash
bash scripts/install-wam.sh
```

3. Answer the prompts for Funnel, public URL, WhatsApp number, PostgreSQL, Tesseract, and service setup.
4. Start the app with `npm start` if you did not enable the service.

If you want it to run as a service on Ubuntu, use the files in `deploy/` as the base and adjust the paths for the target machine.

Default MVP staff keys:

- Admin: `admin123`
- Auditor: `auditor123`
- PDI: `pdi123`

These are only starter keys for local testing. Change them before exposing the app publicly.

## Environment Variables

```powershell
$env:PORT="3000"
$env:HOST="0.0.0.0"
$env:PUBLIC_BASE_URL="https://your-funnel-domain"
$env:WHATSAPP_NUMBER="201001234567"
$env:ADMIN_KEY="change-this-admin-key"
$env:AUDITOR_KEY="change-this-auditor-key"
$env:PDI_KEY="change-this-pdi-key"
npm start
```

`PUBLIC_BASE_URL` should be the public Tailscale Funnel URL in production.

For LAN testing without Tailscale Funnel, keep `HOST=0.0.0.0` and open:

```text
http://SERVER-LAN-IP:3000
```

## Suggested Test Flow

1. Open `/admin`.
2. Import the sample car CSV.
3. Open `/qr`.
4. Generate QR tokens and print or copy one token.
5. Open `/pdi`.
6. Link the token to `TESTVIN001`.
7. Open `/activate?t=YOUR_TOKEN`.
8. Verify the car, enter customer data, capture documents, and submit.
9. Copy the generated WhatsApp token.
10. Open `/admin` and use Webhook Simulator with the token.
11. Open `/auditor` and approve the request.
12. Download the certificate.

Customer status can be checked at:

```text
http://localhost:3000/status?id=ACTIVATION_ID
```

QR scanning notes:

- Works in browsers that support the native `BarcodeDetector` API.
- Uses a `jsQR` fallback when native QR scanning is unavailable.
- Manual token entry remains available as a fallback.
- On mobile, camera access usually requires HTTPS. This should work through the Tailscale Funnel HTTPS URL in production.

To make newly generated QR codes point to the Tailscale address, start the server with:

```powershell
$env:HOST="0.0.0.0"
$env:PUBLIC_BASE_URL="http://100.78.49.122:3000"
npm start
```

If old QR records were generated with localhost, use the admin QR rebase endpoint or generate fresh QR codes.

## Important Production Hardening

- Replace MVP staff keys with real login, roles, password hashing, and MFA for admin/auditor.
- Move JSON storage to PostgreSQL.
- Store documents in private encrypted storage.
- Add upload size limits and malware scanning.
- Validate Meta webhook signatures.
- Add rate limits.
- Add audit logs for all edits and approvals.
- Add backups and monitoring for the onsite server.
