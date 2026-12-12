import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app.ts';

let app: ReturnType<typeof createApp> | null = null;

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!app) {
      app = createApp();
    }
    return app(req as never, res as never);
  } catch (err) {
    console.error('Vercel serverless handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error:
            err instanceof Error
              ? `Error al iniciar el servidor: ${err.message}`
              : 'Error al iniciar el servidor.',
        }),
      );
    }
  }
}
