// ─────────────────────────────────────────────────────────────────────────────
// AI Professor — Backend Proxy Server
// Proxies Gemini API calls server-side so users in geo-restricted regions
// (e.g. Hong Kong, China) can access the service from anywhere in the world.
// ─────────────────────────────────────────────────────────────────────────────
import express from 'express';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8080;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.warn('⚠️  Warning: GEMINI_API_KEY environment variable is not set!');
}

// ── CORS preflight ────────────────────────────────────────────────────────────
app.options('/gemini-api/*', (req, res) => {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-goog-api-key',
  }).status(204).send();
});

// ── Gemini API Proxy ──────────────────────────────────────────────────────────
// Frontend calls /gemini-api/v1beta/... → this proxy forwards to
// generativelanguage.googleapis.com/v1beta/... with the server-side API key.
app.use('/gemini-api', (req, res) => {
  // Build the target URL, replacing any client-sent key with the server key
  const targetUrl = new URL('https://generativelanguage.googleapis.com' + req.path);
  const queryParams = new URLSearchParams(req.url.includes('?') ? req.url.split('?')[1] : '');
  for (const [key, val] of queryParams.entries()) {
    if (key !== 'key') targetUrl.searchParams.set(key, val);
  }
  targetUrl.searchParams.set('key', GEMINI_API_KEY || '');

  const options = {
    hostname: 'generativelanguage.googleapis.com',
    path: targetUrl.pathname + targetUrl.search,
    method: req.method,
    headers: {
      'Content-Type': req.headers['content-type'] || 'application/json',
      'Accept': req.headers['accept'] || '*/*',
    },
  };

  const proxyReq = https.request(options, (proxyRes) => {
    const responseHeaders = {
      ...proxyRes.headers,
      'Access-Control-Allow-Origin': '*',
    };
    res.writeHead(proxyRes.statusCode || 200, responseHeaders);
    // Pipe streaming and non-streaming responses
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    console.error('Proxy error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Proxy error: ' + err.message });
    }
  });

  // Pipe the request body (for POST requests with JSON payload)
  req.pipe(proxyReq, { end: true });
});

// ── Static React App ──────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'dist')));

// SPA fallback — serve index.html for all frontend routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ AI Professor server running on port ${PORT}`);
});
