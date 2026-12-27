export type CustomerSegment = 'VIP Repeaters' | 'At-Risk Lapse' | 'Deal Hunters';

export type MerchantCategory = 'Restaurant' | 'Salon' | 'Clothing';

export interface MerchantRecord {
  merchant_id: string;
  name: string;
  category: MerchantCategory;
  location: string;
  max_discount_pct: number;
  min_margin_pct: number;
  share: number;
  base_gross_margin_pct: number;
}

export interface CustomerSaleRecord {
  customer_id: string;
  customer_name: string;
  merchant_id: string;
  orders_90d: number;
  days_since_last_order: number;
  avg_order_value_pkr: number;
  total_spend_90d_pkr: number;
  coupon_redemption_rate: number; // 0 to 1
  full_price_orders: number;
  last_order_date: string;
}

export interface EnrichedCustomerRecord extends CustomerSaleRecord {
  merchant_name: string;
  merchant_category: MerchantCategory;
  segment: CustomerSegment;
  segmentation_reason: string;
}

export interface CampaignScenarioConfig {
  scenarioId: 'baseline' | 'stress_test';
  label: string;
  totalBudgetPkr: number;
  salonMaxDiscountPct: number;
}

export interface SegmentSummary {
  segment: CustomerSegment;
  customerCount: number;
  totalSpend90dPkr: number;
  avgOrderValuePkr: number;
  avgOrders90d: number;
  avgDaysSinceLastOrder: number;
  avgCouponRatePct: number;
  byMerchant: Record<string, number>;
}

export interface SegmentOfferAllocation {
  segment: CustomerSegment;
  eligibleCustomers: number;
  fundedCustomers: number;
  discountPct: number;
  wasClampedByMaxDiscount: boolean;
  wasTrimmedByBudget: boolean;
  projectedOrders: number;
  grossSalesPkr: number;
  discountCostPkr: number;
  netRevenuePkr: number;
  cogsPkr: number;
  netProfitPkr: number;
  postDiscountMarginPct: number;
  offerHeadline: string;
  compromiseNote?: string;
}

export interface MerchantOptionResult {
  merchant_id: string;
  merchant_name: string;
  category: MerchantCategory;
  budgetSharePkr: number;
  maxDiscountPct: number;
  minMarginPct: number;
  baseGrossMarginPct: number;
  maxAppliedDiscountPct: number;
  effectiveDiscountPct: number;
  eligibleCustomers: number;
  fundedCustomers: number;
  projectedOrders: number;
  grossSalesPkr: number;
  discountCostPkr: number;
  netRevenuePkr: number;
  cogsPkr: number;
  netProfitPkr: number;
  postDiscountMarginPct: number;
  marginBufferPct: number;
  withinBudget: boolean;
  withinMaxDiscount: boolean;
  aboveMinMargin: boolean;
  violations: string[];
  compromises: string[];
  segmentBreakdown: SegmentOfferAllocation[];
}

export interface CampaignOptionSummary {
  optionId: 'A' | 'B';
  name: string;
  strategyDescription: string;
  recommended: boolean;
  status: 'RECOMMENDED' | 'REJECTED';
  totalBudgetCapPkr: number;
  totalDiscountCostPkr: number;
  budgetVariancePkr: number;
  totalGrossSalesPkr: number;
  totalNetRevenuePkr: number;
  totalCogsPkr: number;
  totalNetProfitPkr: number;
  blendedPostDiscountMarginPct: number;
  weightedMinMarginFloorPct: number;
  roiMultiple: number;
  totalEligibleCustomers: number;
  totalFundedCustomers: number;
  totalProjectedOrders: number;
  allMerchantsSafe: boolean;
  rejectionReasons: string[];
  merchants: MerchantOptionResult[];
}

export type AgentStepStatus = 'completed' | 'paused' | 'approved' | 'rejected';

export interface AgentLogStep {
  stepNumber: number;
  id: string;
  title: string;
  status: AgentStepStatus;
  reason: string;
  details: string[];
  metrics?: { label: string; value: string }[];
}

export type ApprovalStatus = 'AWAITING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface CampaignRunResult {
  runId: string;
  generatedAt: string;
  scenario: CampaignScenarioConfig;
  effectiveMerchants: MerchantRecord[];
  enrichedCustomers: EnrichedCustomerRecord[];
  segments: SegmentSummary[];
  optionA: CampaignOptionSummary;
  optionB: CampaignOptionSummary;
  steps: AgentLogStep[];
  allMerchantsAboveMinMargin: boolean;
  compromisesRequired: string[];
  executiveNarrative: string;
  engineMode: 'vertex-ai-enterprise' | 'deterministic-fallback';
  engineNote: string;
  modelUsed: string;
  approvalStatus: ApprovalStatus;
  approvalTimestamp?: string;
  reviewerNote?: string;
}

export interface MerchantDiffRow {
  merchant_id: string;
  merchant_name: string;
  category: MerchantCategory;
  beforeBudgetPkr: number;
  afterBudgetPkr: number;
  budgetDeltaPkr: number;
  beforeMaxDiscountCapPct: number;
  afterMaxDiscountCapPct: number;
  beforeAppliedMaxDiscountPct: number;
  afterAppliedMaxDiscountPct: number;
  beforeMarginPct: number;
  afterMarginPct: number;
  marginDeltaPct: number;
  minMarginPct: number;
  afterAboveMinMargin: boolean;
  beforeDiscountCostPkr: number;
  afterDiscountCostPkr: number;
  beforeGrossSalesPkr: number;
  afterGrossSalesPkr: number;
  grossSalesDeltaPkr: number;
  beforeNetProfitPkr: number;
  afterNetProfitPkr: number;
  netProfitDeltaPkr: number;
  beforeFundedCustomers: number;
  afterFundedCustomers: number;
  fundedDelta: number;
  compromises: string[];
}

export interface CampaignDiffReport {
  beforeLabel: string;
  afterLabel: string;
  totalBudgetBeforePkr: number;
  totalBudgetAfterPkr: number;
  totalBudgetDeltaPkr: number;
  salonMaxDiscountBeforePct: number;
  salonMaxDiscountAfterPct: number;
  totalSpendBeforePkr: number;
  totalSpendAfterPkr: number;
  totalGrossSalesBeforePkr: number;
  totalGrossSalesAfterPkr: number;
  totalNetProfitBeforePkr: number;
  totalNetProfitAfterPkr: number;
  blendedMarginBeforePct: number;
  blendedMarginAfterPct: number;
  fundedCustomersBefore: number;
  fundedCustomersAfter: number;
  everyMerchantAboveMinMargin: boolean;
  verdictHeadline: string;
  verdictExplanation: string;
  compromises: string[];
  merchantRows: MerchantDiffRow[];
}
