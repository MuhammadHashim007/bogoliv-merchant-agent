import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BASELINE_SCENARIO,
  STRESS_TEST_SCENARIO,
} from './src/shared/datasets.ts';
import { runDeterministicCampaignAgent } from './src/shared/campaignEngine.ts';
import type { CampaignScenarioConfig } from './src/shared/types.ts';
import { synthesizeExecutiveNarrative } from './server/geminiAgent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 8080;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & deployment verification route
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'bogoliv-merchant-campaign-agent',
      port: PORT,
      enterpriseModeEnabled:
        process.env.GOOGLE_GENAI_USE_ENTERPRISE === '1' ||
        process.env.GOOGLE_GENAI_USE_ENTERPRISE === 'true',
      cloudLocation: process.env.GOOGLE_CLOUD_LOCATION || 'global',
    });
  });

  // Multi-step Merchant Campaign Agent execution route
  app.post('/api/agent/run', async (req, res) => {
    try {
      const body = req.body ?? {};
      const isStress = body.scenarioId === 'stress_test';

      const totalBudgetRaw = Number(body.totalBudgetPkr);
      const salonMaxRaw = Number(body.salonMaxDiscountPct);

      const defaultPreset = isStress ? STRESS_TEST_SCENARIO : BASELINE_SCENARIO;
      const totalBudgetPkr =
        Number.isFinite(totalBudgetRaw) && totalBudgetRaw >= 10000 && totalBudgetRaw <= 200000
          ? Math.round(totalBudgetRaw)
          : defaultPreset.totalBudgetPkr;
      const salonMaxDiscountPct =
        Number.isFinite(salonMaxRaw) && salonMaxRaw >= 5 && salonMaxRaw <= 30
          ? Math.round(salonMaxRaw)
          : defaultPreset.salonMaxDiscountPct;

      const scenario: CampaignScenarioConfig = {
        scenarioId: isStress ? 'stress_test' : 'baseline',
        label:
          typeof body.label === 'string' && body.label.trim().length > 0
            ? body.label.trim().slice(0, 120)
            : defaultPreset.label,
        totalBudgetPkr,
        salonMaxDiscountPct,
      };

      const run = runDeterministicCampaignAgent(scenario);
      const synthesis = await synthesizeExecutiveNarrative(run);

      run.executiveNarrative = synthesis.narrative;
      run.engineMode = synthesis.engineMode;
      run.engineNote = synthesis.engineNote;
      run.modelUsed = synthesis.modelUsed;

      // Update Step 4 log details with the synthesized executive narrative
      const step4 = run.steps.find((s) => s.id === 'executive-synthesis');
      if (step4) {
        step4.details = [synthesis.narrative, `Engine: ${synthesis.engineNote}`];
      }

      res.json(run);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Agent execution error';
      res.status(500).json({ error: message });
    }
  });

  // Human-in-the-Loop approval / rejection decision endpoint
  app.post('/api/agent/decision', (req, res) => {
    const { runId, decision, reviewerNote } = req.body ?? {};
    if (typeof runId !== 'string' || !runId.trim()) {
      res.status(400).json({ error: 'Missing runId' });
      return;
    }
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ error: 'Decision must be APPROVED or REJECTED' });
      return;
    }

    const sanitizedNote =
      typeof reviewerNote === 'string' ? reviewerNote.trim().slice(0, 400) : '';

    res.json({
      runId: runId.trim(),
      approvalStatus: decision,
      approvalTimestamp: new Date().toISOString(),
      reviewerNote: sanitizedNote,
    });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BogoLiv Merchant Campaign Agent listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
