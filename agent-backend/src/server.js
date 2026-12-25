import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import assistantRoutes from './routes/assistantRoutes.js';
import { createRateLimiter } from './middleware/rateLimit.js';

const app = express();
const PORT = Number(process.env.PORT || 5055);
const ALLOWED_ORIGINS = String(
  process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// Security headers
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CORS: supports explicit list or "*" wildcard (reflects Origin so credentials work cleanly in browsers)
const allowAllOrigins = ALLOWED_ORIGINS.includes('*');
app.use(
  cors({
    origin: (origin, callback) => {
      if (allowAllOrigins || !origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true
  })
);

app.use(express.json({ limit: '10mb' }));

// Health check (not rate-limited)
app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'mayur-mehta-agent-backend',
    edition: 'level-1-free',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Rate limiter for agent endpoints
const maxPerMinute = Number(process.env.RATE_LIMIT_PER_MIN || 45);
app.use('/api/assistant', createRateLimiter({ maxPerMinute }), assistantRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    type: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// Global error handler
app.use((err, _req, res, _next) => {
  const status = err.status || (String(err.message || '').includes('CORS') ? 403 : 500);
  res.status(status).json({
    type: 'error',
    message: status === 500 ? 'Internal agent server error.' : err.message
  });
});

app.listen(PORT, () => {
  console.log(`[agent-backend] Running on http://localhost:${PORT} (Level 1 Free Edition)`);
});
