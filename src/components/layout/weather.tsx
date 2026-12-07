"use client";

import { useEffect, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Weather as WeatherData, WeatherIcon } from "@/lib/weather";

const ICONS: Record<WeatherIcon, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

/**
 * Today's weather in the masthead date bar: "Tahlequah 54° · Partly cloudy ·
 * H 61° L 42°". Renders nothing until it has a reading, and nothing at all if
 * the weather service is down — it never leaves an empty gap or an error.
 */
export function Weather({ className }: { className?: string }) {
  const [weather, setWeather] = useState<WeatherData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/weather", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: WeatherData | null) => setWeather(data))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!weather) return null;
  const Icon = ICONS[weather.icon];

  return (
    <span
      className={cn("inline-flex items-center gap-1.5", className)}
      title={`${weather.place}: ${weather.temperature}°F, ${weather.condition || "current conditions"}. High ${weather.high}°, low ${weather.low}°.`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
      <span>
        {weather.place}{" "}
        <span className="font-bold text-foreground">{weather.temperature}°F</span>
        {weather.condition && <span className="hidden xl:inline"> · {weather.condition}</span>}
        <span className="hidden xl:inline">
          {" "}
          · H {weather.high}° L {weather.low}°
        </span>
      </span>
    </span>
  );
}
