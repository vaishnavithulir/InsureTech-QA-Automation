# InsureTech Demo Application

Local **Insurance Policy & Claims Management** web application and REST API built for the **InsureTech QA Automation Project Handbook** (Manual Testing, Postman API Testing, Selenium WebDriver UI Automation, and SQL Validation).

## Quick Start

```bash
cd "e:\QA project\insuretech-app"
npm start
```

Open **http://127.0.0.1:3000** in your browser.

To reset and re-seed the SQLite database (`data/insuretech.db`):

```bash
npm run reset-db
```

## Seeded Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Customer | `test@example.com` | `TestPassword123` |
| Admin | `admin@insuretech.local` | `Admin@123` |

The demo customer starts with:
- 1 `ACTIVE` policy (`INS-2026-1001`)
- 1 `EXPIRED` policy (`INS-2024-0888`)
- 1 `APPROVED` claim (`CLM-2026-5001`)
- Sample `SUCCESS` and `FAILED` payments

## Core API Endpoints

- `POST /api/register` — Register a new customer (`409` on duplicate email)
- `POST /api/login` — Authenticate and receive Bearer token (`401` on invalid credentials)
- `POST /api/logout` — Revoke current Bearer token
- `GET /api/policies` & `GET /api/policies/:id` — View available policy catalog
- `POST /api/premium/calculate` — Calculate premium by age, duration, coverage, and risk factor
- `POST /api/policies/purchase` — Purchase policy (supports `simulateFailure: true` for payment retry testing)
- `GET /api/my-policies` — View customer's purchased policies
- `POST /api/claims` & `GET /api/claims` & `GET /api/claims/:id` — Submit/track claims (`400` on expired policy, `409` on duplicate claim)
- `POST /api/claims/:id/documents` — Upload claim document (`multipart/form-data` or base64 JSON)
- `GET /api/payments/:id`, `POST /api/payments/:id/retry`, `POST /api/payments/:id/refund` — Payment status, retry, and refund
- `GET /api/admin/overview`, `GET/POST/PATCH /api/admin/policies`, `GET /api/admin/claims`, `PATCH /api/admin/claims/:id/review` — Admin-only endpoints (`403` for customers)

## Database Tables (`data/insuretech.db`)

- `customers`
- `policy_catalog`
- `policies`
- `claims`
- `claim_documents`
- `payments`
