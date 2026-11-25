<div align="center">
  <img src="src/assets/sltlogoOnly.png" alt="EasyApply Logo" width="120" />
  <h1>[ E A S Y A P P L Y ]</h1>
  <p><strong>A digital platform for SLTMobitel customer application forms</strong></p>
</div>

---

## ❖ SYSTEM OVERVIEW
SLTMobitel EasyApply is a responsive web application designed to digitize and streamline the process of submitting various customer application forms. It provides a user-friendly wizard interface for customers to easily fill out and submit their requests online, reducing the need for physical paperwork.

### Core Capabilities
* **Multi-Language Support**: Fully localized in English, Sinhala, and Tamil to cater to a diverse customer base.
* **Wizard-Based Forms**: Step-by-step guided forms for 9 different service requests:
  * New Connection (FTTH/LTE/COPPER)
  * Re-connection of SLT Service
  * Location Change
  * Termination of Service
  * Ownership Change
  * Package Migration
  * Service Vacation
  * Refund Request
  * Customer Request Acceptance
* **Responsive Design**: Optimized for desktop, tablet, and mobile devices to ensure a seamless user experience.

---

## ❖ ARCHITECTURE & TECH STACK
* **Frontend Framework**: React 19
* **Build Tool**: Vite
* **Routing**: React Router DOM
* **Internationalization**: i18next & react-i18next
* **Styling**: Custom CSS with CSS Variables for theming and responsive layouts
* **Icons**: React Icons (Feather Icons)

---

## ❖ DEPLOYMENT INSTRUCTIONS

### Prerequisites
* Node.js (v18 or higher recommended)
* npm or yarn

### Local Development
1. Navigate to the project directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

### Production Build
1. Build the application for production:
   ```bash
   npm run build
   ```
2. The optimized production files will be generated in the `dist` directory. These files can be deployed to any static file hosting service (e.g., Nginx, Vercel, Netlify, AWS S3).

---

## Project structure

```
src/
  admin/      Admin / staff portal (pages, components, context, services, utils)
  customer/   Customer-facing app (pages, components, services)
  shared/     Code used by both: API client, auth session, utils, i18n, ErrorBoundary
  assets/     Static images
```

The admin portal is lazy-loaded, so customers never download it.

NIC OCR is requested from the backend (`/api/ocr/scan-nic`): Gemini Vision first, then the
server-side PaddleOCR model, and finally on-device Tesseract.js if the backend is unreachable.

## Admin Audit Logs (Business Analyst Guide)

### Purpose

Audit Logs provide administrators with a searchable history of recorded activity in the Admin Portal. They help answer questions such as who performed an action, when it happened, which area of the system was involved, and what details were recorded.

### End-to-end process

1. A user or automated process performs an action in the application.
2. The backend is responsible for recording an audit event. The frontend repository contains the audit-log viewer, but not the backend event-writing or storage implementation.
3. An administrator opens **Admin Portal → Audit Logs**. This page is restricted to Admin accounts.
4. The page requests the latest entries from `GET /api/admin/audit-logs`, initially showing 15 entries per page, sorted newest first.
5. The administrator reviews the event summary and table, applies filters, and opens an event's details when metadata is available.

### What the page shows

The summary cards display:

- **Total events** (or matching events when filters are applied)
- **Events today**
- **Sign-ins today**
- **Status changes today**

Each event row can show the time, user or actor, action, module, description, and target/reference. Automated events may appear as **System** or with an automated process name. If an event has metadata, expand its row to view the recorded fields; status changes can show the previous and new status.

Action labels currently recognized by the page include sign-in, sign-out, create, update, status change, delete, view, and comment. The page knows common module labels such as Applications, Appointments, Authentication, Forms/Requests, KYC, Lead Management, Sales Officer Management, and User Management. The actual actions and modules available depend on which events the backend records.

### Searching and filtering

Administrators can:

- Search by user, description, or reference.
- Filter by action or module.
- Set a start date and/or end date.
- Clear the filters to return to the unfiltered list.
- Move between result pages using the pager.

Changing filters starts the search again from page one. The list is grouped under date headings, while preserving newest-first ordering. The “today” cards are separate summary counts and are not narrowed by the list's current filters.

### BA notes and boundaries

- An empty result means no entries were returned for the selected criteria; it does not by itself prove that no activity occurred.
- Missing actor, description, target, or metadata means that information was not supplied in the returned event (or could not be interpreted by the viewer).
- This frontend does not define the complete event coverage, retention period, deletion policy, timestamp/storage standard, or audit-trail tamper protection. Confirm those requirements and the backend implementation with the service/API owners before treating the log as a complete compliance record.
- If the page reports a load error, verify the administrator's access and backend/API availability; the viewer displays the API error rather than synthesizing entries.
