import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  applySync,
  authenticateToken,
  getAuthStatus,
  loginUser,
  registerUser,
  revokeToken,
  simulateRemoteDeviceConflict,
} from './server/store.ts';
import type { SyncRequestBody } from './src/shared/types.ts';

interface AuthenticatedRequest extends Request {
  auth?: {
    user: { id: string; email: string; name: string; workspace_id: string };
    device_id: string;
    token: string;
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const session = authenticateToken(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired device token.' });
    return;
  }
  req.auth = { ...session, token };
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Public auth status check (so UI can show Register vs Sign In cleanly)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    res.json(getAuthStatus());
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { email, password, name, device_id, device_name } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@') || email.length > 160) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (typeof device_id !== 'string' || device_id.length < 6) {
      res.status(400).json({ error: 'Missing device identifier.' });
      return;
    }
    try {
      const result = registerUser({
        email,
        password,
        name: typeof name === 'string' ? name : '',
        device_id,
        device_name: typeof device_name === 'string' ? device_name : 'Web Device',
      });
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
        return;
      }
      res.status(500).json({ error: 'Unable to create account.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password, device_id, device_name } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || typeof device_id !== 'string') {
      res.status(400).json({ error: 'Email, password, and device_id are required.' });
      return;
    }
    const result = loginUser({
      email,
      password,
      device_id,
      device_name: typeof device_name === 'string' ? device_name : 'Web Device',
    });
    if (!result) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    res.json(result);
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth?.token) {
      revokeToken(req.auth.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.auth!.user, device_id: req.auth!.device_id });
  });

  // Bidirectional outbox sync endpoint
  app.post('/api/sync', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as SyncRequestBody;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid sync payload.' });
      return;
    }
    try {
      const response = applySync(req.auth!.user.workspace_id, body, req.auth!.device_id);
      res.json(response);
    } catch {
      res.status(500).json({ error: 'Sync failed on server.' });
    }
  });

  // Helper endpoint to test conflict rejection UX with a real server-side edit from another device
  app.post('/api/sync/simulate-conflict', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { transaction_id } = req.body ?? {};
    const result = simulateRemoteDeviceConflict(
      req.auth!.user.workspace_id,
      typeof transaction_id === 'string' ? transaction_id : undefined
    );
    if (!result) {
      res.status(404).json({ error: 'No transaction found to modify.' });
      return;
    }
    res.json(result);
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
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
