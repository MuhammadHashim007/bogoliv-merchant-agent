import { GoogleGenAI } from '@google/genai';
import type { CampaignRunResult } from '../src/shared/types.ts';
import { formatPct, formatPkr } from '../src/shared/campaignEngine.ts';

interface VertexSynthesisOutcome {
  narrative: string;
  engineMode: 'vertex-ai-enterprise' | 'deterministic-fallback';
  engineNote: string;
  modelUsed: string;
}

/**
 * Calls Gemini server-side via Vertex AI / Enterprise mode using ADC:
 *   GOOGLE_GENAI_USE_ENTERPRISE=1
 *   GOOGLE_CLOUD_PROJECT=<gcp-project>
 *   GOOGLE_CLOUD_LOCATION=global
 *
 * Gracefully falls back to the deterministic narrative when local preview
 * has no GCP Application Default Credentials (ADC) or Enterprise env vars.
 */
export async function synthesizeExecutiveNarrative(
  run: CampaignRunResult
): Promise<VertexSynthesisOutcome> {
  const useEnterprise =
    process.env.GOOGLE_GENAI_USE_ENTERPRISE === '1' ||
    process.env.GOOGLE_GENAI_USE_ENTERPRISE === 'true' ||
    process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true';
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'global';
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';

  if (!useEnterprise || !project) {
    return {
      narrative: run.executiveNarrative,
      engineMode: 'deterministic-fallback',
      engineNote:
        'Deterministic fallback active (local preview without GOOGLE_GENAI_USE_ENTERPRISE=1 and GOOGLE_CLOUD_PROJECT). Ready for Vertex AI Enterprise ADC on Cloud Run.',
      modelUsed: 'deterministic-rules-v1',
    };
  }

  try {
    const ai = new GoogleGenAI({
      vertexai: true,
      project,
      location,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const merchantSummary = run.optionA.merchants
      .map(
        (m) =>
          `${m.merchant_name} (${m.category}): subsidy ${formatPkr(m.discountCostPkr)}/${formatPkr(m.budgetSharePkr)}, max discount ${m.maxAppliedDiscountPct}%/${m.maxDiscountPct}%, margin ${formatPct(m.postDiscountMarginPct)} vs ${m.minMarginPct}% floor, funded ${m.fundedCustomers}/${m.eligibleCustomers}.`
      )
      .join(' ');

    const prompt = [
      `Scenario: ${run.scenario.label}`,
      `Total Budget Cap: ${formatPkr(run.scenario.totalBudgetPkr)}; Salon Max Discount: ${run.scenario.salonMaxDiscountPct}%.`,
      `Option A (Targeted): Gross ${formatPkr(run.optionA.totalGrossSalesPkr)}, Subsidy ${formatPkr(run.optionA.totalDiscountCostPkr)}, Net Profit ${formatPkr(run.optionA.totalNetProfitPkr)}, Blended Margin ${formatPct(run.optionA.blendedPostDiscountMarginPct)}.`,
      `Option B (30% Blanket Blast — REJECTED): Gross ${formatPkr(run.optionB.totalGrossSalesPkr)}, Subsidy ${formatPkr(run.optionB.totalDiscountCostPkr)}, Net Profit ${formatPkr(run.optionB.totalNetProfitPkr)}, Blended Margin ${formatPct(run.optionB.blendedPostDiscountMarginPct)}.`,
      `Per-merchant Option A compliance: ${merchantSummary}`,
      `Compromises required: ${
        run.compromisesRequired.length > 0 ? run.compromisesRequired.join(' ') : 'None.'
      }`,
      'Write a crisp 3-sentence executive rationale for the Merchant Operations Lead explaining why Option A is recommended, why Option B is rejected, and whether every merchant stays above its minimum margin floor (including any compromises). Cite exact PKR and % figures provided above without inventing numbers.',
    ].join('\n');

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Vertex AI request timed out after 10s')), 10000)
    );

    const interaction = await Promise.race([
      ai.interactions.create({
        model,
        system_instruction:
          'You are the BogoLiv Merchant Campaign Agent for Peshawar retail merchants. Be concise, quantitative, and strictly faithful to the provided PKR and margin figures.',
        input: prompt,
        store: false,
      }),
      timeoutPromise,
    ]);

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      throw new Error('Empty response from Vertex AI Gemini interaction');
    }

    return {
      narrative: outputText,
      engineMode: 'vertex-ai-enterprise',
      engineNote: `Synthesized via Vertex AI Enterprise (${location}) using server-side ADC.`,
      modelUsed: model,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ADC unavailable';
    const shortReason =
      message.length > 110 ? `${message.slice(0, 107)}...` : message;

    return {
      narrative: run.executiveNarrative,
      engineMode: 'deterministic-fallback',
      engineNote: `Vertex AI Enterprise ADC unavailable in this environment (${shortReason}); executed deterministic campaign engine.`,
      modelUsed: 'deterministic-rules-v1',
    };
  }
}
