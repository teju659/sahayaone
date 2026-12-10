import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleAgentsRun,
  handleDemoQr,
  handleHealth,
  handlePipChat,
  handleWeatherCheck,
} from './server/apiHandlers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req: Request, res: Response) => {
  const result = await handleHealth();
  res.status(result.status).json(result.body);
});

app.post('/api/weather/check', async (req: Request, res: Response) => {
  const result = await handleWeatherCheck(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/agents/run', async (req: Request, res: Response) => {
  const result = await handleAgentsRun(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/pip/chat', async (req: Request, res: Response) => {
  const result = await handlePipChat(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/payments/demo-qr', async (req: Request, res: Response) => {
  const result = await handleDemoQr(req.body);
  res.status(result.status).json(result.body);
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrDisabled
          ? { hmr: false, ws: false }
          : { ws: { server: httpServer } }),
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SAHAYA ONE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SAHAYA ONE server:', err);
  process.exit(1);
});
