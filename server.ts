import http from 'http';
import path from 'path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { createApp } from './src/server/app.ts';
import { startReminderScheduler } from './src/server/push.ts';
import { initRealtimeServer } from './src/server/realtime.ts';

dotenv.config();

const PORT = 3000;
const app = createApp();

async function startServer() {
  const httpServer = http.createServer(app);
  initRealtimeServer(httpServer);

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: {
          server: httpServer,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Cris Control Medicamentos listening on http://0.0.0.0:${PORT}`);
    startReminderScheduler();
  });
}

void startServer();
