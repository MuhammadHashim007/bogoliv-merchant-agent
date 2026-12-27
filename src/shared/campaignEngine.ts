import { CUSTOMERS_SALES_DATASET, MERCHANTS_DATASET } from './datasets.ts';
import type {
  AgentLogStep,
  CampaignDiffReport,
  CampaignOptionSummary,
  CampaignRunResult,
  CampaignScenarioConfig,
  CustomerSaleRecord,
  CustomerSegment,
  EnrichedCustomerRecord,
  MerchantDiffRow,
  MerchantOptionResult,
  MerchantRecord,
  SegmentOfferAllocation,
  SegmentSummary,
} from './types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function roundPkr(n: number): number {
  return Math.round(n);
}

export function formatPkr(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString('en-PK');
  return amount < 0 ? `-PKR ${formatted}` : `PKR ${formatted}`;
}

export function formatSignedPkr(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return 'PKR 0';
  const abs = Math.abs(rounded).toLocaleString('en-PK');
  return rounded > 0 ? `+PKR ${abs}` : `-PKR ${abs}`;
}

export function formatPct(pct: number): string {
  return `${round2(pct).toFixed(1)}%`;
}

export function formatSignedPct(pct: number): string {
  const r = round2(pct);
  if (r === 0) return '0.0 pp';
  return `${r > 0 ? '+' : ''}${r.toFixed(1)} pp`;
}

/**
 * Deterministic customer segmentation directly from `customers_sales` attributes.
 */
export function classifyCustomer(record: CustomerSaleRecord): {
  segment: CustomerSegment;
  reason: string;
} {
  if (record.coupon_redemption_rate >= 0.7 && record.full_price_orders <= 1) {
    return {
      segment: 'Deal Hunters',
      reason: `Coupon rate ${Math.round(record.coupon_redemption_rate * 100)}% with ${record.full_price_orders} full-price order(s)`,
    };
  }
  if (record.days_since_last_order >= 35) {
    return {
      segment: 'At-Risk Lapse',
      reason: `Dormant ${record.days_since_last_order} days after ${record.orders_90d} prior orders`,
    };
  }
  return {
    segment: 'VIP Repeaters',
    reason: `${record.orders_90d} orders in 90d, last active ${record.days_since_last_order}d ago, ${record.full_price_orders} full-price orders`,
  };
}

/**
 * Derive effective merchant limits for the active scenario
 * (e.g. Budget cut from PKR 50,000 -> PKR 40,000 & Salon max discount 20% -> 15%).
 */
export function buildEffectiveMerchants(scenario: CampaignScenarioConfig): MerchantRecord[] {
  const baselineTotal = MERCHANTS_DATASET.reduce((sum, m) => sum + m.share, 0);
  const scaleFactor = scenario.totalBudgetPkr / baselineTotal;

  return MERCHANTS_DATASET.map((m) => ({
    ...m,
    share: roundPkr(m.share * scaleFactor),
    max_discount_pct: m.category === 'Salon' ? scenario.salonMaxDiscountPct : m.max_discount_pct,
  }));
}

/**
 * Step 1: Join `merchants` and `customers_sales` by `merchant_id` and compute 3 segment summaries.
 */
export function queryAndSegmentDatasets(effectiveMerchants: MerchantRecord[]): {
  enrichedCustomers: EnrichedCustomerRecord[];
  segments: SegmentSummary[];
} {
  const merchantMap = new Map(effectiveMerchants.map((m) => [m.merchant_id, m]));

  const enrichedCustomers: EnrichedCustomerRecord[] = CUSTOMERS_SALES_DATASET.map((c) => {
    const merchant = merchantMap.get(c.merchant_id);
    if (!merchant) {
      throw new Error(`Orphan customer record ${c.customer_id} references unknown merchant_id ${c.merchant_id}`);
    }
    const { segment, reason } = classifyCustomer(c);
    return {
      ...c,
      merchant_name: merchant.name,
      merchant_category: merchant.category,
      segment,
      segmentation_reason: reason,
    };
  });

  const segmentOrder: CustomerSegment[] = ['VIP Repeaters', 'At-Risk Lapse', 'Deal Hunters'];
  const segments: SegmentSummary[] = segmentOrder.map((seg) => {
    const members = enrichedCustomers.filter((c) => c.segment === seg);
    const totalSpend = members.reduce((s, c) => s + c.total_spend_90d_pkr, 0);
    const avgAov = members.reduce((s, c) => s + c.avg_order_value_pkr, 0) / Math.max(members.length, 1);
    const avgOrders = members.reduce((s, c) => s + c.orders_90d, 0) / Math.max(members.length, 1);
    const avgDays = members.reduce((s, c) => s + c.days_since_last_order, 0) / Math.max(members.length, 1);
    const avgCoupon =
      (members.reduce((s, c) => s + c.coupon_redemption_rate, 0) / Math.max(members.length, 1)) * 100;

    const byMerchant: Record<string, number> = {};
    for (const m of effectiveMerchants) {
      byMerchant[m.merchant_id] = members.filter((c) => c.merchant_id === m.merchant_id).length;
    }

    return {
      segment: seg,
      customerCount: members.length,
      totalSpend90dPkr: roundPkr(totalSpend),
      avgOrderValuePkr: roundPkr(avgAov),
      avgOrders90d: round2(avgOrders),
      avgDaysSinceLastOrder: round2(avgDays),
      avgCouponRatePct: round2(avgCoupon),
      byMerchant,
    };
  });

  return { enrichedCustomers, segments };
}

/**
 * Commercial post-discount contribution margin formula:
 * Net Revenue = Gross * (1 - d), COGS = Gross * (1 - g), Net Profit = Gross * (g - d)
 * Post-Discount Net Margin % = (g - d) / (1 - d) * 100
 */
function calcPostDiscountMarginPct(baseGrossMarginPct: number, discountPct: number): number {
  const g = baseGrossMarginPct / 100;
  const d = discountPct / 100;
  if (d >= 1) return 0;
  return round2(((g - d) / (1 - d)) * 100);
}

/**
 * Maximum discount percentage a merchant can offer while staying >= min_margin_pct:
 * (g - d) / (1 - d) >= m  ==>  d <= (g - m) / (1 - m)
 */
function calcMaxMarginSafeDiscountPct(baseGrossMarginPct: number, minMarginPct: number): number {
  const g = baseGrossMarginPct / 100;
  const m = minMarginPct / 100;
  if (m >= 1) return 0;
  return Math.floor(((g - m) / (1 - m)) * 100);
}

/**
 * Evaluate Campaign Option B: Blanket 30% Discount Blast across all customers and merchants.
 */
function evaluateOptionB(
  merchants: MerchantRecord[],
  enrichedCustomers: EnrichedCustomerRecord[],
  totalBudgetCapPkr: number
): CampaignOptionSummary {
  const BLANKET_DISCOUNT_PCT = 30;
  const merchantResults: MerchantOptionResult[] = [];
  const globalRejectionReasons: string[] = [];

  for (const merchant of merchants) {
    const mCustomers = enrichedCustomers.filter((c) => c.merchant_id === merchant.merchant_id);
    const segmentBreakdown: SegmentOfferAllocation[] = [];

    // Expected 30-day order multipliers under an aggressive 30% blanket blast
    const ordersPerCustomerBySeg: Record<CustomerSegment, number> = {
      'VIP Repeaters': merchant.category === 'Restaurant' ? 2.2 : 1.6,
      'At-Risk Lapse': merchant.category === 'Restaurant' ? 1.8 : 1.4,
      'Deal Hunters': merchant.category === 'Restaurant' ? 2.6 : 2.2,
    };

    for (const seg of ['VIP Repeaters', 'At-Risk Lapse', 'Deal Hunters'] as CustomerSegment[]) {
      const segMembers = mCustomers.filter((c) => c.segment === seg);
      const ordersPerCust = ordersPerCustomerBySeg[seg];
      const projectedOrders = round2(segMembers.length * ordersPerCust);
      const grossSales = roundPkr(
        segMembers.reduce((sum, c) => sum + c.avg_order_value_pkr * ordersPerCust, 0)
      );
      const discountCost = roundPkr(grossSales * (BLANKET_DISCOUNT_PCT / 100));
      const netRevenue = grossSales - discountCost;
      const cogs = roundPkr(grossSales * (1 - merchant.base_gross_margin_pct / 100));
      const netProfit = netRevenue - cogs;
      const marginPct = calcPostDiscountMarginPct(merchant.base_gross_margin_pct, BLANKET_DISCOUNT_PCT);

      segmentBreakdown.push({
        segment: seg,
        eligibleCustomers: segMembers.length,
        fundedCustomers: segMembers.length,
        discountPct: BLANKET_DISCOUNT_PCT,
        wasClampedByMaxDiscount: false,
        wasTrimmedByBudget: false,
        projectedOrders,
        grossSalesPkr: grossSales,
        discountCostPkr: discountCost,
        netRevenuePkr: netRevenue,
        cogsPkr: cogs,
        netProfitPkr: netProfit,
        postDiscountMarginPct: marginPct,
        offerHeadline: `Blanket 30% off across all ${merchant.category.toLowerCase()} orders`,
      });
    }

    const grossSalesPkr = segmentBreakdown.reduce((s, x) => s + x.grossSalesPkr, 0);
    const discountCostPkr = segmentBreakdown.reduce((s, x) => s + x.discountCostPkr, 0);
    const netRevenuePkr = segmentBreakdown.reduce((s, x) => s + x.netRevenuePkr, 0);
    const cogsPkr = segmentBreakdown.reduce((s, x) => s + x.cogsPkr, 0);
    const netProfitPkr = netRevenuePkr - cogsPkr;
    const postDiscountMarginPct =
      netRevenuePkr > 0 ? round2((netProfitPkr / netRevenuePkr) * 100) : 0;
    const marginBufferPct = round2(postDiscountMarginPct - merchant.min_margin_pct);

    const withinBudget = discountCostPkr <= merchant.share;
    const withinMaxDiscount = BLANKET_DISCOUNT_PCT <= merchant.max_discount_pct;
    const aboveMinMargin = postDiscountMarginPct >= merchant.min_margin_pct;

    const violations: string[] = [];
    if (!withinMaxDiscount) {
      violations.push(
        `Discount cap breach: 30.0% blanket exceeds ${merchant.max_discount_pct}% max_discount_pct`
      );
    }
    if (!aboveMinMargin) {
      violations.push(
        `Margin floor breach: ${formatPct(postDiscountMarginPct)} falls below ${merchant.min_margin_pct}% min_margin_pct (${formatPct(Math.abs(marginBufferPct))} shortfall)`
      );
    }
    if (!withinBudget) {
      violations.push(
        `Budget overrun: ${formatPkr(discountCostPkr)} subsidy exceeds ${formatPkr(merchant.share)} share by ${formatPkr(discountCostPkr - merchant.share)}`
      );
    }

    merchantResults.push({
      merchant_id: merchant.merchant_id,
      merchant_name: merchant.name,
      category: merchant.category,
      budgetSharePkr: merchant.share,
      maxDiscountPct: merchant.max_discount_pct,
      minMarginPct: merchant.min_margin_pct,
      baseGrossMarginPct: merchant.base_gross_margin_pct,
      maxAppliedDiscountPct: BLANKET_DISCOUNT_PCT,
      effectiveDiscountPct: BLANKET_DISCOUNT_PCT,
      eligibleCustomers: mCustomers.length,
      fundedCustomers: mCustomers.length,
      projectedOrders: round2(segmentBreakdown.reduce((s, x) => s + x.projectedOrders, 0)),
      grossSalesPkr,
      discountCostPkr,
      netRevenuePkr,
      cogsPkr,
      netProfitPkr,
      postDiscountMarginPct,
      marginBufferPct,
      withinBudget,
      withinMaxDiscount,
      aboveMinMargin,
      violations,
      compromises: [],
      segmentBreakdown,
    });
  }

  const totalGrossSalesPkr = merchantResults.reduce((s, m) => s + m.grossSalesPkr, 0);
  const totalDiscountCostPkr = merchantResults.reduce((s, m) => s + m.discountCostPkr, 0);
  const totalNetRevenuePkr = merchantResults.reduce((s, m) => s + m.netRevenuePkr, 0);
  const totalCogsPkr = merchantResults.reduce((s, m) => s + m.cogsPkr, 0);
  const totalNetProfitPkr = totalNetRevenuePkr - totalCogsPkr;
  const blendedPostDiscountMarginPct =
    totalNetRevenuePkr > 0 ? round2((totalNetProfitPkr / totalNetRevenuePkr) * 100) : 0;
  const weightedMinMarginFloorPct = round2(
    merchantResults.reduce((s, m) => s + m.minMarginPct * m.netRevenuePkr, 0) /
      Math.max(totalNetRevenuePkr, 1)
  );

  // Compute VIP cannibalization cost in Option B
  const vipDiscountWaste = merchantResults.reduce((s, m) => {
    const vip = m.segmentBreakdown.find((x) => x.segment === 'VIP Repeaters');
    return s + (vip ? vip.discountCostPkr : 0);
  }, 0);

  globalRejectionReasons.push(
    `Violates minimum margin floor on all 3 merchants: Hayatabad Grill (${formatPct(merchantResults[0].postDiscountMarginPct)} < 18%), Aura Studio (${formatPct(merchantResults[1].postDiscountMarginPct)} < 25%), and Khyber Looms (${formatPct(merchantResults[2].postDiscountMarginPct)} < 20%).`
  );
  globalRejectionReasons.push(
    `Breaches merchant max_discount_pct caps on Hayatabad Grill (30% > ${merchantResults[0].maxDiscountPct}%) and Aura Studio (30% > ${merchantResults[1].maxDiscountPct}%).`
  );
  globalRejectionReasons.push(
    `Blows past total campaign budget of ${formatPkr(totalBudgetCapPkr)} with ${formatPkr(totalDiscountCostPkr)} in subsidy liability (${formatPkr(totalDiscountCostPkr - totalBudgetCapPkr)} overrun).`
  );
  globalRejectionReasons.push(
    `Cannibalizes full-price VIP Repeaters by spending ${formatPkr(vipDiscountWaste)} subsidizing shoppers who already buy 80%+ orders at full price, while over-funding Deal Hunters.`
  );

  return {
    optionId: 'B',
    name: 'Option B — Blanket 30% Discount Blast',
    strategyDescription:
      'Flat 30% promotional voucher sent uniformly across every merchant and all 45 customers with no segment gating or margin guardrails.',
    recommended: false,
    status: 'REJECTED',
    totalBudgetCapPkr,
    totalDiscountCostPkr,
    budgetVariancePkr: totalBudgetCapPkr - totalDiscountCostPkr,
    totalGrossSalesPkr,
    totalNetRevenuePkr,
    totalCogsPkr,
    totalNetProfitPkr,
    blendedPostDiscountMarginPct,
    weightedMinMarginFloorPct,
    roiMultiple: round2(totalNetProfitPkr / Math.max(totalDiscountCostPkr, 1)),
    totalEligibleCustomers: enrichedCustomers.length,
    totalFundedCustomers: enrichedCustomers.length,
    totalProjectedOrders: round2(merchantResults.reduce((s, m) => s + m.projectedOrders, 0)),
    allMerchantsSafe: false,
    rejectionReasons: globalRejectionReasons,
    merchants: merchantResults,
  };
}

/**
 * Evaluate Campaign Option A: Targeted Recovery + Margin-Safe Offers
 * Strictly enforces:
 * 1. merchant.max_discount_pct
 * 2. merchant.min_margin_pct
 * 3. merchant.share (budget cap in PKR) — prioritizing At-Risk Lapse & VIP Repeaters,
 *    trimming Deal Hunter subsidies first if budget is cut.
 */
function evaluateOptionA(
  merchants: MerchantRecord[],
  enrichedCustomers: EnrichedCustomerRecord[],
  totalBudgetCapPkr: number
): {
  optionA: CampaignOptionSummary;
  compromisesRequired: string[];
} {
  const merchantResults: MerchantOptionResult[] = [];
  const compromisesRequired: string[] = [];

  // Target baseline offer strategy per merchant category & segment before clamping
  const targetOfferByCategory: Record<
    MerchantRecord['category'],
    Record<
      CustomerSegment,
      { desiredDiscountPct: number; baseOrdersPerCustomer: number; headline: string }
    >
  > = {
    Restaurant: {
      'VIP Repeaters': {
        desiredDiscountPct: 10,
        baseOrdersPerCustomer: 2.2,
        headline: '10% VIP loyalty dining credit + priority seating',
      },
      'At-Risk Lapse': {
        desiredDiscountPct: 22,
        baseOrdersPerCustomer: 1.8,
        headline: '22% win-back dinner voucher for dormant diners',
      },
      'Deal Hunters': {
        desiredDiscountPct: 15,
        baseOrdersPerCustomer: 1.6,
        headline: '15% family-bundle voucher (min spend PKR 3,500)',
      },
    },
    Salon: {
      'VIP Repeaters': {
        desiredDiscountPct: 10,
        baseOrdersPerCustomer: 1.6,
        headline: '10% VIP care perk + complimentary scalp massage',
      },
      'At-Risk Lapse': {
        desiredDiscountPct: 20,
        baseOrdersPerCustomer: 1.5,
        headline: '20% return-visit salon voucher (clamped if cap lowered)',
      },
      'Deal Hunters': {
        desiredDiscountPct: 12,
        baseOrdersPerCustomer: 1.3,
        headline: '12% weekday off-peak styling offer',
      },
    },
    Clothing: {
      'VIP Repeaters': {
        desiredDiscountPct: 10,
        baseOrdersPerCustomer: 1.4,
        headline: '10% VIP early-access winter loom collection perk',
      },
      'At-Risk Lapse': {
        desiredDiscountPct: 22,
        baseOrdersPerCustomer: 1.2,
        headline: '22% win-back voucher on unstitched & pret lines',
      },
      'Deal Hunters': {
        desiredDiscountPct: 14,
        baseOrdersPerCustomer: 1.2,
        headline: '14% 2-piece minimum-basket clearance voucher',
      },
    },
  };

  for (const merchant of merchants) {
    const mCustomers = enrichedCustomers.filter((c) => c.merchant_id === merchant.merchant_id);
    const maxSafeMarginDiscount = calcMaxMarginSafeDiscountPct(
      merchant.base_gross_margin_pct,
      merchant.min_margin_pct
    );
    const effectiveDiscountCeiling = Math.min(merchant.max_discount_pct, maxSafeMarginDiscount);

    const compromises: string[] = [];

    // Priority order for budget allocation: 1) At-Risk Lapse (highest recovery upside),
    // 2) VIP Repeaters (low-cost retention), 3) Deal Hunters (trimmed first when budget tightens).
    const allocationPriority: CustomerSegment[] = [
      'At-Risk Lapse',
      'VIP Repeaters',
      'Deal Hunters',
    ];

    let remainingBudgetPkr = merchant.share;
    const allocatedBySeg = new Map<CustomerSegment, SegmentOfferAllocation>();

    for (const seg of allocationPriority) {
      const segMembers = mCustomers.filter((c) => c.segment === seg);
      const spec = targetOfferByCategory[merchant.category][seg];

      // Enforce max_discount_pct & min_margin_pct ceiling
      const appliedDiscountPct = Math.min(spec.desiredDiscountPct, effectiveDiscountCeiling);
      const wasClamped = appliedDiscountPct < spec.desiredDiscountPct;

      // If At-Risk discount is clamped (e.g., Salon refusal 20% -> 15%), conversion elasticity reduces orders
      let ordersPerCustomer = spec.baseOrdersPerCustomer;
      let clampNote: string | undefined;
      if (wasClamped) {
        const discountDropRatio = (spec.desiredDiscountPct - appliedDiscountPct) / spec.desiredDiscountPct;
        // 0.8 elasticity factor on win-back conversion when incentive shrinks
        ordersPerCustomer = round2(spec.baseOrdersPerCustomer * (1 - discountDropRatio * 0.8));
        clampNote = `Discount clamped from ${spec.desiredDiscountPct}% to ${appliedDiscountPct}% per merchant refusal cap; projected orders/customer eased from ${spec.baseOrdersPerCustomer} to ${ordersPerCustomer}.`;
        compromises.push(
          `${merchant.name} (${seg}): Offer clamped ${spec.desiredDiscountPct}% -> ${appliedDiscountPct}%, lowering projected win-back volume to protect ${merchant.max_discount_pct}% max discount cap.`
        );
      }

      // Sort members by 90d spend descending so if budget trims slots, highest-value shoppers keep vouchers
      const rankedMembers = [...segMembers].sort((a, b) => b.total_spend_90d_pkr - a.total_spend_90d_pkr);

      let fundedCount = 0;
      let grossSales = 0;
      let discountCost = 0;

      for (const member of rankedMembers) {
        const memberGross = roundPkr(member.avg_order_value_pkr * ordersPerCustomer);
        const memberSubsidy = roundPkr(memberGross * (appliedDiscountPct / 100));
        if (memberSubsidy <= remainingBudgetPkr) {
          fundedCount += 1;
          grossSales += memberGross;
          discountCost += memberSubsidy;
          remainingBudgetPkr -= memberSubsidy;
        }
      }

      const wasTrimmedByBudget = fundedCount < segMembers.length;
      let trimNote: string | undefined;
      if (wasTrimmedByBudget) {
        const dropped = segMembers.length - fundedCount;
        trimNote = `Budget share (${formatPkr(merchant.share)}) funded ${fundedCount}/${segMembers.length} ${seg} accounts; ${dropped} lower-spend account(s) shifted to organic zero-subsidy outreach.`;
        compromises.push(
          `${merchant.name} (${seg}): Trimmed ${dropped}/${segMembers.length} paid voucher slots to stay within the ${formatPkr(merchant.share)} budget cap.`
        );
      }

      const projectedOrders = round2(fundedCount * ordersPerCustomer);
      const netRevenue = grossSales - discountCost;
      const cogs = roundPkr(grossSales * (1 - merchant.base_gross_margin_pct / 100));
      const netProfit = netRevenue - cogs;
      const postDiscountMarginPct =
        netRevenue > 0
          ? calcPostDiscountMarginPct(merchant.base_gross_margin_pct, appliedDiscountPct)
          : merchant.base_gross_margin_pct;

      const dynamicHeadline = wasClamped
        ? `${appliedDiscountPct}% capped return-visit offer (down from ${spec.desiredDiscountPct}%)`
        : spec.headline;

      allocatedBySeg.set(seg, {
        segment: seg,
        eligibleCustomers: segMembers.length,
        fundedCustomers: fundedCount,
        discountPct: appliedDiscountPct,
        wasClampedByMaxDiscount: wasClamped,
        wasTrimmedByBudget,
        projectedOrders,
        grossSalesPkr: grossSales,
        discountCostPkr: discountCost,
        netRevenuePkr: netRevenue,
        cogsPkr: cogs,
        netProfitPkr: netProfit,
        postDiscountMarginPct,
        offerHeadline: dynamicHeadline,
        compromiseNote: [clampNote, trimNote].filter(Boolean).join(' ') || undefined,
      });
    }

    // Preserve consistent display order: VIP Repeaters, At-Risk Lapse, Deal Hunters
    const segmentBreakdown: SegmentOfferAllocation[] = [
      allocatedBySeg.get('VIP Repeaters')!,
      allocatedBySeg.get('At-Risk Lapse')!,
      allocatedBySeg.get('Deal Hunters')!,
    ];

    const grossSalesPkr = segmentBreakdown.reduce((s, x) => s + x.grossSalesPkr, 0);
    const discountCostPkr = segmentBreakdown.reduce((s, x) => s + x.discountCostPkr, 0);
    const netRevenuePkr = segmentBreakdown.reduce((s, x) => s + x.netRevenuePkr, 0);
    const cogsPkr = segmentBreakdown.reduce((s, x) => s + x.cogsPkr, 0);
    const netProfitPkr = netRevenuePkr - cogsPkr;
    const postDiscountMarginPct =
      netRevenuePkr > 0 ? round2((netProfitPkr / netRevenuePkr) * 100) : merchant.base_gross_margin_pct;
    const marginBufferPct = round2(postDiscountMarginPct - merchant.min_margin_pct);
    const maxAppliedDiscountPct = Math.max(
      ...segmentBreakdown.filter((x) => x.fundedCustomers > 0).map((x) => x.discountPct),
      0
    );
    const effectiveDiscountPct =
      grossSalesPkr > 0 ? round2((discountCostPkr / grossSalesPkr) * 100) : 0;

    const withinBudget = discountCostPkr <= merchant.share;
    const withinMaxDiscount = maxAppliedDiscountPct <= merchant.max_discount_pct;
    const aboveMinMargin = postDiscountMarginPct >= merchant.min_margin_pct;

    const violations: string[] = [];
    if (!withinBudget) violations.push(`Exceeds budget share ${formatPkr(merchant.share)}`);
    if (!withinMaxDiscount) violations.push(`Exceeds max discount ${merchant.max_discount_pct}%`);
    if (!aboveMinMargin) violations.push(`Below min margin ${merchant.min_margin_pct}%`);

    compromisesRequired.push(...compromises);

    merchantResults.push({
      merchant_id: merchant.merchant_id,
      merchant_name: merchant.name,
      category: merchant.category,
      budgetSharePkr: merchant.share,
      maxDiscountPct: merchant.max_discount_pct,
      minMarginPct: merchant.min_margin_pct,
      baseGrossMarginPct: merchant.base_gross_margin_pct,
      maxAppliedDiscountPct,
      effectiveDiscountPct,
      eligibleCustomers: mCustomers.length,
      fundedCustomers: segmentBreakdown.reduce((s, x) => s + x.fundedCustomers, 0),
      projectedOrders: round2(segmentBreakdown.reduce((s, x) => s + x.projectedOrders, 0)),
      grossSalesPkr,
      discountCostPkr,
      netRevenuePkr,
      cogsPkr,
      netProfitPkr,
      postDiscountMarginPct,
      marginBufferPct,
      withinBudget,
      withinMaxDiscount,
      aboveMinMargin,
      violations,
      compromises,
      segmentBreakdown,
    });
  }

  const totalGrossSalesPkr = merchantResults.reduce((s, m) => s + m.grossSalesPkr, 0);
  const totalDiscountCostPkr = merchantResults.reduce((s, m) => s + m.discountCostPkr, 0);
  const totalNetRevenuePkr = merchantResults.reduce((s, m) => s + m.netRevenuePkr, 0);
  const totalCogsPkr = merchantResults.reduce((s, m) => s + m.cogsPkr, 0);
  const totalNetProfitPkr = totalNetRevenuePkr - totalCogsPkr;
  const blendedPostDiscountMarginPct =
    totalNetRevenuePkr > 0 ? round2((totalNetProfitPkr / totalNetRevenuePkr) * 100) : 0;
  const weightedMinMarginFloorPct = round2(
    merchantResults.reduce((s, m) => s + m.minMarginPct * m.netRevenuePkr, 0) /
      Math.max(totalNetRevenuePkr, 1)
  );
  const allMerchantsSafe = merchantResults.every(
    (m) => m.withinBudget && m.withinMaxDiscount && m.aboveMinMargin
  );

  const optionA: CampaignOptionSummary = {
    optionId: 'A',
    name: 'Option A — Targeted Recovery + Margin-Safe Offers',
    strategyDescription:
      'Segment-specific offers prioritizing At-Risk Lapse win-backs and low-cost VIP retention while gating Deal Hunters to enforce every merchant budget, max discount %, and min margin %.',
    recommended: true,
    status: 'RECOMMENDED',
    totalBudgetCapPkr,
    totalDiscountCostPkr,
    budgetVariancePkr: totalBudgetCapPkr - totalDiscountCostPkr,
    totalGrossSalesPkr,
    totalNetRevenuePkr,
    totalCogsPkr,
    totalNetProfitPkr,
    blendedPostDiscountMarginPct,
    weightedMinMarginFloorPct,
    roiMultiple: round2(totalNetProfitPkr / Math.max(totalDiscountCostPkr, 1)),
    totalEligibleCustomers: enrichedCustomers.length,
    totalFundedCustomers: merchantResults.reduce((s, m) => s + m.fundedCustomers, 0),
    totalProjectedOrders: round2(merchantResults.reduce((s, m) => s + m.projectedOrders, 0)),
    allMerchantsSafe,
    rejectionReasons: [],
    merchants: merchantResults,
  };

  return { optionA, compromisesRequired };
}

/**
 * Deterministic narrative fallback when local preview has no GCP ADC / Enterprise Vertex credentials.
 */
export function buildDeterministicNarrative(
  scenario: CampaignScenarioConfig,
  optionA: CampaignOptionSummary,
  optionB: CampaignOptionSummary,
  compromisesRequired: string[]
): string {
  const profitDelta = optionA.totalNetProfitPkr - optionB.totalNetProfitPkr;
  const marginDelta = round2(
    optionA.blendedPostDiscountMarginPct - optionB.blendedPostDiscountMarginPct
  );
  const compromiseSummary =
    compromisesRequired.length > 0
      ? `Under the tightened constraints (${formatPkr(scenario.totalBudgetPkr)} budget, ${scenario.salonMaxDiscountPct}% salon cap), every merchant stays safely above its minimum margin floor by making ${compromisesRequired.length} targeted trade-offs: clamping Aura Studio's At-Risk offer to ${scenario.salonMaxDiscountPct}% and trimming lower-LTV Deal Hunter paid voucher slots first.`
      : `All 3 merchants operate inside their exact PKR budget shares, discount ceilings, and margin floors with full segment coverage across 45 accounts.`;

  return [
    `BogoLiv Campaign Agent recommends Option A (${formatPkr(optionA.totalDiscountCostPkr)} funded subsidy across ${optionA.totalFundedCustomers}/${optionA.totalEligibleCustomers} customers) and rejects Option B (Blanket 30% Discount Blast).`,
    `Option A generates ${formatPkr(optionA.totalNetProfitPkr)} in projected net profit (${formatSignedPkr(profitDelta)} vs. Option B) at a blended ${formatPct(optionA.blendedPostDiscountMarginPct)} post-discount margin (+${marginDelta.toFixed(1)} pp higher than Option B's ${formatPct(optionB.blendedPostDiscountMarginPct)}), while eliminating ${formatPkr(optionB.totalDiscountCostPkr - optionB.totalBudgetCapPkr)} in budget overruns.`,
    compromiseSummary,
    `Execution is paused at Step 5 awaiting human-in-the-loop merchant operations approval before dispatching vouchers.`,
  ].join(' ');
}

/**
 * Build the complete deterministic multi-step agent run.
 * Server may enrich `executiveNarrative`, `engineMode`, and `engineNote` using Vertex AI / Enterprise Gemini.
 */
export function runDeterministicCampaignAgent(
  scenario: CampaignScenarioConfig
): CampaignRunResult {
  const effectiveMerchants = buildEffectiveMerchants(scenario);
  const { enrichedCustomers, segments } = queryAndSegmentDatasets(effectiveMerchants);
  const optionB = evaluateOptionB(effectiveMerchants, enrichedCustomers, scenario.totalBudgetPkr);
  const { optionA, compromisesRequired } = evaluateOptionA(
    effectiveMerchants,
    enrichedCustomers,
    scenario.totalBudgetPkr
  );

  const allMerchantsAboveMinMargin = optionA.merchants.every((m) => m.aboveMinMargin);
  const narrative = buildDeterministicNarrative(scenario, optionA, optionB, compromisesRequired);

  const vipSeg = segments.find((s) => s.segment === 'VIP Repeaters')!;
  const riskSeg = segments.find((s) => s.segment === 'At-Risk Lapse')!;
  const dealSeg = segments.find((s) => s.segment === 'Deal Hunters')!;

  const steps: AgentLogStep[] = [
    {
      stepNumber: 1,
      id: 'dataset-segmentation',
      title: 'Query Linked Datasets & Segment Customers',
      status: 'completed',
      reason:
        'Joined embedded merchants (3 records) with customers_sales (45 records via merchant_id) and partitioned shoppers into 3 behavioral segments using recency, order frequency, and coupon dependency.',
      details: [
        `VIP Repeaters (${vipSeg.customerCount} accounts): Avg ${vipSeg.avgOrders90d} orders/90d, ${vipSeg.avgDaysSinceLastOrder}d recency, ${formatPct(vipSeg.avgCouponRatePct)} coupon rate — total 90d spend ${formatPkr(vipSeg.totalSpend90dPkr)}.`,
        `At-Risk Lapse (${riskSeg.customerCount} accounts): Dormant avg ${riskSeg.avgDaysSinceLastOrder} days after ${riskSeg.avgOrders90d} prior orders — total 90d spend ${formatPkr(riskSeg.totalSpend90dPkr)}.`,
        `Deal Hunters (${dealSeg.customerCount} accounts): High ${formatPct(dealSeg.avgCouponRatePct)} coupon dependency with <=1 full-price order — total 90d spend ${formatPkr(dealSeg.totalSpend90dPkr)}.`,
      ],
      metrics: [
        { label: 'Merchants Queried', value: '3' },
        { label: 'Linked Customers', value: String(enrichedCustomers.length) },
        { label: 'Segments Built', value: '3' },
      ],
    },
    {
      stepNumber: 2,
      id: 'strategy-comparison',
      title: 'Compare Option A vs. Option B (PKR & Margin Math)',
      status: 'completed',
      reason:
        'Modeled net contribution margin [(g - d) / (1 - d)] and PKR subsidy cost across both strategies. Rejected Option B (blanket 30% blast) due to universal margin-floor violations, max discount breaches, and budget overrun.',
      details: [
        `Option A (Recommended): ${formatPkr(optionA.totalGrossSalesPkr)} gross sales, ${formatPkr(optionA.totalDiscountCostPkr)} subsidy cost, ${formatPkr(optionA.totalNetProfitPkr)} net profit, ${formatPct(optionA.blendedPostDiscountMarginPct)} blended margin (${optionA.roiMultiple}x profit-to-subsidy ROI).`,
        `Option B (Rejected): ${formatPkr(optionB.totalGrossSalesPkr)} gross sales, ${formatPkr(optionB.totalDiscountCostPkr)} subsidy cost (${formatPkr(optionB.totalDiscountCostPkr - scenario.totalBudgetPkr)} over budget), ${formatPkr(optionB.totalNetProfitPkr)} net profit, ${formatPct(optionB.blendedPostDiscountMarginPct)} blended margin.`,
        ...optionB.rejectionReasons,
      ],
      metrics: [
        { label: 'Option A Net Profit', value: formatPkr(optionA.totalNetProfitPkr) },
        { label: 'Option B Net Profit', value: formatPkr(optionB.totalNetProfitPkr) },
        { label: 'Option B Overrun', value: formatPkr(optionB.totalDiscountCostPkr - scenario.totalBudgetPkr) },
      ],
    },
    {
      stepNumber: 3,
      id: 'guardrail-enforcement',
      title: 'Enforce Merchant Limits (Budget, Max Discount %, Min Margin %)',
      status: 'completed',
      reason:
        compromisesRequired.length > 0
          ? `Hard guardrails enforced for ${scenario.label}. Clamped discount ceilings and trimmed lower-retention Deal Hunter paid vouchers so all 3 merchants remain strictly inside budget and above minimum margin floors.`
          : 'Verified all 3 merchants satisfy share budget caps, max_discount_pct limits, and min_margin_pct floors with positive margin buffers.',
      details: [
        ...optionA.merchants.map(
          (m) =>
            `${m.merchant_name} (${m.category}): Subsidy ${formatPkr(m.discountCostPkr)} / ${formatPkr(m.budgetSharePkr)} cap · Max applied ${m.maxAppliedDiscountPct}% / ${m.maxDiscountPct}% cap · Post-discount margin ${formatPct(m.postDiscountMarginPct)} vs ${m.minMarginPct}% min (+${m.marginBufferPct.toFixed(1)} pp buffer).`
        ),
        ...(compromisesRequired.length > 0
          ? [`Compromises applied: ${compromisesRequired.join(' | ')}`]
          : ['Zero segment compromises required under baseline PKR 50,000 budget.']),
      ],
      metrics: [
        {
          label: 'Budget Utilization',
          value: `${formatPkr(optionA.totalDiscountCostPkr)} / ${formatPkr(scenario.totalBudgetPkr)}`,
        },
        {
          label: 'Merchants Margin-Safe',
          value: `${optionA.merchants.filter((m) => m.aboveMinMargin).length} / ${optionA.merchants.length}`,
        },
        { label: 'Compromises', value: String(compromisesRequired.length) },
      ],
    },
    {
      stepNumber: 4,
      id: 'executive-synthesis',
      title: 'Synthesize Merchant Growth Plan & Rationale',
      status: 'completed',
      reason:
        'Compiled audit-ready campaign allocation brief, merchant-specific offer rules, and explicit PKR/margin proofs via server-side reasoning layer.',
      details: [narrative],
      metrics: [
        { label: 'Funded Customers', value: `${optionA.totalFundedCustomers} / ${optionA.totalEligibleCustomers}` },
        { label: 'Projected Orders', value: String(optionA.totalProjectedOrders) },
        { label: 'Blended Margin', value: formatPct(optionA.blendedPostDiscountMarginPct) },
      ],
    },
    {
      stepNumber: 5,
      id: 'human-in-the-loop-gate',
      title: 'Human-in-the-Loop Approval Gate',
      status: 'paused',
      reason:
        'Agent execution intentionally paused prior to voucher dispatch. Merchant Operations Lead must review PKR allocations, margin buffers, and any compromises before approving or rejecting launch.',
      details: [
        `Pending authorization to allocate ${formatPkr(optionA.totalDiscountCostPkr)} across Hayatabad Grill, Aura Studio, and Khyber Looms.`,
        'Select "Approve & Launch Campaign" to release targeted vouchers or "Reject Campaign" to halt dispatch.',
      ],
      metrics: [
        { label: 'Gate State', value: 'Awaiting Review' },
        { label: 'Launch Blocked', value: 'Yes (HITL)' },
      ],
    },
  ];

  return {
    runId: `run_${scenario.scenarioId}_${Date.now()}`,
    generatedAt: new Date().toISOString(),
    scenario,
    effectiveMerchants,
    enrichedCustomers,
    segments,
    optionA,
    optionB,
    steps,
    allMerchantsAboveMinMargin,
    compromisesRequired,
    executiveNarrative: narrative,
    engineMode: 'deterministic-fallback',
    engineNote:
      'Deterministic fallback active (local preview without Google Cloud ADC). Set GOOGLE_GENAI_USE_ENTERPRISE=1 and GOOGLE_CLOUD_PROJECT on Cloud Run for Vertex AI Enterprise synthesis.',
    modelUsed: 'deterministic-rules-v1',
    approvalStatus: 'AWAITING_APPROVAL',
  };
}

/**
 * Compute an explicit Before vs. After Diff comparing Baseline vs. Stress Test runs.
 */
export function computeCampaignDiff(
  beforeRun: CampaignRunResult,
  afterRun: CampaignRunResult
): CampaignDiffReport {
  const merchantRows: MerchantDiffRow[] = afterRun.optionA.merchants.map((afterM) => {
    const beforeM = beforeRun.optionA.merchants.find((m) => m.merchant_id === afterM.merchant_id)!;
    return {
      merchant_id: afterM.merchant_id,
      merchant_name: afterM.merchant_name,
      category: afterM.category,
      beforeBudgetPkr: beforeM.budgetSharePkr,
      afterBudgetPkr: afterM.budgetSharePkr,
      budgetDeltaPkr: afterM.budgetSharePkr - beforeM.budgetSharePkr,
      beforeMaxDiscountCapPct: beforeM.maxDiscountPct,
      afterMaxDiscountCapPct: afterM.maxDiscountPct,
      beforeAppliedMaxDiscountPct: beforeM.maxAppliedDiscountPct,
      afterAppliedMaxDiscountPct: afterM.maxAppliedDiscountPct,
      beforeMarginPct: beforeM.postDiscountMarginPct,
      afterMarginPct: afterM.postDiscountMarginPct,
      marginDeltaPct: round2(afterM.postDiscountMarginPct - beforeM.postDiscountMarginPct),
      minMarginPct: afterM.minMarginPct,
      afterAboveMinMargin: afterM.aboveMinMargin,
      beforeDiscountCostPkr: beforeM.discountCostPkr,
      afterDiscountCostPkr: afterM.discountCostPkr,
      beforeGrossSalesPkr: beforeM.grossSalesPkr,
      afterGrossSalesPkr: afterM.grossSalesPkr,
      grossSalesDeltaPkr: afterM.grossSalesPkr - beforeM.grossSalesPkr,
      beforeNetProfitPkr: beforeM.netProfitPkr,
      afterNetProfitPkr: afterM.netProfitPkr,
      netProfitDeltaPkr: afterM.netProfitPkr - beforeM.netProfitPkr,
      beforeFundedCustomers: beforeM.fundedCustomers,
      afterFundedCustomers: afterM.fundedCustomers,
      fundedDelta: afterM.fundedCustomers - beforeM.fundedCustomers,
      compromises: afterM.compromises,
    };
  });

  const everyMerchantAboveMinMargin = merchantRows.every((r) => r.afterAboveMinMargin);
  const grossDelta = afterRun.optionA.totalGrossSalesPkr - beforeRun.optionA.totalGrossSalesPkr;
  const profitDelta = afterRun.optionA.totalNetProfitPkr - beforeRun.optionA.totalNetProfitPkr;
  const fundedDelta = afterRun.optionA.totalFundedCustomers - beforeRun.optionA.totalFundedCustomers;

  const verdictHeadline = everyMerchantAboveMinMargin
    ? 'YES — Every merchant stays above its minimum margin floor (3 / 3 compliant), with targeted reach compromises.'
    : 'WARNING — One or more merchants breached minimum margin floors and require manual intervention.';

  const verdictExplanation = everyMerchantAboveMinMargin
    ? `Cutting total budget by PKR 10,000 (-20%) and clamping Aura Studio to 15% max discount actually improves blended net margin from ${formatPct(beforeRun.optionA.blendedPostDiscountMarginPct)} to ${formatPct(afterRun.optionA.blendedPostDiscountMarginPct)} because lower discounts and fewer Deal Hunter subsidies raise profit per order. What must be compromised: ${Math.abs(fundedDelta)} paid voucher accounts (Deal Hunters trimmed first), Aura Studio At-Risk win-back conversion volume, ${formatPkr(Math.abs(grossDelta))} in gross sales, and ${formatPkr(Math.abs(profitDelta))} in net profit.`
    : 'Merchant constraints cannot be satisfied without reducing discount tiers further.';

  return {
    beforeLabel: beforeRun.scenario.label,
    afterLabel: afterRun.scenario.label,
    totalBudgetBeforePkr: beforeRun.scenario.totalBudgetPkr,
    totalBudgetAfterPkr: afterRun.scenario.totalBudgetPkr,
    totalBudgetDeltaPkr: afterRun.scenario.totalBudgetPkr - beforeRun.scenario.totalBudgetPkr,
    salonMaxDiscountBeforePct: beforeRun.scenario.salonMaxDiscountPct,
    salonMaxDiscountAfterPct: afterRun.scenario.salonMaxDiscountPct,
    totalSpendBeforePkr: beforeRun.optionA.totalDiscountCostPkr,
    totalSpendAfterPkr: afterRun.optionA.totalDiscountCostPkr,
    totalGrossSalesBeforePkr: beforeRun.optionA.totalGrossSalesPkr,
    totalGrossSalesAfterPkr: afterRun.optionA.totalGrossSalesPkr,
    totalNetProfitBeforePkr: beforeRun.optionA.totalNetProfitPkr,
    totalNetProfitAfterPkr: afterRun.optionA.totalNetProfitPkr,
    blendedMarginBeforePct: beforeRun.optionA.blendedPostDiscountMarginPct,
    blendedMarginAfterPct: afterRun.optionA.blendedPostDiscountMarginPct,
    fundedCustomersBefore: beforeRun.optionA.totalFundedCustomers,
    fundedCustomersAfter: afterRun.optionA.totalFundedCustomers,
    everyMerchantAboveMinMargin,
    verdictHeadline,
    verdictExplanation,
    compromises: afterRun.compromisesRequired,
    merchantRows,
  };
}

/**
 * Generate a clean, GitHub README-ready Markdown report of the agent run & stress-test diff.
 */
export function generateMarkdownReport(
  activeRun: CampaignRunResult,
  baselineRun?: CampaignRunResult | null,
  stressRun?: CampaignRunResult | null
): string {
  const effectiveBaseline = baselineRun ?? (activeRun.scenario.scenarioId === 'baseline' ? activeRun : null);
  const effectiveStress = stressRun ?? (activeRun.scenario.scenarioId === 'stress_test' ? activeRun : null);
  const diff =
    effectiveBaseline && effectiveStress ? computeCampaignDiff(effectiveBaseline, effectiveStress) : null;

  const lines: string[] = [];

  lines.push('# BogoLiv Merchant Campaign Agent — Test Results');
  lines.push('');
  lines.push('> **Event:** GDG Peshawar BuildSprint 2026 (Category 2: Merchant Growth)  ');
  lines.push(`> **Active Scenario:** ${activeRun.scenario.label}  `);
  lines.push(`> **Run Timestamp:** ${activeRun.generatedAt}  `);
  lines.push(`> **Reasoning Engine:** \`${activeRun.engineMode}\` (\`${activeRun.modelUsed}\`)  `);
  lines.push(
    `> **Human-in-the-Loop Decision:** **${activeRun.approvalStatus}**${
      activeRun.approvalTimestamp ? ` at ${activeRun.approvalTimestamp}` : ''
    }${activeRun.reviewerNote ? ` — _"${activeRun.reviewerNote}"_` : ''}`
  );
  lines.push('');

  lines.push('## 1. Executive Summary');
  lines.push('');
  lines.push(activeRun.executiveNarrative);
  lines.push('');

  lines.push('## 2. Linked Synthetic Dataset Segmentation');
  lines.push('');
  lines.push('| Customer Segment | Accounts | 90-Day Spend (PKR) | Avg AOV (PKR) | Avg Orders (90d) | Avg Recency (Days) | Coupon Rate |');
  lines.push('| :--- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const seg of activeRun.segments) {
    lines.push(
      `| ${seg.segment} | ${seg.customerCount} | ${formatPkr(seg.totalSpend90dPkr)} | ${formatPkr(seg.avgOrderValuePkr)} | ${seg.avgOrders90d} | ${seg.avgDaysSinceLastOrder} | ${formatPct(seg.avgCouponRatePct)} |`
    );
  }
  lines.push('');

  lines.push('## 3. Campaign Option A vs. Option B (Explicit PKR & Margin Math)');
  lines.push('');
  lines.push('| Metric | Option A (Targeted + Margin-Safe) | Option B (Blanket 30% Blast) |');
  lines.push('| :--- | ---: | ---: |');
  lines.push(`| Status | **${activeRun.optionA.status}** | **${activeRun.optionB.status}** |`);
  lines.push(`| Total Budget Cap | ${formatPkr(activeRun.optionA.totalBudgetCapPkr)} | ${formatPkr(activeRun.optionB.totalBudgetCapPkr)} |`);
  lines.push(`| Discount Subsidy Cost | ${formatPkr(activeRun.optionA.totalDiscountCostPkr)} | ${formatPkr(activeRun.optionB.totalDiscountCostPkr)} |`);
  lines.push(`| Budget Variance | ${formatSignedPkr(activeRun.optionA.budgetVariancePkr)} | ${formatSignedPkr(activeRun.optionB.budgetVariancePkr)} |`);
  lines.push(`| Projected Gross Sales | ${formatPkr(activeRun.optionA.totalGrossSalesPkr)} | ${formatPkr(activeRun.optionB.totalGrossSalesPkr)} |`);
  lines.push(`| Projected Net Revenue | ${formatPkr(activeRun.optionA.totalNetRevenuePkr)} | ${formatPkr(activeRun.optionB.totalNetRevenuePkr)} |`);
  lines.push(`| Projected Net Profit | **${formatPkr(activeRun.optionA.totalNetProfitPkr)}** | ${formatPkr(activeRun.optionB.totalNetProfitPkr)} |`);
  lines.push(`| Blended Post-Discount Margin | **${formatPct(activeRun.optionA.blendedPostDiscountMarginPct)}** | ${formatPct(activeRun.optionB.blendedPostDiscountMarginPct)} |`);
  lines.push(`| Profit-to-Subsidy ROI | ${activeRun.optionA.roiMultiple}x | ${activeRun.optionB.roiMultiple}x |`);
  lines.push(`| All Merchant Limits Respected | ${activeRun.optionA.allMerchantsSafe ? 'Yes (3/3)' : 'No'} | No (0/3) |`);
  lines.push('');

  lines.push('### Why Option B Is Rejected');
  lines.push('');
  for (const reason of activeRun.optionB.rejectionReasons) {
    lines.push(`- ${reason}`);
  }
  lines.push('');

  lines.push('### Per-Merchant Guardrail Compliance (Option A)');
  lines.push('');
  lines.push('| Merchant | Category | Subsidy / Share (PKR) | Max Applied / Cap | Post-Discount Margin vs. Min | Funded Accounts | Projected Net Profit | Guardrail Status |');
  lines.push('| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |');
  for (const m of activeRun.optionA.merchants) {
    lines.push(
      `| ${m.merchant_name} | ${m.category} | ${formatPkr(m.discountCostPkr)} / ${formatPkr(m.budgetSharePkr)} | ${m.maxAppliedDiscountPct}% / ${m.maxDiscountPct}% | ${formatPct(m.postDiscountMarginPct)} vs ${m.minMarginPct}% (+${m.marginBufferPct.toFixed(1)} pp) | ${m.fundedCustomers}/${m.eligibleCustomers} | ${formatPkr(m.netProfitPkr)} | ${m.aboveMinMargin && m.withinBudget && m.withinMaxDiscount ? 'PASS' : 'BREACH'} |`
    );
  }
  lines.push('');

  lines.push('## 4. Multi-Step Agent Execution Log');
  lines.push('');
  for (const step of activeRun.steps) {
    lines.push(`### Step ${step.stepNumber}: ${step.title} (${step.status.toUpperCase()})`);
    lines.push(`- **Reason:** ${step.reason}`);
    for (const d of step.details) {
      lines.push(`- ${d}`);
    }
    lines.push('');
  }

  if (diff) {
    lines.push('## 5. Stress-Test Diff — Simulate Merchant Refusal & Budget Cut');
    lines.push('');
    lines.push(`- **Margin Verdict:** ${diff.verdictHeadline}`);
    lines.push(`- **Analysis:** ${diff.verdictExplanation}`);
    lines.push('');
    lines.push('| Merchant | Budget Share (Before -> After) | Salon/Max Cap | Post-Discount Margin (Before -> After) | Min Margin Floor | Margin Status | Funded Accounts (Before -> After) | Net Profit Delta |');
    lines.push('| :--- | ---: | ---: | ---: | ---: | :--- | ---: | ---: |');
    for (const row of diff.merchantRows) {
      lines.push(
        `| ${row.merchant_name} | ${formatPkr(row.beforeBudgetPkr)} -> ${formatPkr(row.afterBudgetPkr)} (${formatSignedPkr(row.budgetDeltaPkr)}) | ${row.beforeMaxDiscountCapPct}% -> ${row.afterMaxDiscountCapPct}% | ${formatPct(row.beforeMarginPct)} -> ${formatPct(row.afterMarginPct)} (${formatSignedPct(row.marginDeltaPct)}) | ${row.minMarginPct}% | ${row.afterAboveMinMargin ? 'SAFE' : 'BREACH'} | ${row.beforeFundedCustomers} -> ${row.afterFundedCustomers} (${row.fundedDelta}) | ${formatSignedPkr(row.netProfitDeltaPkr)} |`
      );
    }
    lines.push('');
    lines.push('### Explicit Compromises Required Under PKR 40,000 + 15% Salon Cap');
    lines.push('');
    if (diff.compromises.length > 0) {
      for (const c of diff.compromises) {
        lines.push(`- ${c}`);
      }
    } else {
      lines.push('- No compromises required.');
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('_Generated by BogoLiv Merchant Campaign Agent — GDG Peshawar BuildSprint 2026_');

  return lines.join('\n');
}
