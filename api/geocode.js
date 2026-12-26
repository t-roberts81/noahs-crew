const CLOUD_RUN_GEOCODE_FALLBACK =
  'https://noahs-crew-fgp4n4ik6a-ue.a.run.app/api/geocode';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const address = String(req.query?.address || '').trim();
  if (address.length < 2 || address.length > 120) {
    return res.status(400).json({ error: 'Please enter a valid city, state, or country.' });
  }

  const mapsApiKey = process.env.GOOGLE_MAPS_API_KEY || '';

  // If GOOGLE_MAPS_API_KEY is not configured in Vercel yet, proxy to the Cloud Run geocode endpoint
  if (!mapsApiKey) {
    try {
      const proxyResp = await fetch(
        `${CLOUD_RUN_GEOCODE_FALLBACK}?address=${encodeURIComponent(address)}`
      );
      const data = await proxyResp.json().catch(() => null);
      return res.status(proxyResp.status).json(
        data || { error: 'Could not look up that location right now. Please try again.' }
      );
    } catch {
      return res.status(502).json({
        error: 'Could not look up that location right now. Please try again.',
      });
    }
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      address
    )}&key=${encodeURIComponent(mapsApiKey)}`;
    const response = await fetch(url);
    const data = await response.json();

    if (data.status === 'OK' && Array.isArray(data.results) && data.results.length > 0) {
      const top = data.results[0];
      const lat = Number(top.geometry?.location?.lat);
      const lng = Number(top.geometry?.location?.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        // Round to 2 decimals (~1 km) to protect visitor privacy
        return res.status(200).json({
          lat: Math.round(lat * 100) / 100,
          lng: Math.round(lng * 100) / 100,
          formattedAddress: top.formatted_address || address,
        });
      }
    }

    if (data.status === 'ZERO_RESULTS') {
      return res.status(404).json({
        error:
          'We could not find that place. Try including a state or country (for example, "Uxbridge, MA").',
      });
    }

    return res.status(502).json({
      error: 'Could not look up that location right now. Please try again.',
    });
  } catch {
    return res.status(500).json({
      error: 'Could not look up that location right now. Please try again.',
    });
  }
}
