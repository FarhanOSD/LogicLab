import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { IS_PROD, PORT } from './server/config.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { logicRouter } from './server/routes/logicRoutes.ts';
import { progressRouter } from './server/routes/progressRoutes.ts';
import { projectRouter } from './server/routes/projectRoutes.ts';
import { pseudocodeRouter } from './server/routes/pseudocodeRoutes.ts';

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Lightweight security headers (omit X-Frame-Options to preserve iframe preview support)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/projects', projectRouter);
  app.use('/api/projects', logicRouter);
  app.use('/api/projects', pseudocodeRouter);
  app.use('/api/progress', progressRouter);

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralized JSON error handler (never leaks stack traces to client)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const isSyntaxError = err instanceof SyntaxError && 'status' in err;
    if (isSyntaxError) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('[LogicLab Server Error]', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LogicLab server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LogicLab server:', err);
  process.exit(1);
});
