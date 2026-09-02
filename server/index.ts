// MAISON ÉCLAT — application server.
//
// Replaces the old Vercel serverless functions. One container serves both the
// built SPA and the /api routes, which is what makes this deployable to plain
// Docker on EC2 with no platform-specific glue.

import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import checkoutRoute from './routes/checkout.js';
import verifyRoute from './routes/verify.js';
import webhookRoute from './routes/webhook.js';
import { isRazorpayConfigured } from './lib/razorpay.js';
import { isSupabaseConfigured } from './lib/supabase.js';

const app = express();
const port = Number(process.env.PORT ?? 3000);

// Behind an nginx/ALB hop, this makes req.protocol and req.ip truthful.
app.set('trust proxy', true);
app.disable('x-powered-by');

app.use(compression());

// ── API ───────────────────────────────────────────────────────────────────
// ORDER MATTERS. The webhook needs the raw, unparsed body to verify Razorpay's
// HMAC signature, so it is mounted before the JSON parser can touch it.
app.use('/api', express.raw({ type: 'application/json' }), webhookRoute);
app.use('/api', express.json({ limit: '64kb' }));
app.use('/api', checkoutRoute);
app.use('/api', verifyRoute);

/** Liveness probe — used by the Docker HEALTHCHECK and by Jenkins after deploy. */
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    payments: isRazorpayConfigured ? 'configured' : 'unconfigured',
    database: isSupabaseConfigured ? 'configured' : 'unconfigured',
  });
});

// Anything else under /api is a 404 — never fall through to index.html, or a
// typo'd endpoint returns 200 and a page of HTML to a fetch() call.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ── Static SPA ────────────────────────────────────────────────────────────
const here = path.dirname(fileURLToPath(import.meta.url));
// Compiled layout: dist-server/server/index.js → ../../dist
const clientDir = path.resolve(here, '../../dist');

app.use(
  express.static(clientDir, {
    // Vite fingerprints asset filenames, so they can be cached hard.
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

// Client-side routing fallback. Registered as plain middleware because Express 5
// no longer accepts a bare '*' path.
app.use((_req, res) => {
  res.sendFile(path.join(clientDir, 'index.html'));
});

app.listen(port, '0.0.0.0', () => {
  console.log(`[eclat] listening on :${port}`);
  if (!isRazorpayConfigured) console.warn('[eclat] Razorpay keys missing — checkout disabled.');
  if (!isSupabaseConfigured) console.warn('[eclat] Supabase keys missing — orders will not persist.');
});
