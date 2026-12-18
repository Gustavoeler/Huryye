import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Dedicated module-scope v1beta client for Gemini TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
    retryOptions: {
      attempts: 1,
    },
  },
});

let ttsCooldownUntilMs = 0;

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('quota');
}

function recordRateLimitCooldown(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  const isDaily = /per day|daily/i.test(msg);
  ttsCooldownUntilMs = Date.now() + (isDaily ? 5 * 60 * 1000 : 60 * 1000);
}

const DISK_CACHE_DIR = path.join(os.tmpdir(), 'copamanager-tts-v7');
fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });

const ttsCache = new Map<string, Buffer>();
const inFlightRequests = new Map<string, Promise<Buffer>>();

async function synthesizeCalmMaleNarration(text: string): Promise<Buffer> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  'Native Brazilian Portuguese speaker, warm and energetic male voice like a friendly Brazilian football youtuber chatting with a friend. Natural conversational rhythm, fluid pronunciation, never robotic or stiff.',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'pt-BR',
              voice: 'Fenrir',
            },
          ],
        },
        store: false,
      }, { maxRetries: 0 });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Empty audio payload returned by TTS model.');
      }

      return Buffer.from(audio.data, 'base64');
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) {
        recordRateLimitCooldown(err);
        break;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to generate narration audio.');
}

async function synthesizeDrawAnnouncerVoice(text: string): Promise<Buffer> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  'Deep, firm, authoritative Brazilian male television sports anchor announcing an official football championship draw in Portuguese (pt-BR). Confident, crisp broadcast studio cadence with dramatic emphasis on club names.',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'pt-BR',
              voice: 'Charon',
            },
          ],
        },
        store: false,
      }, { maxRetries: 0 });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Empty audio payload returned by draw TTS model.');
      }

      return Buffer.from(audio.data, 'base64');
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) {
        recordRateLimitCooldown(err);
        break;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to generate draw announcer audio.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.post('/api/tutorial-tts', async (req: Request, res: Response) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const sceneId = typeof req.body?.sceneId === 'string' ? req.body.sceneId.trim() : 'SCENE';

    if (!rawText || rawText.length > 1800) {
      res.status(400).json({ error: 'Texto de narração inválido.' });
      return;
    }

    const cacheKey = crypto
      .createHash('sha256')
      .update(`flash-lite-tts-br-v7:${sceneId}:${rawText}`)
      .digest('hex');

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(cached);
      return;
    }

    const diskPath = path.join(DISK_CACHE_DIR, `${cacheKey}.wav`);
    try {
      const diskBuf = await fs.promises.readFile(diskPath);
      ttsCache.set(cacheKey, diskBuf);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(diskBuf);
      return;
    } catch {
      // Cache miss on disk
    }

    try {
      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = synthesizeCalmMaleNarration(rawText);
        inFlightRequests.set(cacheKey, pending);
      }

      const wavBuffer = await pending;
      ttsCache.set(cacheKey, wavBuffer);
      inFlightRequests.delete(cacheKey);
      void fs.promises.writeFile(diskPath, wavBuffer).catch(() => {});

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(wavBuffer);
    } catch (err) {
      inFlightRequests.delete(cacheKey);
      const message =
        err instanceof Error ? err.message : 'Não foi possível gerar a narração agora.';
      console.error('[tutorial-tts]', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/draw-tts', async (req: Request, res: Response) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!rawText || rawText.length > 1800) {
      res.status(400).json({ error: 'Texto de sorteio inválido.' });
      return;
    }

    const cacheKey = crypto
      .createHash('sha256')
      .update(`draw-charon-full-v2:${rawText}`)
      .digest('hex');

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(cached);
      return;
    }

    const diskPath = path.join(DISK_CACHE_DIR, `${cacheKey}.wav`);
    try {
      const diskBuf = await fs.promises.readFile(diskPath);
      ttsCache.set(cacheKey, diskBuf);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(diskBuf);
      return;
    } catch {
      // Cache miss on disk
    }

    if (Date.now() < ttsCooldownUntilMs) {
      res.status(429).json({ error: 'TTS rate limit cooldown active.' });
      return;
    }

    try {
      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = synthesizeDrawAnnouncerVoice(rawText);
        inFlightRequests.set(cacheKey, pending);
      }

      const wavBuffer = await pending;
      ttsCache.set(cacheKey, wavBuffer);
      inFlightRequests.delete(cacheKey);
      void fs.promises.writeFile(diskPath, wavBuffer).catch(() => {});

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(wavBuffer);
    } catch (err) {
      inFlightRequests.delete(cacheKey);
      const message =
        err instanceof Error ? err.message : 'Não foi possível gerar a locução do sorteio agora.';
      console.error('[draw-tts]', message);
      const statusCode =
        message.includes('429') || message.toLowerCase().includes('rate limit') ? 429 : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
