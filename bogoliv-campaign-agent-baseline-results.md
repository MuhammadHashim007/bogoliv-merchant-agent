# BogoLiv Merchant Campaign Agent — Test Results

> **Event:** GDG Peshawar BuildSprint 2026 (Category 2: Merchant Growth)  
> **Active Scenario:** Baseline Campaign (PKR 50,000 / Salon Max 20%)  
> **Run Timestamp:** 2026-12-27T18:08:36.675Z  
> **Reasoning Engine:** `deterministic-fallback` (`deterministic-rules-v1`)  
> **Human-in-the-Loop Decision:** **AWAITING_APPROVAL**

## 1. Executive Summary

BogoLiv Campaign Agent recommends Option A (PKR 47,445 funded subsidy across 45/45 customers) and rejects Option B (Blanket 30% Discount Blast). Option A generates PKR 93,073 in projected net profit (+PKR 41,541 vs. Option B) at a blended 33.5% post-discount margin (+14.7 pp higher than Option B's 18.9%), while eliminating PKR 66,994 in budget overruns. All 3 merchants operate inside their exact PKR budget shares, discount ceilings, and margin floors with full segment coverage across 45 accounts. Execution is paused at Step 5 awaiting human-in-the-loop merchant operations approval before dispatching vouchers.

## 2. Linked Synthetic Dataset Segmentation

| Customer Segment | Accounts | 90-Day Spend (PKR) | Avg AOV (PKR) | Avg Orders (90d) | Avg Recency (Days) | Coupon Rate |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| VIP Repeaters | 15 | PKR 481,700 | PKR 5,497 | 5.87 | 12.33 | 17.7% |
| At-Risk Lapse | 15 | PKR 224,200 | PKR 4,773 | 3.13 | 47.47 | 26.5% |
| Deal Hunters | 15 | PKR 205,100 | PKR 3,863 | 3.53 | 22.73 | 89.5% |

## 3. Campaign Option A vs. Option B (Explicit PKR & Margin Math)

| Metric | Option A (Targeted + Margin-Safe) | Option B (Blanket 30% Blast) |
| :--- | ---: | ---: |
| Status | **RECOMMENDED** | **REJECTED** |
| Total Budget Cap | PKR 50,000 | PKR 50,000 |
| Discount Subsidy Cost | PKR 47,445 | PKR 116,994 |
| Budget Variance | +PKR 2,555 | -PKR 66,994 |
| Projected Gross Sales | PKR 325,045 | PKR 389,980 |
| Projected Net Revenue | PKR 277,600 | PKR 272,986 |
| Projected Net Profit | **PKR 93,073** | PKR 51,532 |
| Blended Post-Discount Margin | **33.5%** | 18.9% |
| Profit-to-Subsidy ROI | 1.96x | 0.44x |
| All Merchant Limits Respected | Yes (3/3) | No (0/3) |

### Why Option B Is Rejected

- Violates minimum margin floor on all 3 merchants: Hayatabad Grill (15.7% < 18%), Aura Studio (22.9% < 25%), and Khyber Looms (18.6% < 20%).
- Breaches merchant max_discount_pct caps on Hayatabad Grill (30% > 25%) and Aura Studio (30% > 20%).
- Blows past total campaign budget of PKR 50,000 with PKR 116,994 in subsidy liability (PKR 66,994 overrun).
- Cannibalizes full-price VIP Repeaters by spending PKR 43,923 subsidizing shoppers who already buy 80%+ orders at full price, while over-funding Deal Hunters.

### Per-Merchant Guardrail Compliance (Option A)

| Merchant | Category | Subsidy / Share (PKR) | Max Applied / Cap | Post-Discount Margin vs. Min | Funded Accounts | Projected Net Profit | Guardrail Status |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| Hayatabad Grill | Restaurant | PKR 18,171 / PKR 20,000 | 22% / 25% | 30.6% vs 18% (+12.6 pp) | 15/15 | PKR 31,353 | PASS |
| Aura Studio | Salon | PKR 14,665 / PKR 15,000 | 20% / 20% | 37.3% vs 25% (+12.3 pp) | 15/15 | PKR 33,862 | PASS |
| Khyber Looms | Clothing | PKR 14,609 / PKR 15,000 | 22% / 30% | 33.1% vs 20% (+13.1 pp) | 15/15 | PKR 27,858 | PASS |

## 4. Multi-Step Agent Execution Log

### Step 1: Query Linked Datasets & Segment Customers (COMPLETED)
- **Reason:** Joined embedded merchants (3 records) with customers_sales (45 records via merchant_id) and partitioned shoppers into 3 behavioral segments using recency, order frequency, and coupon dependency.
- VIP Repeaters (15 accounts): Avg 5.87 orders/90d, 12.33d recency, 17.7% coupon rate — total 90d spend PKR 481,700.
- At-Risk Lapse (15 accounts): Dormant avg 47.47 days after 3.13 prior orders — total 90d spend PKR 224,200.
- Deal Hunters (15 accounts): High 89.5% coupon dependency with <=1 full-price order — total 90d spend PKR 205,100.

### Step 2: Compare Option A vs. Option B (PKR & Margin Math) (COMPLETED)
- **Reason:** Modeled net contribution margin [(g - d) / (1 - d)] and PKR subsidy cost across both strategies. Rejected Option B (blanket 30% blast) due to universal margin-floor violations, max discount breaches, and budget overrun.
- Option A (Recommended): PKR 325,045 gross sales, PKR 47,445 subsidy cost, PKR 93,073 net profit, 33.5% blended margin (1.96x profit-to-subsidy ROI).
- Option B (Rejected): PKR 389,980 gross sales, PKR 116,994 subsidy cost (PKR 66,994 over budget), PKR 51,532 net profit, 18.9% blended margin.
- Violates minimum margin floor on all 3 merchants: Hayatabad Grill (15.7% < 18%), Aura Studio (22.9% < 25%), and Khyber Looms (18.6% < 20%).
- Breaches merchant max_discount_pct caps on Hayatabad Grill (30% > 25%) and Aura Studio (30% > 20%).
- Blows past total campaign budget of PKR 50,000 with PKR 116,994 in subsidy liability (PKR 66,994 overrun).
- Cannibalizes full-price VIP Repeaters by spending PKR 43,923 subsidizing shoppers who already buy 80%+ orders at full price, while over-funding Deal Hunters.

### Step 3: Enforce Merchant Limits (Budget, Max Discount %, Min Margin %) (COMPLETED)
- **Reason:** Verified all 3 merchants satisfy share budget caps, max_discount_pct limits, and min_margin_pct floors with positive margin buffers.
- Hayatabad Grill (Restaurant): Subsidy PKR 18,171 / PKR 20,000 cap · Max applied 22% / 25% cap · Post-discount margin 30.6% vs 18% min (+12.6 pp buffer).
- Aura Studio (Salon): Subsidy PKR 14,665 / PKR 15,000 cap · Max applied 20% / 20% cap · Post-discount margin 37.3% vs 25% min (+12.3 pp buffer).
- Khyber Looms (Clothing): Subsidy PKR 14,609 / PKR 15,000 cap · Max applied 22% / 30% cap · Post-discount margin 33.1% vs 20% min (+13.1 pp buffer).
- Zero segment compromises required under baseline PKR 50,000 budget.

### Step 4: Synthesize Merchant Growth Plan & Rationale (COMPLETED)
- **Reason:** Compiled audit-ready campaign allocation brief, merchant-specific offer rules, and explicit PKR/margin proofs via server-side reasoning layer.
- BogoLiv Campaign Agent recommends Option A (PKR 47,445 funded subsidy across 45/45 customers) and rejects Option B (Blanket 30% Discount Blast). Option A generates PKR 93,073 in projected net profit (+PKR 41,541 vs. Option B) at a blended 33.5% post-discount margin (+14.7 pp higher than Option B's 18.9%), while eliminating PKR 66,994 in budget overruns. All 3 merchants operate inside their exact PKR budget shares, discount ceilings, and margin floors with full segment coverage across 45 accounts. Execution is paused at Step 5 awaiting human-in-the-loop merchant operations approval before dispatching vouchers.
- Engine: Deterministic fallback active (local preview without GOOGLE_GENAI_USE_ENTERPRISE=1 and GOOGLE_CLOUD_PROJECT). Ready for Vertex AI Enterprise ADC on Cloud Run.

### Step 5: Human-in-the-Loop Approval Gate (PAUSED)
- **Reason:** Agent execution intentionally paused prior to voucher dispatch. Merchant Operations Lead must review PKR allocations, margin buffers, and any compromises before approving or rejecting launch.
- Pending authorization to allocate PKR 47,445 across Hayatabad Grill, Aura Studio, and Khyber Looms.
- Select "Approve & Launch Campaign" to release targeted vouchers or "Reject Campaign" to halt dispatch.

---
_Generated by BogoLiv Merchant Campaign Agent — GDG Peshawar BuildSprint 2026_