import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Please enter a topic or text to process.' });
      return;
    }

    const baseInstruction =
      TOOL_SYSTEM_PROMPTS[String(toolId)] ||
      'You are a helpful professional writing assistant. Produce clear, accurate, well-structured content.';

    const lengthGuide =
      length === 'Short'
        ? 'Keep the response concise (around 100-180 words).'
        : length === 'Long'
          ? 'Write a thorough, detailed response (around 450-700 words).'
          : 'Write a balanced medium-length response (around 220-380 words).';

    const systemInstruction = `${baseInstruction}\nTone: ${tone}.\nTarget language: ${language}.\n${lengthGuide}`;

    const userContent = extraContext
      ? `${prompt.trim()}\n\nAdditional details: ${String(extraContext).trim()}`
      : prompt.trim();

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userContent,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim() || '';
    if (!text) {
      res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
      return;
    }

    res.json({ text });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'An unexpected error occurred while generating text.';
    console.error('[api/ai/write] error:', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/ocr', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/png', mode = 'ocr' } = req.body ?? {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Please upload an image first.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const prompt =
      mode === 'describe'
        ? 'Provide a clear, detailed description and accessible alt-text for this image, including key visual elements, colors, composition, and any visible text.'
        : 'Extract and transcribe ALL text visible in this image accurately, preserving line breaks, headings, and table/list structure as closely as possible. If no text is found, clearly state that no readable text was detected.';

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: String(mimeType),
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim() || '';
    res.json({ text: text || 'No readable text detected in this image.' });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'An unexpected error occurred while analyzing the image.';
    console.error('[api/ai/ocr] error:', message);
    res.status(500).json({ error: message });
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
