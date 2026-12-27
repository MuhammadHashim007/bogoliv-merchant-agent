import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Database,
  Download,
  FlaskConical,
  GitCompare,
  Menu,
  Play,
  RotateCcw,
  Scale,
  X,
} from 'lucide-react';
import { BASELINE_SCENARIO, STRESS_TEST_SCENARIO } from './shared/datasets.ts';
import {
  computeCampaignDiff,
  formatPct,
  formatPkr,
  generateMarkdownReport,
  runDeterministicCampaignAgent,
} from './shared/campaignEngine.ts';
import type { CampaignRunResult, CampaignScenarioConfig } from './shared/types.ts';
import { AgentLogSection } from './components/AgentLogSection.tsx';
import { ApprovalGatePanel } from './components/ApprovalGatePanel.tsx';
import { OptionComparisonView } from './components/OptionComparisonView.tsx';
import { StressTestDiffView } from './components/StressTestDiffView.tsx';
import { DatasetsExplorerView } from './components/DatasetsExplorerView.tsx';

type WorkspaceTab = 'workspace' | 'comparison' | 'diff' | 'datasets';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workspace');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeRun, setActiveRun] = useState<CampaignRunResult | null>(null);
  const [baselineRun, setBaselineRun] = useState<CampaignRunResult | null>(null);
  const [stressRun, setStressRun] = useState<CampaignRunResult | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [visibleStepCount, setVisibleStepCount] = useState(5);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadedFeedback, setDownloadedFeedback] = useState(false);

  const animateStepReveal = useCallback((totalSteps: number) => {
    setVisibleStepCount(1);
    let current = 1;
    const timer = window.setInterval(() => {
      current += 1;
      setVisibleStepCount(current);
      if (current >= totalSteps) {
        window.clearInterval(timer);
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, []);

  const executeAgentRun = useCallback(
    async (scenario: CampaignScenarioConfig) => {
      setIsRunning(true);
      setErrorMessage(null);
      try {
        const res = await fetch('/api/agent/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(scenario),
        });

        let data: CampaignRunResult;
        if (res.ok) {
          data = (await res.json()) as CampaignRunResult;
        } else {
          // Resilient client fallback only if server endpoint is temporarily unreachable
          data = runDeterministicCampaignAgent(scenario);
        }

        setActiveRun(data);
        if (scenario.scenarioId === 'baseline') {
          setBaselineRun(data);
        } else {
          setStressRun(data);
        }
        animateStepReveal(data.steps.length);
      } catch {
        const fallback = runDeterministicCampaignAgent(scenario);
        setActiveRun(fallback);
        if (scenario.scenarioId === 'baseline') {
          setBaselineRun(fallback);
        } else {
          setStressRun(fallback);
        }
        animateStepReveal(fallback.steps.length);
      } finally {
        setIsRunning(false);
      }
    },
    [animateStepReveal]
  );

  // Initial Baseline Run on load
  useEffect(() => {
    void executeAgentRun(BASELINE_SCENARIO);
  }, [executeAgentRun]);

  const handleSimulateStressTest = async () => {
    // Ensure baseline snapshot exists before applying stress test
    if (!baselineRun) {
      const baseline = runDeterministicCampaignAgent(BASELINE_SCENARIO);
      setBaselineRun(baseline);
    }
    await executeAgentRun(STRESS_TEST_SCENARIO);
  };

  const handleResetBaseline = async () => {
    await executeAgentRun(BASELINE_SCENARIO);
  };

  const handleDecision = async (decision: 'APPROVED' | 'REJECTED', reviewerNote: string) => {
    if (!activeRun) return;
    setIsSubmittingDecision(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/agent/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: activeRun.runId,
          decision,
          reviewerNote,
        }),
      });

      const receipt = res.ok
        ? ((await res.json()) as {
            approvalStatus: 'APPROVED' | 'REJECTED';
            approvalTimestamp: string;
            reviewerNote: string;
          })
        : {
            approvalStatus: decision,
            approvalTimestamp: new Date().toISOString(),
            reviewerNote,
          };

      const updated: CampaignRunResult = {
        ...activeRun,
        approvalStatus: receipt.approvalStatus,
        approvalTimestamp: receipt.approvalTimestamp,
        reviewerNote: receipt.reviewerNote,
        steps: activeRun.steps.map((s) =>
          s.id === 'human-in-the-loop-gate'
            ? {
                ...s,
                status: receipt.approvalStatus === 'APPROVED' ? 'approved' : 'rejected',
                reason:
                  receipt.approvalStatus === 'APPROVED'
                    ? `Operator approved campaign launch at ${receipt.approvalTimestamp}. Targeted vouchers released within merchant guardrails.`
                    : `Operator rejected campaign launch at ${receipt.approvalTimestamp}. Dispatch halted with zero vouchers issued.`,
                details: [
                  `Decision: ${receipt.approvalStatus}`,
                  ...(receipt.reviewerNote ? [`Reviewer note: "${receipt.reviewerNote}"`] : []),
                ],
                metrics: [
                  { label: 'Gate State', value: receipt.approvalStatus },
                  {
                    label: 'Vouchers Dispatched',
                    value:
                      receipt.approvalStatus === 'APPROVED'
                        ? String(activeRun.optionA.totalFundedCustomers)
                        : '0',
                  },
                ],
              }
            : s
        ),
      };

      setActiveRun(updated);
      if (updated.scenario.scenarioId === 'baseline') {
        setBaselineRun(updated);
      } else {
        setStressRun(updated);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to record approval decision.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const diffReport = useMemo(() => {
    if (!baselineRun || !stressRun) return null;
    return computeCampaignDiff(baselineRun, stressRun);
  }, [baselineRun, stressRun]);

  const handleDownloadMarkdown = () => {
    if (!activeRun) return;
    // Always include stress-test comparison in README export if stress test has run
    const markdown = generateMarkdownReport(activeRun, baselineRun, stressRun);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bogoliv-campaign-agent-${activeRun.scenario.scenarioId}-results.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setDownloadedFeedback(true);
    window.setTimeout(() => setDownloadedFeedback(false), 2500);
  };

  const navItems: { id: WorkspaceTab; label: string; Icon: typeof Activity }[] = [
    { id: 'workspace', label: 'Agent Workspace', Icon: Activity },
    { id: 'comparison', label: 'Option A vs. B', Icon: Scale },
    { id: 'diff', label: 'Stress-Test Diff', Icon: GitCompare },
    { id: 'datasets', label: 'Linked Datasets', Icon: Database },
  ];

  const currentTabTitle = navItems.find((i) => i.id === activeTab)?.label ?? 'Agent Workspace';
  const isStressActive = activeRun?.scenario.scenarioId === 'stress_test';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                BogoLiv
              </div>
              <div className="text-xs text-slate-500 truncate">
                GDG Peshawar BuildSprint 2026
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav aria-label="Workspace navigation" className="p-3 space-y-1">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Active Constraints Summary in Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5 text-xs">
          <div className="font-semibold text-slate-800">Active Guardrail Parameters</div>
          <div className="space-y-1.5 text-slate-600">
            <div className="flex justify-between">
              <span>Scenario</span>
              <span className="font-medium text-slate-900">
                {isStressActive ? 'Stress Test' : 'Baseline'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Budget</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {activeRun ? formatPkr(activeRun.scenario.totalBudgetPkr) : 'PKR 50,000'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Salon Max Disc.</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {activeRun ? `${activeRun.scenario.salonMaxDiscountPct}%` : '20%'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Approval Gate</span>
              <span
                className={`font-medium ${
                  activeRun?.approvalStatus === 'APPROVED'
                    ? 'text-emerald-700'
                    : activeRun?.approvalStatus === 'REJECTED'
                    ? 'text-red-700'
                    : 'text-amber-700'
                }`}
              >
                {activeRun?.approvalStatus === 'APPROVED'
                  ? 'Approved'
                  : activeRun?.approvalStatus === 'REJECTED'
                  ? 'Rejected'
                  : 'Paused (HITL)'}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500">
            Category 2: Merchant Growth · Synthetic Datasets Only
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left + 2 Concise Primary Actions Right */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0 truncate">
              <span className="font-medium text-slate-900 whitespace-nowrap">
                BogoLiv Merchant Campaign Agent
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{currentTabTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isRunning}
              onClick={handleSimulateStressTest}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Simulate Merchant Refusal & Budget Cut</span>
              <span className="sm:hidden">Simulate Refusal</span>
            </button>

            <button
              type="button"
              disabled={!activeRun}
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {downloadedFeedback ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden md:inline">
                {downloadedFeedback ? 'Markdown Downloaded' : 'Download Test Results (Markdown)'}
              </span>
              <span className="md:hidden">Markdown</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-6">
          {errorMessage && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              {errorMessage}
            </div>
          )}

          {/* Scenario Header + Primary KPI Strip */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {activeRun ? activeRun.scenario.label : 'BogoLiv Merchant Campaign Agent'}
                </h1>
                <p className="text-sm text-slate-600">
                  Linked synthetic data across Hayatabad Grill, Aura Studio, and Khyber Looms ·
                  Targeted recovery vs. blanket 30% discount audit
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {isStressActive && (
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={handleResetBaseline}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset to Baseline (PKR 50,000)</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isRunning || !activeRun}
                  onClick={() => activeRun && executeAgentRun(activeRun.scenario)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isRunning ? 'Running Agent...' : 'Re-Run Agent'}</span>
                </button>
              </div>
            </div>

            {/* 4-Column Flat KPI Grid */}
            {activeRun ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Option A Subsidy / Budget Cap
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900 tabular-nums">
                    {formatPkr(activeRun.optionA.totalDiscountCostPkr)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    of {formatPkr(activeRun.scenario.totalBudgetPkr)} cap (
                    {Math.round(
                      (activeRun.optionA.totalDiscountCostPkr /
                        activeRun.scenario.totalBudgetPkr) *
                        100
                    )}
                    % used)
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Projected Net Profit (Option A)
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-emerald-800 tabular-nums">
                    {formatPkr(activeRun.optionA.totalNetProfitPkr)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    {activeRun.optionA.roiMultiple.toFixed(2)}x profit-to-subsidy ROI
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Blended Post-Discount Margin
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900 tabular-nums">
                    {formatPct(activeRun.optionA.blendedPostDiscountMarginPct)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    vs. {formatPct(activeRun.optionB.blendedPostDiscountMarginPct)} in rejected Option B
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Merchant Margin Guardrails
                  </div>
                  <div
                    className={`mt-2 text-xl font-bold font-mono tabular-nums ${
                      activeRun.allMerchantsAboveMinMargin
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {activeRun.optionA.merchants.filter((m) => m.aboveMinMargin).length} / 3 Safe
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {activeRun.compromisesRequired.length === 0
                      ? 'Full 45/45 account coverage'
                      : `${activeRun.optionA.totalFundedCustomers}/45 accounts funded (${activeRun.compromisesRequired.length} trade-offs)`}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse"
                  />
                ))}
              </div>
            )}
          </section>

          {/* Active Workspace Tab Content */}
          {activeRun && activeTab === 'workspace' && (
            <div className="space-y-6">
              {/* Prominent Before / After Diff right inside Workspace when Stress Test has run */}
              {diffReport && isStressActive && (
                <StressTestDiffView
                  diff={diffReport}
                  isRunning={isRunning}
                  isStressActive={isStressActive}
                  onTriggerStressTest={handleSimulateStressTest}
                  onResetBaseline={handleResetBaseline}
                />
              )}

              {/* Human-in-the-Loop Approval Gate */}
              <ApprovalGatePanel
                run={activeRun}
                isSubmittingDecision={isSubmittingDecision}
                onDecision={handleDecision}
                onResetRun={() => executeAgentRun(activeRun.scenario)}
              />

              {/* Multi-Step Agent Log */}
              <AgentLogSection
                steps={activeRun.steps}
                visibleStepCount={visibleStepCount}
                approvalStatus={activeRun.approvalStatus}
                engineMode={activeRun.engineMode}
                engineNote={activeRun.engineNote}
              />

              {/* Option A vs Option B Comparison Summary */}
              <OptionComparisonView
                optionA={activeRun.optionA}
                optionB={activeRun.optionB}
                compact
              />
            </div>
          )}

          {activeRun && activeTab === 'comparison' && (
            <OptionComparisonView
              optionA={activeRun.optionA}
              optionB={activeRun.optionB}
            />
          )}

          {activeRun && activeTab === 'diff' && (
            <StressTestDiffView
              diff={diffReport}
              isRunning={isRunning}
              isStressActive={isStressActive}
              onTriggerStressTest={handleSimulateStressTest}
              onResetBaseline={handleResetBaseline}
            />
          )}

          {activeRun && activeTab === 'datasets' && (
            <DatasetsExplorerView
              merchants={activeRun.effectiveMerchants}
              customers={activeRun.enrichedCustomers}
              segments={activeRun.segments}
            />
          )}
        </main>
      </div>
    </div>
  );
}
