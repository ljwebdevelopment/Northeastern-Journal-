import { NextResponse } from "next/server";
import { getWeather, WEATHER_TTL_SECONDS } from "@/lib/weather";

/**
 * Current conditions for the masthead (components/layout/weather.tsx).
 *
 * Fetched by the browser after the page loads rather than during render, so a
 * slow weather service can never hold up a story.
 */
export const runtime = "nodejs";

export async function GET() {
  const weather = await getWeather();
  if (!weather) {
    return NextResponse.json(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(weather, {
    headers: {
      "Cache-Control": `public, s-maxage=${WEATHER_TTL_SECONDS}, stale-while-revalidate=${WEATHER_TTL_SECONDS}`,
    },
  });
}
