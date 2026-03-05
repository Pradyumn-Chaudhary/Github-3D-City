import {
  CITY_MAX_BUILDING_WIDTH,
  ensurePlacement,
  getNearbyPlacements,
  type CityPlacement
} from "@/lib/city/shared-city-store";
import { hashToColor, locationToLatLng } from "@/lib/github/location";
import { metricToSize } from "@/lib/github/mock-data";
import type { GitHubCityBuilding, GitHubCityPayload } from "@/lib/github/types";

type GitHubUserNode = {
  login: string;
  name: string | null;
  location: string | null;
  html_url: string;
  avatar_url: string;
  public_repos: number;
};

type BaseGitHubBuilding = Omit<GitHubCityBuilding, "cityX" | "cityZ">;

const DEFAULT_RADIUS = 140;
const DEFAULT_LIMIT = 160;
const MAX_USER_BATCH = 40;

const userCache = new Map<string, BaseGitHubBuilding | null>();

function sanitizeUsernames(usernames: string[]): string[] {
  return [...new Set(usernames.map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(
    0,
    MAX_USER_BATCH
  );
}

function createPayload(
  buildings: GitHubCityBuilding[],
  options?: {
    anchorUsername?: string | null;
    centerX?: number;
    centerZ?: number;
    radius?: number;
  }
): GitHubCityPayload {
  const centerX = options?.centerX ?? 0;
  const centerZ = options?.centerZ ?? 0;
  return {
    buildings,
    generatedAt: new Date().toISOString(),
    isMock: false,
    anchorUsername: options?.anchorUsername ?? null,
    centerX,
    centerZ,
    radius: options?.radius ?? DEFAULT_RADIUS
  };
}

function emptyPayload(centerX = 0, centerZ = 0, radius = DEFAULT_RADIUS): GitHubCityPayload {
  return createPayload([], { centerX, centerZ, radius, anchorUsername: null });
}

function githubHeaders(): HeadersInit {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    return {
      Accept: "application/vnd.github+json",
      "User-Agent": "github-city-3d",
      Authorization: `Bearer ${token}`
    };
  }
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "github-city-3d"
  };
}

function parseContributionCounts(svg: string): number[] {
  const counts: number[] = [];
  const regex = /data-count="(\d+)"/g;
  let match = regex.exec(svg);
  while (match) {
    counts.push(Number(match[1]));
    match = regex.exec(svg);
  }
  return counts;
}

function parseContributionLevels(markup: string): number[] {
  const levels: number[] = [];
  const dayCellRegex = /<td[^>]*data-date="[^"]+"[^>]*>/gi;
  let dayCellMatch = dayCellRegex.exec(markup);
  while (dayCellMatch) {
    const tag = dayCellMatch[0];
    const levelMatch = tag.match(/data-level="([0-4])"/i);
    if (levelMatch) {
      levels.push(Number(levelMatch[1]));
    }
    dayCellMatch = dayCellRegex.exec(markup);
  }
  return levels;
}

function parseContributionStats(markup: string): {
  yearContributions: number;
  activeContributionDays: number;
} {
  const counts = parseContributionCounts(markup);
  const levels = parseContributionLevels(markup);
  const ariaCounts = [...markup.matchAll(/aria-label="(\d+)\s+contributions?\s+on/gi)].map(
    (m) => Number(m[1])
  );
  const usableCounts = counts.length ? counts : ariaCounts;
  const headerMatch = markup.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const headerTotal = headerMatch?.[1] ? Number(headerMatch[1].replace(/,/g, "")) : 0;
  const yearContributions =
    headerTotal > 0 ? headerTotal : usableCounts.reduce((sum, count) => sum + count, 0);
  const activeContributionDays = usableCounts.length
    ? usableCounts.filter((count) => count > 0).length
    : levels.filter((level) => level > 0).length;
  return {
    yearContributions: Number.isFinite(yearContributions) ? yearContributions : 0,
    activeContributionDays: Number.isFinite(activeContributionDays) ? activeContributionDays : 0
  };
}

function normalizeGitHubUser(
  user: GitHubUserNode,
  yearContributions: number,
  activeContributionDays: number
): BaseGitHubBuilding {
  const repoCount = user.public_repos ?? 0;
  const { width, height, lightIntensity } = metricToSize(
    repoCount,
    activeContributionDays,
    yearContributions
  );
  const { lat, lng } = locationToLatLng(user.location, user.login);

  return {
    username: user.login.toLowerCase(),
    displayName: user.name ?? user.login,
    profileUrl: user.html_url,
    avatarUrl: user.avatar_url,
    location: user.location,
    lat,
    lng,
    repoCount,
    yearContributions,
    activeContributionDays,
    width: Math.min(CITY_MAX_BUILDING_WIDTH, width),
    height,
    lightIntensity: lightIntensity + Math.min(1.2, activeContributionDays / 365),
    color: hashToColor(user.login)
  };
}

async function fetchPublicContributions(
  username: string
): Promise<{ yearContributions: number; activeContributionDays: number }> {
  const response = await fetch(
    `https://github.com/users/${encodeURIComponent(username)}/contributions`,
    {
      headers: { "User-Agent": "github-city-3d" },
      cache: "force-cache"
    }
  );

  if (!response.ok) {
    return { yearContributions: 0, activeContributionDays: 0 };
  }

  const svg = await response.text();
  return parseContributionStats(svg);
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function fetchGitHubUserFromHtml(username: string): Promise<GitHubUserNode | null> {
  const response = await fetch(`https://github.com/${encodeURIComponent(username)}`, {
    headers: { "User-Agent": "github-city-3d" },
    cache: "force-cache"
  });
  if (!response.ok) {
    return null;
  }
  const html = await response.text();
  const displayName = html.match(/<span class="p-name[^"]*"[^>]*>([^<]+)<\/span>/i)?.[1]?.trim();
  const location = html.match(/itemprop="homeLocation"[^>]*>\s*([^<\n]+)\s*</i)?.[1]?.trim() ?? null;
  const escapedUsername = escapeRegExp(username);
  const repoMatch = new RegExp(
    `href="/${escapedUsername}\\?tab=repositories"[\\s\\S]{0,180}?<span[^>]*>([\\d,]+)<\\/span>`,
    "i"
  ).exec(html);
  const repoCountRaw = repoMatch?.[1]?.replace(/,/g, "");
  const publicRepos = repoCountRaw ? Number(repoCountRaw) : 0;
  return {
    login: username,
    name: displayName ?? username,
    location,
    html_url: `https://github.com/${username}`,
    avatar_url: `https://avatars.githubusercontent.com/${username}`,
    public_repos: Number.isFinite(publicRepos) ? publicRepos : 0
  };
}

async function fetchGitHubBaseBuilding(username: string): Promise<BaseGitHubBuilding | null> {
  const key = username.trim().toLowerCase();
  if (!key) {
    return null;
  }
  if (userCache.has(key)) {
    return userCache.get(key) ?? null;
  }

  const response = await fetch(`https://api.github.com/users/${encodeURIComponent(key)}`, {
    headers: githubHeaders(),
    cache: "force-cache"
  });

  let user: GitHubUserNode | null = null;
  if (response.ok) {
    user = (await response.json()) as GitHubUserNode;
  } else {
    user = await fetchGitHubUserFromHtml(key);
  }
  if (!user) {
    userCache.set(key, null);
    return null;
  }

  const contribution = await fetchPublicContributions(key);
  const normalized = normalizeGitHubUser(
    user,
    contribution.yearContributions,
    contribution.activeContributionDays
  );
  userCache.set(key, normalized);
  return normalized;
}

function attachPlacement(base: BaseGitHubBuilding, placement: CityPlacement): GitHubCityBuilding {
  return {
    ...base,
    cityX: placement.cityX,
    cityZ: placement.cityZ
  };
}

async function buildPayloadFromPlacements(
  placements: CityPlacement[],
  options: {
    anchorUsername: string | null;
    centerX: number;
    centerZ: number;
    radius: number;
  }
): Promise<GitHubCityPayload> {
  if (!placements.length) {
    return emptyPayload(options.centerX, options.centerZ, options.radius);
  }

  const baseResults = await Promise.all(
    placements.map((item) => fetchGitHubBaseBuilding(item.username))
  );
  const baseByUsername = new Map<string, BaseGitHubBuilding>();
  baseResults.forEach((base) => {
    if (base) {
      baseByUsername.set(base.username, base);
    }
  });

  const buildings = placements
    .map((placement) => {
      const base = baseByUsername.get(placement.username);
      return base ? attachPlacement(base, placement) : null;
    })
    .filter((item): item is GitHubCityBuilding => Boolean(item));

  return createPayload(buildings, {
    anchorUsername: options.anchorUsername,
    centerX: options.centerX,
    centerZ: options.centerZ,
    radius: options.radius
  });
}

export async function fetchCityPayload(rawUsernames: string[]): Promise<GitHubCityPayload> {
  const usernames = sanitizeUsernames(rawUsernames);
  if (!usernames.length) {
    return emptyPayload();
  }
  const placements = await Promise.all(usernames.map((username) => ensurePlacement(username)));
  return buildPayloadFromPlacements(placements, {
    anchorUsername: usernames[0] ?? null,
    centerX: placements[0]?.cityX ?? 0,
    centerZ: placements[0]?.cityZ ?? 0,
    radius: DEFAULT_RADIUS
  });
}

export async function fetchCityPayloadByCoordinate(
  centerX: number,
  centerZ: number,
  _radius = DEFAULT_RADIUS,
  limit = DEFAULT_LIMIT
): Promise<GitHubCityPayload> {
  const placements = await getNearbyPlacements(centerX, centerZ, 0, limit);
  return buildPayloadFromPlacements(placements, {
    anchorUsername: null,
    centerX,
    centerZ,
    radius: 0
  });
}

export async function fetchCityPayloadByUsername(
  username: string,
  _radius = DEFAULT_RADIUS,
  limit = DEFAULT_LIMIT
): Promise<GitHubCityPayload> {
  const key = username.trim().toLowerCase();
  if (!key) {
    return emptyPayload();
  }
  const anchorPlacement = await ensurePlacement(key);
  const nearby = await getNearbyPlacements(anchorPlacement.cityX, anchorPlacement.cityZ, 0, limit);
  const hasAnchor = nearby.some((item) => item.username === key);
  const placements = hasAnchor ? nearby : [anchorPlacement, ...nearby];

  const payload = await buildPayloadFromPlacements(placements, {
    anchorUsername: key,
    centerX: anchorPlacement.cityX,
    centerZ: anchorPlacement.cityZ,
    radius: 0
  });

  if (!payload.buildings.length) {
    return emptyPayload(anchorPlacement.cityX, anchorPlacement.cityZ, 0);
  }
  return payload;
}

export async function fetchCityPayloadByLatLng(
  lat: number,
  lng: number,
  limit = 20
): Promise<GitHubCityPayload> {
  const centerX = (Math.max(-180, Math.min(180, lng)) / 180) * 220;
  const centerZ = (Math.max(-90, Math.min(90, lat)) / 90) * 220;
  return fetchCityPayloadByCoordinate(centerX, centerZ, DEFAULT_RADIUS, Math.max(20, limit * 8));
}

export function getLocationKeyword(_lat: number, _lng: number): string {
  return "shared-city";
}

export async function fetchCityPayloadByLocationKeyword(
  _keyword: string,
  limit = 20
): Promise<GitHubCityPayload> {
  return fetchCityPayloadByCoordinate(0, 0, DEFAULT_RADIUS, Math.max(30, limit * 8));
}

export async function getInitialCityData(): Promise<GitHubCityPayload> {
  return fetchCityPayloadByCoordinate(0, 0, DEFAULT_RADIUS, DEFAULT_LIMIT);
}
