import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { editLevelWithGemini, generateLevelWithGemini } from './server/levelGenerator.ts';
import type { LevelData } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '4mb' }));

  app.post('/api/dev/generate-level', async (req, res) => {
    try {
      const body = req.body as
        | {
            mode?: unknown;
            prompt?: unknown;
            spriteIds?: unknown;
            currentLevel?: unknown;
          }
        | undefined;
      const mode = body?.mode === 'edit' ? 'edit' : 'create';
      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length < 4) {
        res.status(400).json({ error: 'Please enter a mission description.' });
        return;
      }
      if (prompt.length > 4000) {
        res.status(400).json({ error: 'Mission prompt must be 4000 characters or less.' });
        return;
      }

      const spriteIds = Array.isArray(body?.spriteIds)
        ? body.spriteIds.filter((s): s is string => typeof s === 'string')
        : [];

      if (mode === 'edit') {
        if (!body?.currentLevel || typeof body.currentLevel !== 'object') {
          res.status(400).json({ error: 'Current level data is required for edit mode.' });
          return;
        }
        const level = await editLevelWithGemini(
          prompt,
          body.currentLevel as LevelData,
          spriteIds
        );
        res.json({ level });
        return;
      }

      const level = await generateLevelWithGemini(prompt, spriteIds);
      res.json({ level });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate level with Gemini.';
      console.error('AI Level Generator error:', err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
