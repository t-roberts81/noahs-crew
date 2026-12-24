import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(__dirname, '.env'));
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple sliding-window in-memory IP rate limiter for /api/geocode
const GEOCODE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const GEOCODE_MAX_REQUESTS = 15;
const geocodeBuckets = new Map();

function checkGeocodeRateLimit(ip) {
  const now = Date.now();
  const key = ip || 'unknown';
  const timestamps = (geocodeBuckets.get(key) || []).filter(
    (t) => now - t < GEOCODE_WINDOW_MS
  );
  if (timestamps.length >= GEOCODE_MAX_REQUESTS) {
    geocodeBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  geocodeBuckets.set(key, timestamps);
  // Keep map bounded
  if (geocodeBuckets.size > 2000) {
    for (const [bucketKey, times] of geocodeBuckets.entries()) {
      if (times.every((t) => now - t >= GEOCODE_WINDOW_MS)) {
        geocodeBuckets.delete(bucketKey);
      }
    }
  }
  return true;
}

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'noahs-crew' });
});

// Narrow server-side Geocoding v4 proxy for approximate City/State pinning
app.get('/api/geocode', async (req, res) => {
  if (!checkGeocodeRateLimit(req.ip)) {
    return res
      .status(429)
      .json({ error: 'Too many location lookups. Please wait a few minutes and try again.' });
  }

  const address = typeof req.query?.address === 'string' ? req.query.address.trim() : '';
  if (address.length < 2 || address.length > 120) {
    return res.status(400).json({ error: 'Please enter a city, state, or country (2–120 characters).' });
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Location lookup is not configured on the server.' });
  }

  try {
    const upstream = new URL('https://geocode.googleapis.com/v4/geocode/address');
    upstream.searchParams.set('address.addressLines', address);

    const resp = await fetch(upstream, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'results.formattedAddress,results.location',
      },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res
        .status(resp.status)
        .json({ error: data?.error?.message || 'Unable to look up that location right now.' });
    }

    const first = Array.isArray(data?.results) ? data.results[0] : null;
    const rawLat = first?.location?.latitude;
    const rawLng = first?.location?.longitude;
    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) {
      return res.status(404).json({
        error:
          'We could not find that city or region. Try including a state or country (for example, "Uxbridge, MA").',
      });
    }

    // Round to 2 decimal places (~1 km) to protect exact-address privacy
    const lat = Math.round(rawLat * 100) / 100;
    const lng = Math.round(rawLng * 100) / 100;
    return res.status(200).json({
      lat,
      lng,
      formattedAddress:
        typeof first?.formattedAddress === 'string' ? first.formattedAddress : address,
    });
  } catch {
    return res.status(502).json({ error: 'Failed to reach the location lookup service.' });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir, { maxAge: '1h' }));

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) {
    return next();
  }
  return res.sendFile(path.join(distDir, 'index.html'), (err) => {
    if (err) next(err);
  });
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Noah's Crew listening on http://localhost:${port}`);
});
