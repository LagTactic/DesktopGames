// Real weather from Open-Meteo (free, no key). Coordinates are rounded to
// about 1 km before they leave your machine.

const CODES = {
  0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'foggy', 48: 'freezing fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains',
  80: 'light showers', 81: 'showers', 82: 'violent showers', 85: 'snow showers', 86: 'heavy snow showers',
  95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail',
};

export function kindOf(code) {
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([95, 96, 99].includes(code)) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 2) return 'cloudy';
  return 'clear';
}

export function intensityOf(code) {
  if ([51, 56, 61, 71, 77, 80].includes(code)) return 0.35;
  if ([55, 65, 67, 75, 82, 86, 96, 99].includes(code)) return 1;
  return 0.65;
}

export function normalize(data, now = Date.now()) {
  const c = data.current || {};
  const code = c.weather_code ?? 0;
  const offset = data.utc_offset_seconds || 0;
  const hhmm = (iso) => (typeof iso === 'string' ? iso.slice(11, 16) : null);
  // Hourly times are local to the location; find the ones still ahead of us.
  const localNow = new Date(now + offset * 1000).toISOString().slice(0, 16);
  const times = data.hourly?.time || [];
  const ahead = times.map((t, i) => i).filter((i) => times[i] > localNow).slice(0, 4);
  const chances = ahead.map((i) => data.hourly.precipitation_probability?.[i] ?? 0);
  const nextKinds = ahead.map((i) => kindOf(data.hourly.weather_code?.[i] ?? code));
  return {
    tempC: c.temperature_2m,
    feelsC: c.apparent_temperature,
    code,
    description: CODES[code] || 'unsettled',
    kind: kindOf(code),
    intensity: intensityOf(code),
    cloudCover: c.cloud_cover ?? 0,
    windKmh: c.wind_speed_10m ?? 0,
    isDay: c.is_day === 1,
    sunrise: hhmm(data.daily?.sunrise?.[0]),
    sunset: hhmm(data.daily?.sunset?.[0]),
    precipChance: chances.length ? Math.max(...chances) : null,
    nextKinds,
    fetchedAt: now,
  };
}

const cache = new Map();

export async function getWeather(lat, lon, fetchImpl = fetch) {
  lat = Math.round(lat * 100) / 100;
  lon = Math.round(lon * 100) / 100;
  const key = `${lat},${lon}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.fetchedAt < 4 * 60 * 1000) return hit;
  const base = process.env.LITTLE_WORLD_WEATHER_URL || 'https://api.open-meteo.com/v1/forecast';
  const q = new URLSearchParams({
    latitude: lat, longitude: lon,
    current: 'temperature_2m,apparent_temperature,weather_code,cloud_cover,wind_speed_10m,is_day',
    hourly: 'precipitation_probability,weather_code',
    daily: 'sunrise,sunset',
    forecast_days: '2',
    timezone: 'auto',
  });
  const res = await fetchImpl(`${base}?${q}`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`weather service returned ${res.status}`);
  const out = normalize(await res.json());
  cache.set(key, out);
  return out;
}

export async function geocode(name, fetchImpl = fetch) {
  const [city, ...rest] = name.split(',').map((s) => s.trim()).filter(Boolean);
  const q = new URLSearchParams({ name: city, count: '10', language: 'en', format: 'json' });
  const res = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?${q}`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`geocoding returned ${res.status}`);
  const results = (await res.json()).results || [];
  // "Portland, Oregon" -> prefer the result whose region matches the second part.
  const want = (rest[0] || '').toLowerCase();
  const hit = results.find((r) => want && [r.admin1, r.country, r.country_code]
    .some((v) => v && v.toLowerCase().startsWith(want))) || results[0];
  return hit ? { latitude: hit.latitude, longitude: hit.longitude, name: [hit.name, hit.admin1].filter(Boolean).join(', ') } : null;
}
