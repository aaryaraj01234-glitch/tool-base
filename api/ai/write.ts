import { handleAiWrite, OpenRouterRequestError } from '../../lib/openrouter.ts';

interface ServerlessReq {
  method?: string;
  body?: unknown;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    let body: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      body = JSON.parse(req.body || '{}') as Record<string, unknown>;
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as Record<string, unknown>;
    }

    const result = await handleAiWrite(body);
    res.status(200).json(result);
  } catch (err: unknown) {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (err instanceof OpenRouterRequestError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('[api/ai/write] unexpected error');
    res.status(500).json({ error: 'An unexpected error occurred while generating text.' });
  }
}
