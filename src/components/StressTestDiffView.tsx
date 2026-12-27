import { AlertTriangle, CheckCircle2, FlaskConical, RotateCcw } from 'lucide-react';
import type { CampaignDiffReport } from '../shared/types.ts';
import {
  formatPct,
  formatPkr,
  formatSignedPct,
  formatSignedPkr,
} from '../shared/campaignEngine.ts';

interface StressTestDiffViewProps {
  diff: CampaignDiffReport | null;
  isRunning: boolean;
  isStressActive: boolean;
  onTriggerStressTest: () => void;
  onResetBaseline: () => void;
}

export function StressTestDiffView({
  diff,
  isRunning,
  isStressActive,
  onTriggerStressTest,
  onResetBaseline,
}: StressTestDiffViewProps) {
  if (!diff) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
          <FlaskConical className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="max-w-xl mx-auto space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900">
            Stress Test: Simulate Merchant Refusal & Budget Cut
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Test agent resilience by cutting total campaign budget from{' '}
            <strong className="font-mono text-slate-900">PKR 50,000</strong> to{' '}
            <strong className="font-mono text-slate-900">PKR 40,000</strong> and capping{' '}
            <strong className="text-slate-900">Aura Studio (Salon)</strong> max discount at{' '}
            <strong className="font-mono text-slate-900">15%</strong>. The agent will re-run and
            produce a full Before vs. After diff verifying minimum margin compliance and listing
            every compromise.
          </p>
        </div>
        <div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onTriggerStressTest}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <FlaskConical className="w-4 h-4" aria-hidden="true" />
            <span>Simulate Merchant Refusal & Budget Cut</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="stress-diff-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
        <div>
          <h2 id="stress-diff-heading" className="text-base font-semibold text-slate-900">
            Before vs. After Diff — Merchant Refusal & Budget Cut
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Baseline (PKR 50,000 · Salon max 20%) compared against Stress Test (PKR 40,000 · Salon max 15%).
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {isStressActive ? (
            <button
              type="button"
              disabled={isRunning}
              onClick={onResetBaseline}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset to Baseline (PKR 50,000)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isRunning}
              onClick={onTriggerStressTest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-Apply Stress Test</span>
            </button>
          )}
        </div>
      </div>

      {/* Explicit Margin Verdict Callout */}
      <div className="p-6 border-b border-slate-200 space-y-4">
        <div
          className={`p-4 rounded-lg border ${
            diff.everyMerchantAboveMinMargin
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-red-50/60 border-red-200'
          }`}
        >
          <div className="flex items-start gap-3">
            {diff.everyMerchantAboveMinMargin ? (
              <CheckCircle2
                className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-5 h-5 text-red-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <div className="space-y-1">
              <h3
                className={`text-sm font-semibold ${
                  diff.everyMerchantAboveMinMargin ? 'text-emerald-900' : 'text-red-900'
                }`}
              >
                Margin Floor Verdict: {diff.verdictHeadline}
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">{diff.verdictExplanation}</p>
            </div>
          </div>
        </div>

        {/* High-level Before / After / Delta summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg">
            <div className="text-xs text-slate-500">Total Budget Cap</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatPkr(diff.totalBudgetBeforePkr)} → {formatPkr(diff.totalBudgetAfterPkr)}
            </div>
            <div className="mt-0.5 font-mono text-xs text-amber-700 tabular-nums">
              {formatSignedPkr(diff.totalBudgetDeltaPkr)} (-20.0%)
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg">
            <div className="text-xs text-slate-500">Salon Max Discount Cap</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {diff.salonMaxDiscountBeforePct}% → {diff.salonMaxDiscountAfterPct}%
            </div>
            <div className="mt-0.5 font-mono text-xs text-amber-700 tabular-nums">
              {diff.salonMaxDiscountAfterPct - diff.salonMaxDiscountBeforePct} pp merchant refusal
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg">
            <div className="text-xs text-slate-500">Blended Net Margin</div>
            <div className="mt-1 font-mono text-sm font-semibold text-emerald-800 tabular-nums">
              {formatPct(diff.blendedMarginBeforePct)} → {formatPct(diff.blendedMarginAfterPct)}
            </div>
            <div className="mt-0.5 font-mono text-xs text-emerald-700 tabular-nums">
              {formatSignedPct(diff.blendedMarginAfterPct - diff.blendedMarginBeforePct)}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg">
            <div className="text-xs text-slate-500">Funded Accounts / Profit</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {diff.fundedCustomersBefore} → {diff.fundedCustomersAfter} accts
            </div>
            <div className="mt-0.5 font-mono text-xs text-amber-700 tabular-nums">
              {formatSignedPkr(diff.totalNetProfitAfterPkr - diff.totalNetProfitBeforePkr)} net profit
            </div>
          </div>
        </div>
      </div>

      {/* Per-Merchant Diff Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <th className="text-left py-3 px-6">Merchant</th>
              <th className="text-right py-3 px-4">Budget Share</th>
              <th className="text-right py-3 px-4">Applied Max Disc.</th>
              <th className="text-right py-3 px-4">Post-Discount Margin</th>
              <th className="text-right py-3 px-4">Min Floor</th>
              <th className="text-right py-3 px-4">Funded Accounts</th>
              <th className="text-right py-3 px-6">Net Profit Delta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {diff.merchantRows.map((row) => (
              <tr key={row.merchant_id} className="hover:bg-slate-50/70">
                <td className="py-3.5 px-6">
                  <div className="font-medium text-slate-900">{row.merchant_name}</div>
                  <div className="text-xs text-slate-500">{row.category}</div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900">
                    {formatPkr(row.beforeBudgetPkr)} → {formatPkr(row.afterBudgetPkr)}
                  </div>
                  <div className="text-amber-700">{formatSignedPkr(row.budgetDeltaPkr)}</div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900">
                    {row.beforeAppliedMaxDiscountPct}% → {row.afterAppliedMaxDiscountPct}%
                  </div>
                  <div className="text-slate-500">
                    cap {row.beforeMaxDiscountCapPct}% → {row.afterMaxDiscountCapPct}%
                  </div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                  <div className="font-semibold text-emerald-700">
                    {formatPct(row.beforeMarginPct)} → {formatPct(row.afterMarginPct)}
                  </div>
                  <div className="text-emerald-700">{formatSignedPct(row.marginDeltaPct)}</div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-800">{row.minMarginPct}%</div>
                  <div
                    className={
                      row.afterAboveMinMargin
                        ? 'text-emerald-700 font-medium'
                        : 'text-red-700 font-medium'
                    }
                  >
                    {row.afterAboveMinMargin ? 'SAFE' : 'BREACH'}
                  </div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900">
                    {row.beforeFundedCustomers} → {row.afterFundedCustomers}
                  </div>
                  <div className={row.fundedDelta < 0 ? 'text-amber-700' : 'text-slate-500'}>
                    {row.fundedDelta === 0 ? 'No change' : `${row.fundedDelta} trimmed`}
                  </div>
                </td>
                <td className="py-3.5 px-6 text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900">{formatPkr(row.afterNetProfitPkr)}</div>
                  <div className="text-amber-700">{formatSignedPkr(row.netProfitDeltaPkr)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Explicit Compromises Section */}
      <div className="px-6 py-4 bg-amber-50/50 border-t border-slate-200 space-y-2">
        <div className="text-sm font-semibold text-amber-900">
          What Must Be Compromised Under PKR 40,000 Budget & 15% Salon Cap
        </div>
        {diff.compromises.length > 0 ? (
          <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
            {diff.compromises.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">No compromises required.</p>
        )}
      </div>
    </section>
  );
}
