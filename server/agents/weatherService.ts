import type { WeatherConsideration } from '../../src/types/sahaya.ts';

const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  visakhapatnam: { lat: 17.6868, lng: 83.2185 },
  vijayawada: { lat: 16.5062, lng: 80.648 },
  guntur: { lat: 16.3067, lng: 80.4365 },
  kakinada: { lat: 16.9891, lng: 82.2475 },
  puri: { lat: 19.8135, lng: 85.8312 },
  cuttack: { lat: 20.4625, lng: 85.883 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  cuddalore: { lat: 11.748, lng: 79.7714 },
  wayanad: { lat: 11.6854, lng: 76.132 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  patna: { lat: 25.5941, lng: 85.1376 },
  guwahati: { lat: 26.1445, lng: 91.7362 },
  bhubaneswar: { lat: 20.2961, lng: 85.8245 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  bhopal: { lat: 23.2599, lng: 77.4126 },
};

function describeWmoCode(code: number): { condition: string; risk: 'LOW' | 'MODERATE' | 'HIGH' } {
  if (code >= 95) return { condition: 'Thunderstorm / Severe Squall', risk: 'HIGH' };
  if (code >= 80 || (code >= 63 && code <= 67)) return { condition: 'Heavy Rain / Showers', risk: 'HIGH' };
  if ((code >= 51 && code <= 61) || code === 71) return { condition: 'Light to Moderate Rain', risk: 'MODERATE' };
  if (code >= 45 && code <= 48) return { condition: 'Fog / Low Visibility', risk: 'MODERATE' };
  if (code >= 1 && code <= 3) return { condition: 'Partly Cloudy', risk: 'LOW' };
  return { condition: 'Clear / Dry', risk: 'LOW' };
}

export async function fetchDistrictWeather(params: {
  district: string;
  state: string;
  lat?: number;
  lng?: number;
}): Promise<WeatherConsideration> {
  const nowIso = new Date().toISOString();
  const key = params.district.trim().toLowerCase();
  const coords =
    typeof params.lat === 'number' && typeof params.lng === 'number'
      ? { lat: params.lat, lng: params.lng }
      : DISTRICT_COORDS[key];

  if (!coords) {
    return {
      condition: 'Coordinates unavailable for automated weather station lookup',
      riskLevel: 'UNKNOWN',
      sourceLabel: 'Simulated Contingency Advisory (No live coordinates configured)',
      advisory:
        'Live weather telemetry is unavailable for this location. Human coordinator must verify local road and weather conditions before approving vehicle dispatch.',
      checkedAt: nowIso,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      String(coords.lat)
    )}&longitude=${encodeURIComponent(
      String(coords.lng)
    )}&current=temperature_2m,precipitation,wind_speed_10m,weather_code&timezone=Asia%2FKolkata`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
    };

    const current = data.current;
    if (!current) {
      throw new Error('Missing current weather payload');
    }

    const wmo = describeWmoCode(current.weather_code ?? 0);
    const wind = current.wind_speed_10m ?? 0;
    const precip = current.precipitation ?? 0;
    const temp = current.temperature_2m ?? 0;

    const elevatedRisk = wind >= 40 || precip >= 10 ? 'HIGH' : wmo.risk;
    const advisory =
      elevatedRisk === 'HIGH'
        ? `Elevated weather hazard (${wmo.condition}, wind ${wind} km/h, precipitation ${precip} mm). Recommend waterproof tarpaulins, high-clearance vehicles, and local traffic verification by coordinator before dispatch.`
        : elevatedRisk === 'MODERATE'
        ? `Moderate conditions (${wmo.condition}, ${temp}°C, wind ${wind} km/h). Standard dispatch precautions apply; road-closure status is not supplied by weather feed and requires coordinator confirmation.`
        : `Observed weather is ${wmo.condition} (${temp}°C, wind ${wind} km/h). Note: Live road-closure telemetry is not connected; human coordinator must confirm route passability.`;

    return {
      condition: `${wmo.condition} · ${temp}°C · Wind ${wind} km/h · Rain ${precip} mm`,
      riskLevel: elevatedRisk,
      sourceLabel: `Live Open-Meteo Forecast (${params.district}, ${params.state})`,
      advisory,
      checkedAt: nowIso,
    };
  } catch {
    return {
      condition: 'Weather feed unreachable — Contingency check required',
      riskLevel: 'UNKNOWN',
      sourceLabel: 'Simulated Contingency Advisory (Live weather feed unreachable)',
      advisory:
        'Automated weather lookup could not connect. Do not assume clear roads; coordinator must confirm local weather and route access manually.',
      checkedAt: nowIso,
    };
  }
}
