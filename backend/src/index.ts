import http from 'http';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { env, getAllowedOrigins } from './config/env';
import { prisma } from './lib/prisma';
import { initSocket } from './lib/socket';
import { adminRouter } from './routes/admin.routes';
import { webhookRouter } from './routes/webhook.routes';

const app = express();
const server = http.createServer(app);

initSocket(server);

const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
);

app.use(express.json({ limit: '5mb' }));

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.use('/webhook', webhookRouter);
app.use('/api', adminRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[server] Error:', err);
  const statusCode =
    err.message.includes('not configured') || err.message.includes('failed') ? 502 : 500;
  res.status(statusCode).json({
    error: err.message || 'Internal server error.',
  });
});

server.listen(env.PORT, () => {
  console.log(`[server] WhatsApp AI Agent backend listening on port ${env.PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[server] Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
