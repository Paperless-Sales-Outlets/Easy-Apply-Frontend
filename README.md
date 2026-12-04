<div align="center">
  <img src="src/assets/sltlogoOnly.png" alt="EasyApply Logo" width="120" />
  <h1>[ E A S Y A P P L Y ]</h1>
  <p><strong>A digital platform for SLTMobitel customer onboarding and staff administration</strong></p>
</div>

---

## ❖ SYSTEM OVERVIEW

**SLTMobitel EasyApply** is a responsive web application that digitizes SLTMobitel customer onboarding and service applications while providing a role-based staff and admin operations portal.

### Core Capabilities

* **New Connection Application Wizard**: Step-by-step guided onboarding (FTTH Fibre, 4G LTE, Voice, PEO TV) with persistent non-expiring draft saving and a resume-draft banner.
* **NIC OCR & KYC Verification**: Automated Sri Lankan NIC extraction via backend Gemini Vision / PaddleOCR with an on-device `tesseract.js` fallback and manual entry support.
* **Interactive Map & Two-Way Geocoding**: Address input with `leaflet` / `react-leaflet` (OpenStreetMap), debounced forward/reverse geocoding, and a 35 km city boundary guard.
* **Digital Signature & ConsentHub**: HTML5 canvas digital signature capture and dynamic ConsentHub integration with an offline Terms & Conditions fallback.
* **Product Catalog, Cart & Checkout**: Live Product Hub catalog browsing, shopping cart synchronization, PayHere sandbox payment integration, and zero-due confirmation for free-installation packages.
* **Customer Self-Service**: Application status tracking, installation appointment scheduling, and customer profile management.
* **Lazy-Loaded Admin & Staff Portal**: Code-split administrative dashboard supporting KYC review, application processing, branch hierarchy management, appointment scheduling, field technician views, sales officer tracking, lead management, reports & analytics, audit logs, WebAuthn passkeys, and encrypted backup & restore.
* **Multi-Language Support**: Localized in **English**, **Sinhala**, and **Tamil** using `i18next`.

---

## ❖ ARCHITECTURE & TECH STACK

* **Frontend Framework**: React 19
* **Build Tool**: Vite 7 (with Rollup `manualChunks` code splitting)
* **Routing**: React Router DOM v7 (lazy-loaded customer & admin routes)
* **HTTP Client**: Axios (with JWT refresh interceptor)
* **Animations & Notifications**: Framer Motion, React Hot Toast
* **Maps & Geolocation**: Leaflet, React-Leaflet
* **OCR & Security**: Tesseract.js (client fallback), `@simplewebauthn/browser`
* **Internationalization**: `i18next` & `react-i18next`
* **Icons & Linting**: Lucide React, React Icons, Oxlint

---

## ❖ SETUP & DEPLOYMENT INSTRUCTIONS

### Prerequisites
* **Node.js** `>= 20.0.0`
* **npm**
* Running instance of `Easy-Apply-Backend`

### 1. Configure Environment Variables
Copy `.env.example` to `.env` in the root of `Easy-Apply-Frontend`:
```env
VITE_API_BASE_URL=http://localhost:5050/api
VITE_PACKAGE_SELECTION_PORTAL_URL=https://dpdlab1.slt.lk:703
VITE_GOOGLE_MAPS_API_KEY=
```

### 2. Local Development
```bash
npm install
npm run dev
```
The Vite dev server starts on `http://localhost:5173`.

### 3. Linting, Testing & Production Build
```bash
# Run linter
npm run lint

# Run unit tests
npm test

# Build optimized production bundle into dist/
npm run build

# Preview production build locally
npm run preview
```

---

## ❖ PROJECT STRUCTURE

```text
src/
  admin/      Admin & staff portal (pages, components, context, services, utils)
  customer/   Customer-facing portal (NewConnectionWizard, catalog, cart, profile, tracking)
  shared/     Shared API client, auth session, i18n locales, utils, ErrorBoundary, SLTLoader
  assets/     Static images and brand assets
```

The admin portal and customer route pages are lazy-loaded (`React.lazy`) so initial page loads stay lightweight.
