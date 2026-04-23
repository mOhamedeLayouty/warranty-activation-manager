# Warranty Activation Manager Handoff Notes

## Product Goal

Build a customer self-service car warranty activation system with:

- Admin car data import.
- QR generation and printing.
- PDI QR-to-VIN linking.
- Customer QR activation with VIN fallback.
- Document scanning for ID/license/invoice.
- Arabic-ready OCR strategy.
- Customer-initiated WhatsApp verification using inbound message webhook.
- Auditor review and final approval.
- Warranty certificate/booklet and owner manual download.

## Key Decisions Discussed

### Free-First WhatsApp Verification

Chosen MVP approach:

1. Website generates a verification token.
2. Customer clicks a WhatsApp button.
3. Customer sends the token to the company WhatsApp number.
4. WhatsApp webhook receives the inbound message.
5. Server verifies token and sender phone.

Why:

- Avoids paid outbound OTP messages.
- Avoids OTP template approval at launch.
- Still proves the customer controls the WhatsApp number.

Important:

- Automatic webhook receiving still requires WhatsApp Business Cloud API or a provider.
- If no reply is sent by the business, per-message WhatsApp cost should be zero for this verification step.
- For local testing, the app includes a webhook simulator in Admin.

### Free-First OCR

Chosen MVP approach:

- Store clean document scans.
- Use a local/free OCR-first adapter placeholder.
- Use auditor review as the final authority.

Planned production approach:

- Install Tesseract OCR with Arabic language data on the Ubuntu server.
- Add preprocessing for crop, contrast, sharpening, and Arabic digit normalization.
- Use fuzzy Arabic matching for names.
- Use OpenAI OCR only later as optional fallback for difficult/low-confidence scans.

Arabic normalization rules discussed:

- Convert `أ`, `إ`, `آ` to `ا`.
- Convert `ى` to `ي`.
- Remove diacritics.
- Normalize extra spaces.
- Convert `٠١٢٣٤٥٦٧٨٩` to `0123456789`.
- Do not reject automatically because of `ة` / `ه` differences.

### QR/PDI Flow

Primary flow:

1. Admin uploads car master data.
2. Admin generates QR tokens.
3. QR is printed and attached to car/card/PDI sheet.
4. PDI user scans QR and links token to an uploaded VIN.
5. Customer scans QR and activates the linked car.

Fallback flow:

1. Customer enters VIN manually.
2. System verifies VIN exists and is not activated.
3. Customer scans car license.
4. System compares VIN/engine number with uploaded car data.
5. Unclear matches go to auditor review.

### Hosting

Target deployment:

- Ubuntu live server.
- App runs on all interfaces.
- Tailscale Funnel provides HTTPS public URL.
- `PUBLIC_BASE_URL` must be the Funnel HTTPS URL.
- QR tokens must be generated or rebased after setting the correct `PUBLIC_BASE_URL`.

Important:

- Mobile camera access usually requires HTTPS.
- Raw `http://TAILSCALE-IP:3000` may work for browsing but may block camera access.
- Use the Tailscale Funnel HTTPS URL for real mobile scan behavior.

## Current Implementation

Stack:

- Node.js HTTP server, no framework.
- Frontend: plain HTML/CSS/JS.
- Data storage: local JSON file for MVP.
- QR generation: local `qrcode` package.
- QR decode fallback: local `jsQR` package.

Implemented:

- Admin car CSV import.
- Admin QR token generation with real QR PNG data.
- Admin QR rebase endpoint.
- CSV exports for cars and activations.
- PDI QR-to-VIN linking.
- Customer QR lookup and VIN fallback lookup.
- Customer camera document capture.
- Manual document upload fallback.
- Customer activation request creation.
- Customer-initiated WhatsApp token generation.
- WhatsApp webhook endpoint.
- Admin webhook simulator.
- Auditor approval/rejection.
- Customer status page.
- Simple certificate text download.
- Owner manual link after approval.
- Basic staff key protection for admin/auditor/PDI API calls.

Default MVP staff keys:

- Admin: `admin123`
- Auditor: `auditor123`
- PDI: `pdi123`

Change these on the Ubuntu server using environment variables.

## Important Files

- `server.js`: backend, API routes, local store, QR generation, WhatsApp webhook, certificate.
- `public/index.html`: app shell and views.
- `public/app.js`: frontend behavior.
- `public/styles.css`: UI styles.
- `README.md`: run instructions and test flow.
- `.env.example`: environment variable template.

## Current Known Limitations

- JSON file storage is MVP only; migrate to PostgreSQL.
- Staff protection is only simple shared keys; replace with real login/session/roles.
- OCR is a placeholder adapter; Tesseract integration still needed.
- Certificate is plain text; replace with proper PDF/booklet.
- Uploaded documents are stored locally in `uploads/`; production needs private encrypted storage and access controls.
- WhatsApp webhook signature validation is not implemented yet.
- No rate limiting yet.
- No malware/file validation beyond MIME checks.
- No automated tests yet.
- QR scanner camera needs HTTPS on mobile.

## Recommended Next Steps On Ubuntu

1. Clone/copy repo to Ubuntu.
2. Install Node.js 20+.
3. Run `npm install`.
4. Create `.env` from `.env.example`.
5. Start with:

```bash
HOST=0.0.0.0 PORT=3000 PUBLIC_BASE_URL=https://your-funnel-url npm start
```

6. Start Tailscale Funnel for port 3000.
7. Confirm mobile can open the HTTPS Funnel URL.
8. Generate fresh QR codes or call QR rebase endpoint using the HTTPS Funnel URL.
9. Test mobile camera QR scanning on `/pdi` and `/activate`.
10. Add real authentication.
11. Add PostgreSQL.
12. Add Tesseract Arabic OCR.
13. Add Meta WhatsApp webhook signature validation.
14. Add PDF warranty certificate/booklet generation.

## Useful Test Flow

1. Open `/admin`, key `admin123`.
2. Import sample car CSV.
3. Open `/qr`, generate QR.
4. Open `/pdi`, key `pdi123`, scan/upload/paste QR token and link to VIN.
5. Open `/activate?t=TOKEN`.
6. Enter customer data and capture/upload documents.
7. Submit activation and copy WhatsApp token.
8. In `/admin`, use Webhook Simulator to verify the token.
9. Open `/auditor`, key `auditor123`, approve.
10. Open `/status?id=ACTIVATION_ID`.
11. Download certificate and owner manual link if available.
