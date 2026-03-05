import {
  fetchCityPayload,
  fetchCityPayloadByCoordinate,
  fetchCityPayloadByLatLng,
  fetchCityPayloadByUsername
} from "@/lib/github/fetch-city-data";

export async function GET(req: Request): Promise<Response> {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get("username")?.trim().toLowerCase() ?? "";
    const usernamesCsv = searchParams.get("usernames");
    const xParam = searchParams.get("x");
    const zParam = searchParams.get("z");
    const radiusParam = searchParams.get("radius");
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");
    const limitParam = searchParams.get("limit");
    const parsedLimit = Number(limitParam ?? "160");
    const limit = Number.isFinite(parsedLimit)
      ? Math.max(20, Math.min(240, Math.floor(parsedLimit)))
      : 160;
    const parsedRadius = Number(radiusParam ?? "140");
    const radius = Number.isFinite(parsedRadius)
      ? Math.max(30, Math.min(280, Math.floor(parsedRadius)))
      : 140;

    if (username) {
      const payload = await fetchCityPayloadByUsername(username, radius, limit);
      return Response.json(payload);
    }

    if (xParam && zParam) {
      const x = Number(xParam);
      const z = Number(zParam);
      if (Number.isFinite(x) && Number.isFinite(z)) {
        const payload = await fetchCityPayloadByCoordinate(x, z, radius, limit);
        return Response.json(payload);
      }
    }

    if (latParam && lngParam) {
      const lat = Number(latParam);
      const lng = Number(lngParam);
      const latLngLimit = Number.isFinite(parsedLimit)
        ? Math.max(4, Math.min(24, Math.floor(parsedLimit)))
        : 14;

      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const payload = await fetchCityPayloadByLatLng(lat, lng, latLngLimit);
        return Response.json(payload);
      }
    }

    const usernames = [...(usernamesCsv ? usernamesCsv.split(",") : [])];

    const payload = usernames.length
      ? await fetchCityPayload(usernames)
      : await fetchCityPayloadByCoordinate(0, 0, radius, limit);
    return Response.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error";
    return Response.json({ error: message }, { status: 500 });
  }
}
