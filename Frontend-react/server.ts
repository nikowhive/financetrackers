import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const LARAVEL_API_URL = process.env.LARAVEL_API_URL || 'https://financetracker.walkershive.com';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Proxy all /api/* requests straight through to the real Laravel backend.
  app.use('/api', async (req: Request, res: Response) => {
    const targetUrl = `${LARAVEL_API_URL}/api${req.originalUrl.slice('/api'.length)}`;
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      if (hasBody) headers['Content-Type'] = 'application/json';

      const laravelRes = await fetch(targetUrl, {
        method: req.method,
        headers,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      });

      const text = await laravelRes.text();
      res.status(laravelRes.status);
      const contentType = laravelRes.headers.get('content-type');
      if (contentType) res.setHeader('Content-Type', contentType);
      res.send(text);
    } catch (err) {
      console.error('Laravel API proxy error:', err);
      res.status(502).json({ error: 'Unable to reach the API server.' });
    }
  });

  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioBooks server running on http://localhost:${PORT}`);
    console.log(`Proxying /api/* to Laravel at ${LARAVEL_API_URL}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
