# BogoLiv Multi-Merchant Campaign Agent

**Event:** GDG Peshawar BuildSprint 2026  
**Category:** Category 2 — Merchant Growth  
**Participant:** Muhammad Arqam (Solo)  
**Live App URL:** https://bogoliv-merchant-agent-485505789690.asia-south1.run.app  
**Google Cloud Project ID:** `gdp-event-jelpmv` (`asia-south1`)  

---

## Overview
The **BogoLiv Multi-Merchant Campaign Agent** is an interactive AI campaign planning and guardrail verification tool built for local multi-merchant promotions. Using linked synthetic datasets across **Hayatabad Grill** (Restaurant), **Aura Studio** (Salon), and **Khyber Looms** (Clothing), the agent compares targeted recovery campaigns (**Option A**) against blanket discounting (**Option B**), enforces per-merchant PKR budget and margin guardrails, and pauses at a **Human-in-the-Loop (HITL) Launch Approval Gate** before any vouchers are dispatched.

## Key Features
- **Agent Workspace:** 5-step execution log, merchant guardrail checks (3/3 Safe), and KPI summaries (Subsidy, Projected Net Profit, Blended Post-Discount Margin).
- **Option A vs. B Comparison:** Contrasts targeted recovery against a blanket 30% discount blast to avoid budget overruns and margin erosion.
- **Merchant Refusal & Budget Cut Simulation:** Stress-tests the campaign when total budget drops from **PKR 50,000** to **PKR 40,000** and Aura Studio caps discounts at **15%**.
- **Human-in-the-Loop Approval Gate:** Pauses execution for operator review with optional notes and **Approve & Launch** / **Reject Campaign** actions.
- **Markdown Test Export:** Exports timestamped baseline and stress-test results directly to `.md`.

## Tech Stack & Configuration
- **Frontend:** React 19, Vite 8, Tailwind CSS 4, TypeScript
- **Backend:** Express, TypeScript (`tsx`)
- **AI / Cloud:** Google Cloud Run (`asia-south1`), Vertex AI / Enterprise mode (`gemini-helium`) with deterministic fallback
- **Environment Variables:**
  - `GOOGLE_GENAI_USE_ENTERPRISE=1`
  - `GOOGLE_CLOUD_PROJECT=gdp-event-jelpmv`
  - `GOOGLE_CLOUD_LOCATION=global`

> *No API keys or secrets are stored in this repository. All merchant data is synthetic.*

## Test Scenario Results (Including Failures)

### 1. Baseline Campaign (PKR 50,000 Budget / Aura Studio Max 20%)
- **Recommended (Option A):** **PKR 47,445** subsidy (95% of PKR 50,000 cap), **45/45** accounts funded
- **Projected Net Profit:** **PKR 93,073** (1.96x profit-to-subsidy ROI; +PKR 41,641 vs. Option B)
- **Blended Post-Discount Margin:** **33.5%** (+14.7 pp higher than Option B's 18.9%)
- **Guardrails:** **3 / 3 Safe** (Hayatabad Grill, Aura Studio, and Khyber Looms within caps and margin floors)
- **Approval Gate:** Paused awaiting human operator decision

### 2. Rejected Alternative (Option B — Blanket 30% Discount Blast)
- **Outcome:** Rejected due to margin erosion (**18.9%** blended post-discount margin) and a **PKR 66,994** budget overrun.

### 3. Stress Test (Merchant Refusal & Budget Cut)
- **Scenario:** Total budget cut from **PKR 50,000** to **PKR 40,000** with Aura Studio capping discounts at **15%**.
- **Outcome:** Dynamically recalculated allocations to enforce the tighter cap and discount ceiling while keeping execution paused for human approval.
- Baseline export included in this repository (`bogoliv-campaign-agent-baseline-results.md`).

### 4. Build & Deployment Failures Fixed
- **Cloud Build `npm ERESOLVE` conflict:** `vite@^8.3.0` required `esbuild@^0.27.0 || ^0.28.0`, while `package.json` had `esbuild@^0.25.0`. Updated `esbuild` to `^0.28.0`.
- **Production Start Script:** Moved `tsx` into `dependencies` and updated `"start"` to `"NODE_ENV=production tsx server.ts"` so Cloud Run runs the TypeScript server cleanly.
- **Model Configuration:** Configured Vertex AI Enterprise environment variables targeting `gemini-helium` with a local deterministic fallback engine so the live app stays responsive.

## Run Locally
```bash
npm install
npm run build
npm start
