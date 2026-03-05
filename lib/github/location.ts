const LOCATION_HINTS: Record<string, { lat: number; lng: number }> = {
  india: { lat: 20.5937, lng: 78.9629 },
  usa: { lat: 39.8283, lng: -98.5795 },
  "united states": { lat: 39.8283, lng: -98.5795 },
  "new york": { lat: 40.7128, lng: -74.006 },
  london: { lat: 51.5074, lng: -0.1278 },
  berlin: { lat: 52.52, lng: 13.405 },
  paris: { lat: 48.8566, lng: 2.3522 },
  tokyo: { lat: 35.6762, lng: 139.6503 },
  seoul: { lat: 37.5665, lng: 126.978 },
  singapore: { lat: 1.3521, lng: 103.8198 },
  sydney: { lat: -33.8688, lng: 151.2093 },
  toronto: { lat: 43.6532, lng: -79.3832 },
  brazil: { lat: -14.235, lng: -51.9253 },
  lagos: { lat: 6.5244, lng: 3.3792 },
  dubai: { lat: 25.2048, lng: 55.2708 }
};

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function locationToLatLng(
  location: string | null,
  fallbackSeed: string
): { lat: number; lng: number } {
  const normalized = location?.toLowerCase().trim() ?? "";

  if (normalized) {
    const hit = Object.entries(LOCATION_HINTS).find(([key]) =>
      normalized.includes(key)
    );
    if (hit) {
      return hit[1];
    }
  }

  const hash = hashString(`${normalized}-${fallbackSeed}`);
  const lat = (hash % 160) - 80;
  const lng = (Math.floor(hash / 160) % 360) - 180;
  return { lat, lng };
}

export function hashToColor(seed: string): string {
  const hash = hashString(seed);
  const hue = hash % 360;
  return `hsl(${hue} 68% 58%)`;
}
