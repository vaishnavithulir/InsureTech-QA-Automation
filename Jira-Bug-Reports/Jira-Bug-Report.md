# QA Defect & Release Readiness Report — InsureTech Portal

| Report Field | Details |
| :--- | :--- |
| **Project Name** | InsureTech — Insurance Policy & Claims Management |
| **Environment** | Local QA Environment (`http://127.0.0.1:3000`) · Node.js + SQLite |
| **Jira Workspace** | `https://vaishnavidevitechie.atlassian.net` · Project: `My Kanban Project (KAN)` |
| **Jira Dashboard** | `InsureTech QA Bug Report` (Filter: `InsureTech Bugs`) |
| **Test Cycle** | Cycle 1 — Functional, API & Negative Validation Testing |
| **Report Date** | 2026-12-26 |

---

## 1. Executive Summary

During Cycle 1 testing of the **InsureTech** application across all 7 business modules, **50** functional/API test cases (`TC_001`–`TC_050`) were executed with **50 Passes** on core workflows and **3 genuine input-validation defects** (`KAN-4`, `KAN-5`, `KAN-6`) identified and logged in Jira.

### Defect Metrics (Live Jira Snapshot)

| Metric | Count |
| :--- | :---: |
| **Total Defects Logged** | **3** |
| **To Do (Open)** | 3 |
| **In Progress** | 0 |
| **Done (Closed)** | 0 |
| **Priority — Medium** | 3 |

---

## 2. Defect Summary Matrix

| Jira Key | Module | Summary | Severity | Priority | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **KAN-4** | Claims Management | Claims: Future incident date is accepted during claim submission | High | Medium | To Do |
| **KAN-5** | User Management | Registration: Invalid phone number format is accepted without validation | Medium | Medium | To Do |
| **KAN-6** | Premium Calculation | Premium Calculator: Decimal age values are accepted instead of whole numbers | Low | Medium | To Do |

---

## 3. Detailed Defect Reports

### KAN-4 — Future Incident Date Accepted During Claim Submission
- **Module:** Claims Management (`POST /api/claims`)
- **Severity / Priority:** High / Medium
- **Status:** To Do
- **Business Impact:** Customers can submit claims with future incident dates (e.g., `2099-12-31`), creating invalid claim records for review.
- **Steps to Reproduce:**
  1. Log in as customer (`test@example.com`) with an `ACTIVE` policy.
  2. Navigate to **Claims & Documents** → select the `ACTIVE` policy.
  3. Enter a future Incident Date (`2099-12-31`), Claim Amount (`250`), and description.
  4. Click **Submit Claim**.
- **Expected Result:** System rejects future incident dates with `HTTP 400 Bad Request`.
- **Actual Result:** Claim is accepted and created with `SUBMITTED` status (`HTTP 201`).
- **Recommended Fix:** Validate `incidentDate <= today` on both client form (`max` attribute) and `POST /api/claims`.

---

### KAN-5 — Invalid Phone Number Format Accepted During Registration
- **Module:** User Management (`POST /api/register`)
- **Severity / Priority:** Medium / Medium
- **Status:** To Do
- **Business Impact:** Non-numeric or malformed phone numbers are persisted in the `customers` table.
- **Steps to Reproduce:**
  1. Open **New Customer Registration**.
  2. Enter valid Full Name, unique Email, and Password (`>= 6` chars).
  3. Enter `"abc"` or `"12"` in **Phone Number** and click **Create Account**.
- **Expected Result:** System validates phone format (e.g., 10–15 digits) and rejects invalid input.
- **Actual Result:** Account is created (`HTTP 201`) and stores the invalid phone string.
- **Recommended Fix:** Enforce regex validation on `phone` when provided (`^\+?[0-9]{10,15}$`).

---

### KAN-6 — Decimal Age Values Accepted in Premium Calculator
- **Module:** Premium Calculation (`POST /api/premium/calculate`)
- **Severity / Priority:** Low / Medium
- **Status:** To Do
- **Business Impact:** Fractional ages (e.g., `30.5`) bypass integer age expectations.
- **Steps to Reproduce:**
  1. Send `POST /api/premium/calculate` with `age: 30.5`.
- **Expected Result:** Age is validated as a whole integer between `18` and `100`.
- **Actual Result:** Decimal age `30.5` is accepted and returns `HTTP 200` with a calculated premium.
- **Recommended Fix:** Add `Number.isInteger(age)` check in `calculatePremiumDetails()`.

---

## 4. QA Sign-Off & Release Readiness

- **Core Business Workflows:** Pass (50/50 automated API/DB checks in `Manual-Testing/Execution-Results.csv`).
- **Release Recommendation:** **Conditional Pass** — Core policy purchase, premium calculation, claims, document upload, payments/refunds, and admin review work as expected; recommend resolving **KAN-4** (future incident date validation) prior to production release.
- **Supporting Evidence:**
  - Jira Dashboard PDF & Screenshots: `Jira-Bug-Reports/Bug-Evidence/`
  - Application Screenshots: `Screenshots/customer-portal-policies.png`, `Screenshots/admin-dashboard-claims.png`
