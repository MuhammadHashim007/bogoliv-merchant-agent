import { useState } from 'react';
import { CheckCircle2, PauseCircle, RotateCcw, XCircle } from 'lucide-react';
import type { CampaignRunResult } from '../shared/types.ts';
import { formatPct, formatPkr } from '../shared/campaignEngine.ts';

interface ApprovalGatePanelProps {
  run: CampaignRunResult;
  isSubmittingDecision: boolean;
  onDecision: (decision: 'APPROVED' | 'REJECTED', reviewerNote: string) => void;
  onResetRun: () => void;
}

export function ApprovalGatePanel({
  run,
  isSubmittingDecision,
  onDecision,
  onResetRun,
}: ApprovalGatePanelProps) {
  const [note, setNote] = useState('');

  const { approvalStatus, optionA, scenario, compromisesRequired } = run;

  return (
    <section
      aria-labelledby="approval-gate-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          {approvalStatus === 'AWAITING_APPROVAL' && (
            <PauseCircle className="w-5 h-5 text-amber-700 shrink-0" aria-hidden="true" />
          )}
          {approvalStatus === 'APPROVED' && (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
          )}
          {approvalStatus === 'REJECTED' && (
            <XCircle className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
          )}
          <div>
            <h2 id="approval-gate-heading" className="text-base font-semibold text-slate-900">
              Human-in-the-Loop Launch Approval Gate
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {approvalStatus === 'AWAITING_APPROVAL' &&
                'Execution paused prior to voucher dispatch. Review merchant guardrails and approve or reject launch.'}
              {approvalStatus === 'APPROVED' &&
                `Campaign approved and authorized for dispatch on ${
                  run.approvalTimestamp ? new Date(run.approvalTimestamp).toLocaleString() : 'just now'
                }.`}
              {approvalStatus === 'REJECTED' &&
                `Campaign launch halted by operator on ${
                  run.approvalTimestamp ? new Date(run.approvalTimestamp).toLocaleString() : 'just now'
                }.`}
            </p>
          </div>
        </div>

        <div className="text-xs font-medium">
          {approvalStatus === 'AWAITING_APPROVAL' && (
            <span className="text-amber-700">Status: Paused — Awaiting Human Decision</span>
          )}
          {approvalStatus === 'APPROVED' && (
            <span className="text-emerald-700">Status: Approved & Launched</span>
          )}
          {approvalStatus === 'REJECTED' && (
            <span className="text-red-700">Status: Rejected — Dispatch Blocked</span>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {optionA.merchants.map((m) => (
            <div
              key={m.merchant_id}
              className="p-4 bg-slate-50 border border-slate-200/90 rounded-lg space-y-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{m.merchant_name}</h3>
                <span className="text-xs text-slate-500">{m.category}</span>
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subsidy / Share</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatPkr(m.discountCostPkr)} / {formatPkr(m.budgetSharePkr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Max Discount Used / Cap</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {m.maxAppliedDiscountPct}% / {m.maxDiscountPct}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Net Margin vs. Floor</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      m.aboveMinMargin ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatPct(m.postDiscountMarginPct)} (min {m.minMarginPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Funded Accounts</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {m.fundedCustomers} / {m.eligibleCustomers}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="text-sm text-slate-700 leading-relaxed bg-slate-50/60 border border-slate-200/80 rounded-lg p-4">
          <span className="font-semibold text-slate-900">Agent Recommendation ({scenario.label}): </span>
          {run.executiveNarrative}
          {compromisesRequired.length > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200 text-xs text-amber-800">
              <strong>Active Trade-Offs ({compromisesRequired.length}): </strong>
              {compromisesRequired.join(' · ')}
            </div>
          )}
        </div>

        {approvalStatus === 'AWAITING_APPROVAL' ? (
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
            <div className="flex-1">
              <label
                htmlFor="reviewer-note"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Operator Review Note (optional — recorded in Markdown test export)
              </label>
              <input
                id="reviewer-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Confirmed Aura Studio 15% cap with salon owner; approved for weekend launch."
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={isSubmittingDecision}
                onClick={() => onDecision('REJECTED', note)}
                className="px-4 py-2.5 text-sm font-medium text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reject Campaign
              </button>
              <button
                type="button"
                disabled={isSubmittingDecision}
                onClick={() => onDecision('APPROVED', note)}
                className="px-5 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Approve & Launch Campaign
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200">
            <div className="text-sm text-slate-700">
              <span className="font-semibold text-slate-900">Recorded Decision: </span>
              {approvalStatus === 'APPROVED'
                ? `Dispatched ${optionA.totalFundedCustomers} targeted merchant vouchers totaling ${formatPkr(optionA.totalDiscountCostPkr)} in funded subsidy.`
                : 'Zero vouchers dispatched. Adjust merchant parameters or re-run the agent to generate a revised proposal.'}
              {run.reviewerNote && (
                <span className="block text-xs text-slate-500 mt-1">
                  Reviewer note: &ldquo;{run.reviewerNote}&rdquo;
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onResetRun}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-Run Agent & Re-Open Gate</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
