/**
 * Current conditions for the masthead.
 *
 * From Open-Meteo (https://open-meteo.com): free, no API key, no account, and
 * no reader data leaves the site — the browser asks our own `/api/weather`,
 * which asks Open-Meteo for one fixed place and caches the answer.
 */

export const WEATHER_PLACE = {
  /** Shown to readers. */
  name: "Tahlequah",
  latitude: 35.9154,
  longitude: -94.97,
  timezone: "America/Chicago",
} as const;

/** How long one reading is served before Open-Meteo is asked again. */
export const WEATHER_TTL_SECONDS = 30 * 60;

export type WeatherIcon = "sun" | "moon" | "cloud-sun" | "cloud" | "fog" | "drizzle" | "rain" | "snow" | "storm";

export type Weather = {
  place: string;
  /** °F, rounded. */
  temperature: number;
  high: number;
  low: number;
  condition: string;
  icon: WeatherIcon;
};

/** WMO weather interpretation codes, as Open-Meteo reports them. */
export function describeWeatherCode(code: number, isDay: boolean): { condition: string; icon: WeatherIcon } {
  if (code === 0) return { condition: "Clear", icon: isDay ? "sun" : "moon" };
  if (code === 1 || code === 2) return { condition: "Partly cloudy", icon: isDay ? "cloud-sun" : "cloud" };
  if (code === 3) return { condition: "Overcast", icon: "cloud" };
  if (code === 45 || code === 48) return { condition: "Fog", icon: "fog" };
  if (code >= 51 && code <= 57) return { condition: "Drizzle", icon: "drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { condition: "Rain", icon: "rain" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { condition: "Snow", icon: "snow" };
  if (code >= 95) return { condition: "Thunderstorms", icon: "storm" };
  return { condition: "", icon: "cloud" };
}

type OpenMeteoResponse = {
  current?: { temperature_2m?: number; weather_code?: number; is_day?: number };
  daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
};

/** Turns an Open-Meteo forecast into what the masthead shows, or null if it is incomplete. */
export function parseOpenMeteo(data: OpenMeteoResponse): Weather | null {
  const temperature = data.current?.temperature_2m;
  const code = data.current?.weather_code;
  const high = data.daily?.temperature_2m_max?.[0];
  const low = data.daily?.temperature_2m_min?.[0];
  if (![temperature, code, high, low].every((n) => typeof n === "number" && Number.isFinite(n))) {
    return null;
  }
  return {
    place: WEATHER_PLACE.name,
    temperature: Math.round(temperature!),
    high: Math.round(high!),
    low: Math.round(low!),
    ...describeWeatherCode(code!, data.current?.is_day !== 0),
  };
}

export async function getWeather(): Promise<Weather | null> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(WEATHER_PLACE.latitude),
    longitude: String(WEATHER_PLACE.longitude),
    current: "temperature_2m,weather_code,is_day",
    daily: "temperature_2m_max,temperature_2m_min",
    temperature_unit: "fahrenheit",
    timezone: WEATHER_PLACE.timezone,
    forecast_days: "1",
  }).toString();

  try {
    const response = await fetch(url, {
      next: { revalidate: WEATHER_TTL_SECONDS },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    return parseOpenMeteo((await response.json()) as OpenMeteoResponse);
  } catch {
    // Weather is garnish: a slow or failed lookup must never cost a page.
    return null;
  }
}
