import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (!API_KEY) {
  console.error('Missing GEMINI_API_KEY environment variable.');
  process.exit(1);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '8mb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }));

app.post('/api/gemini', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || !Array.isArray(payload.contents) || !payload.systemInstruction) {
      return res.status(400).json({ error: 'Invalid AI request.' });
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000)
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      console.error('Gemini request failed:', upstream.status, data?.error?.status || 'upstream error');
      return res.status(502).json({ error: 'AI service is temporarily unavailable.' });
    }
    return res.json(data);
  } catch (err) {
    console.error('AI proxy error:', err.message);
    return res.status(502).json({ error: 'AI service is temporarily unavailable.' });
  }
});

app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`MARIVANTA server listening on ${PORT}`));
