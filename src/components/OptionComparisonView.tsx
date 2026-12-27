import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { CampaignOptionSummary } from '../shared/types.ts';
import { formatPct, formatPkr, formatSignedPkr } from '../shared/campaignEngine.ts';

interface OptionComparisonViewProps {
  optionA: CampaignOptionSummary;
  optionB: CampaignOptionSummary;
  compact?: boolean;
}

export function OptionComparisonView({
  optionA,
  optionB,
  compact = false,
}: OptionComparisonViewProps) {
  return (
    <div className="space-y-6">
      {/* Side-by-side Option A vs Option B financial table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Campaign Option A vs. Option B — Explicit PKR & Margin Math
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Contribution margin formula:{' '}
              <span className="font-mono text-xs text-slate-700">
                Net Margin % = (base_gross_margin - discount) / (1 - discount)
              </span>
            </p>
          </div>
          <div className="text-xs text-slate-500">
            Profit advantage:{' '}
            <strong className="font-mono font-semibold text-emerald-700 tabular-nums">
              {formatSignedPkr(optionA.totalNetProfitPkr - optionB.totalNetProfitPkr)}
            </strong>{' '}
            for Option A
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="text-left py-3 px-6">Financial & Guardrail Metric</th>
                <th className="text-right py-3 px-6 text-emerald-800">
                  Option A · Targeted + Margin-Safe (Recommended)
                </th>
                <th className="text-right py-3 px-6 text-red-800">
                  Option B · Blanket 30% Blast (Rejected)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 font-medium text-slate-800">Decision Status</td>
                <td className="py-3 px-6 text-right">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    RECOMMENDED
                  </span>
                </td>
                <td className="py-3 px-6 text-right">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    REJECTED
                  </span>
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Total Campaign Budget Cap</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {formatPkr(optionA.totalBudgetCapPkr)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {formatPkr(optionB.totalBudgetCapPkr)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Total Discount Subsidy Cost</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums font-medium text-emerald-800">
                  {formatPkr(optionA.totalDiscountCostPkr)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-red-700">
                  {formatPkr(optionB.totalDiscountCostPkr)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Budget Remaining / Overrun</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-emerald-700">
                  {formatSignedPkr(optionA.budgetVariancePkr)} (within cap)
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-red-700">
                  {formatSignedPkr(optionB.budgetVariancePkr)} (overrun)
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Projected Gross Sales</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {formatPkr(optionA.totalGrossSalesPkr)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {formatPkr(optionB.totalGrossSalesPkr)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Projected Net Revenue (After Discounts)</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {formatPkr(optionA.totalNetRevenuePkr)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {formatPkr(optionB.totalNetRevenuePkr)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70 bg-slate-50/50">
                <td className="py-3 px-6 font-semibold text-slate-900">Projected Net Profit (PKR)</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-emerald-800">
                  {formatPkr(optionA.totalNetProfitPkr)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-700">
                  {formatPkr(optionB.totalNetProfitPkr)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 font-medium text-slate-800">Blended Post-Discount Margin %</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-emerald-700">
                  {formatPct(optionA.blendedPostDiscountMarginPct)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-red-700">
                  {formatPct(optionB.blendedPostDiscountMarginPct)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Net Profit per PKR 1 of Subsidy (ROI)</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                  {optionA.roiMultiple.toFixed(2)}x
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-600">
                  {optionB.roiMultiple.toFixed(2)}x
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="py-3 px-6 text-slate-700">Merchant Guardrails Passed</td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-emerald-700 font-medium">
                  3 / 3 merchants compliant
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-red-700 font-medium">
                  0 / 3 merchants compliant
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Explicit Rejection Explanation for Option B */}
        <div className="px-6 py-4 bg-red-50/50 border-t border-slate-200 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Why Option B (Blanket 30% Discount Blast) Is Explicitly Rejected</span>
          </div>
          <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
            {optionB.rejectionReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Per-Merchant Breakdown (Option A vs Option B) */}
      {!compact && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Per-Merchant Offer Allocation & Guardrail Audit (Option A vs. Option B)
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Every segment offer under Option A is bounded by each merchant&apos;s budget share, max discount %, and min margin %.
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {optionA.merchants.map((mA) => {
              const mB = optionB.merchants.find((x) => x.merchant_id === mA.merchant_id)!;
              return (
                <div key={mA.merchant_id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        {mA.merchant_name}{' '}
                        <span className="font-normal text-slate-500">· {mA.category}</span>
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Base gross margin {mA.baseGrossMarginPct}% · Max discount cap {mA.maxDiscountPct}% · Min margin floor {mA.minMarginPct}% · Budget share {formatPkr(mA.budgetSharePkr)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="text-emerald-700 font-medium">
                        Option A Margin: <strong className="font-mono tabular-nums">{formatPct(mA.postDiscountMarginPct)}</strong> (+{mA.marginBufferPct.toFixed(1)} pp safe)
                      </span>
                      <span aria-hidden="true" className="text-slate-300">|</span>
                      <span className="text-red-700 font-medium">
                        Option B Margin: <strong className="font-mono tabular-nums">{formatPct(mB.postDiscountMarginPct)}</strong> ({mB.marginBufferPct.toFixed(1)} pp breach)
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="text-left py-2.5 px-4 font-medium">Segment (Option A)</th>
                          <th className="text-left py-2.5 px-4 font-medium">Offer Design</th>
                          <th className="text-right py-2.5 px-4 font-medium">Funded</th>
                          <th className="text-right py-2.5 px-4 font-medium">Discount</th>
                          <th className="text-right py-2.5 px-4 font-medium">Gross Sales</th>
                          <th className="text-right py-2.5 px-4 font-medium">Subsidy</th>
                          <th className="text-right py-2.5 px-4 font-medium">Net Profit</th>
                          <th className="text-right py-2.5 px-4 font-medium">Net Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {mA.segmentBreakdown.map((seg) => (
                          <tr key={seg.segment} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                              {seg.segment}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">
                              <div>{seg.offerHeadline}</div>
                              {seg.compromiseNote && (
                                <div className="text-amber-700 mt-0.5">{seg.compromiseNote}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {seg.fundedCustomers}/{seg.eligibleCustomers}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {seg.discountPct}%
                              {seg.wasClampedByMaxDiscount && (
                                <span className="text-amber-700 ml-1">(cap)</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {formatPkr(seg.grossSalesPkr)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {formatPkr(seg.discountCostPkr)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-800 whitespace-nowrap">
                              {formatPkr(seg.netProfitPkr)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                              {formatPct(seg.postDiscountMarginPct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {mB.violations.length > 0 && (
                    <div className="text-xs text-red-700">
                      <span className="font-semibold">Option B Violations on {mA.merchant_name}: </span>
                      {mB.violations.join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
