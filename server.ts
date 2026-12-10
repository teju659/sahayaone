import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { runSwarmOrchestration } from './server/agents/swarmOrchestrator.ts';
import { askPipAssistant } from './server/agents/pipAssistant.ts';
import { fetchDistrictWeather } from './server/agents/weatherService.ts';
import { classifyGeminiError } from './server/geminiClient.ts';
import type { LanguageCode } from './src/types/sahaya.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'SAHAYA ONE',
    timestamp: new Date().toISOString(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    paymentMode: 'DEMO_QR_ONLY',
  });
});

app.post('/api/weather/check', async (req: Request, res: Response) => {
  try {
    const { district, state, lat, lng } = req.body ?? {};
    if (typeof district !== 'string' || typeof state !== 'string' || !district.trim() || !state.trim()) {
      res.status(400).json({ error: 'Both district and state strings are required.' });
      return;
    }
    const weather = await fetchDistrictWeather({
      district: district.trim().slice(0, 80),
      state: state.trim().slice(0, 80),
      lat: typeof lat === 'number' ? lat : undefined,
      lng: typeof lng === 'number' ? lng : undefined,
    });
    res.json({ weather });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Weather lookup failed.',
    });
  }
});

app.post('/api/agents/run', async (req: Request, res: Response) => {
  try {
    const { targetCase, existingCases, warehouses, triggeredByUid, agentSubset } = req.body ?? {};
    if (!targetCase || typeof targetCase.id !== 'string' || typeof triggeredByUid !== 'string') {
      res.status(400).json({ error: 'Valid targetCase and triggeredByUid are required.' });
      return;
    }
    if (!Array.isArray(warehouses)) {
      res.status(400).json({ error: 'warehouses array is required.' });
      return;
    }

    const result = await runSwarmOrchestration({
      targetCase,
      existingCases: Array.isArray(existingCases) ? existingCases : [],
      warehouses,
      triggeredByUid,
      agentSubset: Array.isArray(agentSubset) ? agentSubset : undefined,
    });

    res.json(result);
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('Swarm orchestration error:', classified.status, classified.message);
    res.status(classified.status).json({
      error: classified.message,
      temporaryUnavailable: classified.temporaryUnavailable,
    });
  }
});

app.post('/api/pip/chat', async (req: Request, res: Response) => {
  try {
    const { message, language, history, contextSummary } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'A non-empty message is required.' });
      return;
    }

    const reply = await askPipAssistant({
      message: message.trim().slice(0, 1000),
      language: (typeof language === 'string' ? language : 'en') as LanguageCode,
      history: Array.isArray(history) ? history : [],
      contextSummary: contextSummary ?? {
        activeCasesCount: 0,
        verifiedAssistanceCenters: [],
        sampleCaseStatuses: [],
      },
    });

    res.json({ reply });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('Pip assistant error:', classified.status, classified.message);
    res.status(classified.status).json({
      error: classified.message,
      temporaryUnavailable: classified.temporaryUnavailable,
    });
  }
});

app.post('/api/payments/demo-qr', (req: Request, res: Response) => {
  try {
    const { campaignCode, campaignTitle, amountInr } = req.body ?? {};
    const parsedAmount = Number(amountInr);
    if (
      typeof campaignCode !== 'string' ||
      !campaignCode.trim() ||
      !Number.isInteger(parsedAmount) ||
      parsedAmount < 10 ||
      parsedAmount > 10000000
    ) {
      res.status(400).json({ error: 'Valid campaignCode and integer amountInr (10 - 10,000,000) are required.' });
      return;
    }

    const nonce = crypto.randomBytes(4).toString('hex').toUpperCase();
    const demoReferenceId = `SAHAYA-DEMO-${nonce}`;
    const note = `DEMO-${campaignCode.trim().slice(0, 20)}`;
    const upiUri = `upi://pay?pa=sahayaone.demo@okaxis&pn=SAHAYA%20ONE%20DEMO&am=${parsedAmount}&cu=INR&tr=${demoReferenceId}&tn=${encodeURIComponent(
      `${note} ${typeof campaignTitle === 'string' ? campaignTitle.slice(0, 24) : ''}`.trim()
    )}`;

    res.json({
      mode: 'DEMO_QR_ONLY',
      disclaimer: 'Demonstration QR only. No real money is processed.',
      demoReferenceId,
      amountInr: parsedAmount,
      upiUri,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate Demo QR.',
    });
  }
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.resolve(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAHAYA ONE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SAHAYA ONE server:', err);
  process.exit(1);
});
