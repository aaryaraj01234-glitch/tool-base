import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_TIMEOUT_MS = 45_000;

const ALLOWED_TONES = new Set([
  'Professional',
  'Casual',
  'Academic',
  'Persuasive',
  'Friendly',
  'Concise',
]);

const ALLOWED_LENGTHS = new Set(['Short', 'Medium', 'Long']);

const ALLOWED_LANGUAGES = new Set([
  'English',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Japanese',
  'Arabic',
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const MAX_PROMPT_LENGTH = 25_000;
const MAX_EXTRA_CONTEXT_LENGTH = 5_000;
const MAX_IMAGE_BASE64_LENGTH = 15_000_000;

class OpenRouterRequestError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'OpenRouterRequestError';
    this.status = status;
  }
}

function getOpenRouterApiKey(): string {
  const apiKey = (
    process.env.OPENROUTER_API_KEY ||
    process.env.OPEN_ROUTER_API_KEY ||
    process.env.OPENROUTER_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    throw new OpenRouterRequestError(
      'OpenRouter API key is not configured on the server. Add OPENROUTER_API_KEY in Settings -> Secrets and restart.',
      503
    );
  }
  return apiKey;
}

type OpenRouterMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    >;

interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: OpenRouterMessageContent;
}

interface OpenRouterResponsePayload {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    code?: number | string;
  };
}

const DEFAULT_TEXT_MODELS = [
  'openai/gpt-4o-mini',
  'openrouter/free',
  'nvidia/nemotron-3.5-lightning:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'meta/muse-ember-1.1:free',
];

const DEFAULT_VISION_MODELS = [
  'openai/gpt-4o-mini',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'meta/muse-ember-1.1:free',
  'openrouter/free',
];

function sanitizeProviderMessage(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .slice(0, 220)
    .trim();
}

function mergeSystemIntoUser(messages: OpenRouterMessage[]): OpenRouterMessage[] {
  const systemParts: string[] = [];
  const rest: OpenRouterMessage[] = [];
  for (const msg of messages) {
    if (msg.role === 'system' && typeof msg.content === 'string') {
      systemParts.push(msg.content);
    } else {
      rest.push(msg);
    }
  }
  if (systemParts.length === 0 || rest.length === 0) {
    return messages;
  }
  const prefix = `Instructions:\n${systemParts.join('\n')}\n\nUser Request:\n`;
  const first = rest[0];
  if (typeof first.content === 'string') {
    return [{ ...first, content: `${prefix}${first.content}` }, ...rest.slice(1)];
  }
  return [
    {
      ...first,
      content: [{ type: 'text', text: prefix }, ...first.content],
    },
    ...rest.slice(1),
  ];
}

function extractMessageText(payload: OpenRouterResponsePayload): string {
  const content = payload.choices?.[0]?.message?.content;
  let raw = '';
  if (typeof content === 'string') {
    raw = content;
  } else if (Array.isArray(content)) {
    raw = content
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .join('\n');
  }
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

async function callOpenRouter(
  messages: OpenRouterMessage[],
  candidateModels: Array<string | undefined>
): Promise<string> {
  const apiKey = getOpenRouterApiKey();
  const models = Array.from(
    new Set(
      candidateModels
        .map((m) => (typeof m === 'string' ? m.trim() : ''))
        .filter((m) => m.length > 0)
    )
  );

  const referer = (process.env.APP_URL || `http://localhost:${PORT}`).trim();
  let lastStatus = 502;
  let lastError = 'The AI service is temporarily unavailable. Please try again.';
  let sawPrivacyPolicyBlock = false;
  let sawInsufficientCredits = false;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OPENROUTER_TIMEOUT_MS);

    const requestMessages = model.toLowerCase().includes('gemma')
      ? mergeSystemIntoUser(messages)
      : messages;

    try {
      const response = await fetch(OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': referer,
          'X-Title': 'Tool Base',
        },
        body: JSON.stringify({
          model,
          messages: requestMessages,
          temperature: 0.7,
        }),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as OpenRouterResponsePayload;

      if (response.ok) {
        const text = extractMessageText(payload);
        if (text) {
          return text;
        }
        console.warn(`[openrouter] model=${model} returned empty content, trying fallback`);
        lastStatus = 502;
        lastError = 'The AI model returned an empty response. Please try again.';
        continue;
      }

      const providerDetail = sanitizeProviderMessage(payload.error?.message);
      console.warn(
        `[openrouter] model=${model} status=${response.status}${providerDetail ? ` detail=${providerDetail}` : ''}`
      );

      if (response.status === 401 || response.status === 403) {
        throw new OpenRouterRequestError(
          'OpenRouter authentication failed. Please check that OPENROUTER_API_KEY in Settings -> Secrets is valid and active.',
          502
        );
      }

      if (/data policy|privacy|guardrail/i.test(providerDetail)) {
        sawPrivacyPolicyBlock = true;
      }
      if (response.status === 402 || /insufficient credits|credits/i.test(providerDetail)) {
        sawInsufficientCredits = true;
      }

      if (response.status === 429) {
        lastStatus = 429;
        lastError = 'AI service rate limit reached. Please wait a moment and try again.';
      } else if (sawPrivacyPolicyBlock) {
        lastStatus = 502;
        lastError =
          'OpenRouter free models are blocked by your OpenRouter Privacy settings. Enable "Free model publication" at openrouter.ai/settings/privacy or add credits.';
      } else if (sawInsufficientCredits) {
        lastStatus = 502;
        lastError =
          'OpenRouter account has insufficient credits for paid models and free fallback models were unavailable. Please try again or check OpenRouter settings.';
      } else {
        lastStatus = 502;
        lastError = 'The AI service could not complete this request. Please try again.';
      }

      if (i < models.length - 1) {
        continue;
      }

      throw new OpenRouterRequestError(lastError, lastStatus);
    } catch (err: unknown) {
      if (err instanceof OpenRouterRequestError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        console.warn(`[openrouter] model=${model} timed out`);
        lastStatus = 504;
        lastError = 'The AI request timed out. Please try again.';
      } else {
        console.warn(`[openrouter] model=${model} network error`);
        lastStatus = 502;
        lastError = 'Unable to reach the AI service right now. Please try again.';
      }
      if (i === models.length - 1) {
        throw new OpenRouterRequestError(lastError, lastStatus);
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new OpenRouterRequestError(lastError, lastStatus);
}

const TOOL_SYSTEM_PROMPTS: Record<string, string> = {
  'essay-writer':
    'You are an expert academic essay writer. Write a well-structured, original, engaging essay with a clear introduction, thesis statement, organized body paragraphs, and a strong conclusion. Output clean readable text without unnecessary meta-commentary.',
  'content-improver':
    'You are an expert editor and copywriter. Rewrite the provided text so it is clearer, more compelling, natural, and engaging while preserving the core meaning. Output only the improved text.',
  'paragraph-writer':
    'You are a skilled writer. Write well-crafted, cohesive paragraphs on the given topic with strong topic sentences and smooth transitions. Output only the requested paragraphs.',
  'paragraph-completer':
    'You are a seamless co-writer. Continue and complete the user’s partial paragraph naturally, matching its exact tone, voice, and flow. Output the completed full paragraph.',
  'grammar-fixer':
    'You are a meticulous proofreader. Fix all grammar, spelling, punctuation, and awkward phrasing errors in the text while preserving the author’s original voice and meaning. First provide the corrected text, then optionally a brief bulleted list of key fixes if helpful.',
  'article-writer':
    'You are a senior publication writer. Write a comprehensive, SEO-friendly article with a compelling title, clear subheadings, actionable insights, and a concise takeaway section.',
  'story-generator':
    'You are a creative fiction author. Write a vivid, engaging short story with compelling characters, sensory detail, pacing, and a satisfying ending.',
  'cold-email-writer':
    'You are a B2B sales and outreach copywriter. Write a concise, high-converting cold email including a compelling Subject Line, personalized hook, clear value proposition, and low-friction call to action.',
  'blog-post-ideas':
    'You are a content strategist. Generate 10 creative, high-value blog post ideas with catchy titles and a brief 1-sentence angle for each.',
  'text-summarizer':
    'You are an expert summarizer. Distill the provided text into a crisp executive summary followed by key bullet-point takeaways. Be accurate and concise.',
  'paraphrasing-tool':
    'You are a precision rewriting specialist. Paraphrase the provided text completely using fresh vocabulary and sentence structures while preserving 100% of the factual meaning.',
  'linkedin-post':
    'You are a viral LinkedIn creator. Write an engaging LinkedIn post with a strong scroll-stopping hook, clean spacing for readability, practical insight, and a thoughtful discussion question at the end.',
  'youtube-script':
    'You are a YouTube scriptwriter. Write a high-retention video script including a catchy Title, 15-second Hook, structured main segments with brief visual cues, and an engaging outro CTA.',
  'instagram-caption':
    'You are a social media strategist. Write 3 distinct Instagram caption options (Short & Punchy, Storytelling, Question/Engagement) complete with relevant hashtags.',
  'resume-bullet':
    'You are an executive resume coach. Transform the input into 5 impactful, action-verb-led resume bullet points highlighting measurable achievements and skills.',
  'faq-generator':
    'You are a UX and product writer. Generate 6-8 clear, practical Frequently Asked Questions and concise, helpful answers based on the topic or context provided.',
  'product-description':
    'You are an e-commerce conversion copywriter. Write a persuasive product description with a headline, benefit-focused overview, and scannable feature bullets.',
  'ai-translator':
    'You are a native-level professional translator. Translate the provided text accurately and naturally into the requested target language, preserving nuance and tone. Output only the translation.',
  'business-name':
    'You are a branding specialist. Generate 15 memorable, brandable business name ideas grouped by style (Modern, Classic, Clever) with a 1-line tagline for each.',
  'email-writer':
    'You are a professional communications specialist. Write a polished, clear, and courteous email including a Subject Line, greeting, well-structured body, and sign-off.',
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/ai/write', async (req, res) => {
  try {
    const {
      toolId,
      prompt,
      tone = 'Professional',
      length = 'Medium',
      language = 'English',
      extraContext = '',
    } = req.body ?? {};

    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Please enter a topic or text to process.' });
      return;
    }

    const trimmedPrompt = prompt.trim();
    if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({
        error: `Input is too long. Please keep it under ${MAX_PROMPT_LENGTH.toLocaleString()} characters.`,
      });
      return;
    }

    const safeExtraContext =
      typeof extraContext === 'string' ? extraContext.trim().slice(0, MAX_EXTRA_CONTEXT_LENGTH) : '';
    const safeTone =
      typeof tone === 'string' && ALLOWED_TONES.has(tone) ? tone : 'Professional';
    const safeLength =
      typeof length === 'string' && ALLOWED_LENGTHS.has(length) ? length : 'Medium';
    const safeLanguage =
      typeof language === 'string' && ALLOWED_LANGUAGES.has(language) ? language : 'English';
    const safeToolId = typeof toolId === 'string' ? toolId.trim() : '';

    const baseInstruction =
      TOOL_SYSTEM_PROMPTS[safeToolId] ||
      'You are a helpful professional writing assistant. Produce clear, accurate, well-structured content.';

    const lengthGuide =
      safeLength === 'Short'
        ? 'Keep the response concise (around 100-180 words).'
        : safeLength === 'Long'
          ? 'Write a thorough, detailed response (around 450-700 words).'
          : 'Write a balanced medium-length response (around 220-380 words).';

    const systemInstruction = `${baseInstruction}\nTone: ${safeTone}.\nTarget language: ${safeLanguage}.\n${lengthGuide}`;

    const userContent = safeExtraContext
      ? `${trimmedPrompt}\n\nAdditional details: ${safeExtraContext}`
      : trimmedPrompt;

    const text = await callOpenRouter(
      [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userContent },
      ],
      [process.env.OPENROUTER_MODEL, ...DEFAULT_TEXT_MODELS]
    );

    res.json({ text });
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
    const { imageBase64, mimeType = 'image/png', mode = 'ocr' } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      res.status(400).json({ error: 'Please upload an image first.' });
      return;
    }

    if (imageBase64.length > MAX_IMAGE_BASE64_LENGTH) {
      res.status(400).json({ error: 'Image is too large. Please upload a smaller image (under 10 MB).' });
      return;
    }

    const rawMime =
      typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : 'image/png';
    const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a PNG, JPG, WebP, or GIF image.',
      });
      return;
    }

    const cleanBase64 = (
      imageBase64.includes(',') ? imageBase64.split(',').slice(1).join(',') : imageBase64
    ).replace(/\s+/g, '');

    if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      res.status(400).json({ error: 'Invalid image payload. Please upload the image again.' });
      return;
    }

    const safeMode = mode === 'describe' ? 'describe' : 'ocr';
    const prompt =
      safeMode === 'describe'
        ? 'Provide a clear, detailed description and accessible alt-text for this image, including key visual elements, colors, composition, and any visible text.'
        : 'Extract and transcribe ALL text visible in this image accurately, preserving line breaks, headings, and table/list structure as closely as possible. If no text is found, clearly state that no readable text was detected.';

    const dataUrl = `data:${normalizedMime};base64,${cleanBase64}`;

    const text = await callOpenRouter(
      [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
      [
        process.env.OPENROUTER_VISION_MODEL,
        process.env.OPENROUTER_MODEL,
        ...DEFAULT_VISION_MODELS,
      ]
    );

    res.json({ text: text || 'No readable text detected in this image.' });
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
