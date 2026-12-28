import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { projectStore } from './storage/projectStore.js';
import { projectsRouter } from './routes/projects.js';
import { cloudRouter } from './routes/cloud.js';
import { fsRouter } from './routes/fs.js';
import { settingsRouter } from './routes/settings.js';
import { feedbackRouter } from './routes/feedback.js';
import { authRouter } from './routes/auth.js';
import { discoveryRouter } from './routes/discovery.js';
import { optimizerRouter } from './routes/optimizer.js';
import { aiRouter } from './routes/ai.js';
import { attachUserIfPresent } from './middleware/authMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true,
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(attachUserIfPresent);

  app.get('/api/health', (_req, res) => {
    const status = projectStore.getStatus();
    res.json({
      ok: true,
      service: 'glider-prompt-studio',
      storage: {
        mode: status.mode,
        connected: status.connected,
      },
      ai: {
        provider: config.ai.provider,
        model: config.ai.model,
        configured: Boolean(config.ai.endpointUrl),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/cloud', cloudRouter);
  app.use('/api/fs', fsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/discovery', discoveryRouter);
  app.use('/api/optimizer', optimizerRouter);
  app.use('/api/ai', aiRouter);

  // Serve built React frontend in production if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
