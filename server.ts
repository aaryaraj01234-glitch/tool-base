import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleAiOcr,
  handleAiWrite,
  OpenRouterRequestError,
} from './lib/openrouter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/ai/write', async (req, res) => {
  try {
    const result = await handleAiWrite((req.body ?? {}) as Record<string, unknown>);
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof OpenRouterRequestError) {
      console.error(`[api/ai/write] OpenRouter error (${err.status}):`, err.message);
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('[api/ai/write] unexpected error');
    res.status(500).json({ error: 'An unexpected error occurred while generating text.' });
  }
});

app.post('/api/ai/ocr', async (req, res) => {
  try {
    const result = await handleAiOcr((req.body ?? {}) as Record<string, unknown>);
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof OpenRouterRequestError) {
      console.error(`[api/ai/ocr] OpenRouter error (${err.status}):`, err.message);
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('[api/ai/ocr] unexpected error');
    res.status(500).json({ error: 'An unexpected error occurred while analyzing the image.' });
  }
});

// Always return JSON for unknown /api/* routes instead of HTML/plain-text 404s
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Always return JSON if body parsing (e.g. malformed JSON or oversized upload) fails
app.use(
  (
    err: { status?: number; type?: string },
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (req.path.startsWith('/api/')) {
      const status = typeof err?.status === 'number' ? err.status : 400;
      const message =
        err?.type === 'entity.too.large'
          ? 'Uploaded data is too large. Please try a smaller image or shorter text.'
          : 'Invalid request payload.';
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tool Base server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
