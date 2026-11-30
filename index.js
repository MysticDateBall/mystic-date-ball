import express from 'express';
import cors from 'cors';
import 'dotenv/config';

const app = express();
app.use(cors());
app.use(express.json());

const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;
const PORT = process.env.PORT || 3000;

const PLACES_BASE = 'https://places.googleapis.com/v1/places';

const moodTypes = {
  reconnect: reconnect: ['wine_bar', 'bar'],
  laugh: ['comedy_club', 'bowling_alley', 'amusement_center'],
  relax: ['spa', 'massage', 'yoga_studio', 'park'],
  celebrate: ['bar', 'night_club'],
  stayin: ['bakery', 'grocery_store'],
  surprise: ['escape_room', 'bowling_alley', 'museum'],
  default: ['movie_theater', 'bowling_alley', 'museum', 'amusement_center']
};

function pickRandom(items) {
  if (!items?.length) return null;
  return items[Math.floor(Math.random() * items.length)];
}

function mapPlace(p) {
  if (!p) return null;
  return {
    id: p.id,
    name: p.displayName?.text || '',
    rating: p.rating ?? null,
    reviewCount: p.userRatingCount ?? null,
    price: p.priceLevel ? '$'.repeat(Number(String(p.priceLevel).replace('PRICE_LEVEL_', '')) || 0) : null,
    phone: p.nationalPhoneNumber || null,
    url: p.googleMapsUri || null,
    imageURL: null,
    distanceMeters: null,
    address: p.formattedAddress || null,
    categories: p.types || [],
    isClosed: p.currentOpeningHours?.openNow === false
  };
}

async function nearbySearch({ lat, lng, includedTypes, radius }) {
  const body = {
    includedTypes,
    maxResultCount: 10,
    locationRestriction: {
      circle: {
        center: { latitude: Number(lat), longitude: Number(lng) },
        radius: Number(radius)
      }
    },
    rankPreference: 'DISTANCE'
  };

  const response = await fetch(`${PLACES_BASE}:searchNearby`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.priceLevel,places.nationalPhoneNumber,places.googleMapsUri,places.types,places.currentOpeningHours'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Places error ${response.status}: ${text}`);
  }

  const data = await response.json();
  return data.places || [];
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, placesConfigured: Boolean(GOOGLE_PLACES_API_KEY) });
});

app.get('/api/random-date', async (req, res) => {
  try {
    if (!GOOGLE_PLACES_API_KEY) return res.status(500).json({ error: 'Missing GOOGLE_PLACES_API_KEY.' });

    const { lat, lng, style = 'either', radius = '8000', mood } = req.query;
    if (!lat || !lng) return res.status(400).json({ error: 'lat and lng are required.' });

    const foodTypes = style === 'fast_food'
      ? ['fast_food_restaurant', 'pizza_restaurant']
      : ['restaurant'];

    const activityTypes = moodTypes[mood] || moodTypes.default;

    const [foodPlaces, activityPlaces] = await Promise.all([
      nearbySearch({ lat, lng, includedTypes: foodTypes, radius }),
      nearbySearch({ lat, lng, includedTypes: activityTypes, radius })
    ]);

    res.json({
      food: mapPlace(pickRandom(foodPlaces)),
      activity: mapPlace(pickRandom(activityPlaces)),
      mood: mood || null
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => console.log(`Mystic Date Ball API on port ${PORT}`));
