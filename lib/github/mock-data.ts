import { hashToColor, locationToLatLng } from "@/lib/github/location";
import type { GitHubCityBuilding, GitHubCityPayload } from "@/lib/github/types";

function hashInt(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h << 5) - h + seed.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

export function metricToSize(
  repoCount: number,
  activeContributionDays: number,
  yearContributions = 0
): {
  width: number;
  height: number;
  lightIntensity: number;
} {
  const width = Math.min(3.2, Math.max(0.46, 0.42 + Math.sqrt(repoCount + 1) * 0.17));
  const height = Math.min(11.8, Math.max(0.8, 0.8 + (activeContributionDays / 365) * 11));
  const lightIntensity = Math.min(
    3.1,
    Math.max(0.22, Math.log10(yearContributions + 10) * 0.68)
  );
  return { width, height, lightIntensity };
}

export function buildMockPayload(usernames: string[]): GitHubCityPayload {
  const unique = [...new Set(usernames.map((x) => x.trim()).filter(Boolean))];
  const buildings: GitHubCityBuilding[] = unique.map((username) => {
    const hash = hashInt(username);
    const repoCount = (hash % 220) + 3;
    const yearContributions = (hash % 6000) + 40;
    const activeContributionDays = (hash % 360) + 1;
    const { width, height, lightIntensity } = metricToSize(
      repoCount,
      activeContributionDays,
      yearContributions
    );
    const { lat, lng } = locationToLatLng(null, username);
    return {
      username,
      displayName: username,
      profileUrl: `https://github.com/${username}`,
      avatarUrl: `https://avatars.githubusercontent.com/${username}`,
      location: null,
      lat,
      lng,
      cityX: 0,
      cityZ: 0,
      repoCount,
      yearContributions,
      activeContributionDays,
      width,
      height,
      lightIntensity,
      color: hashToColor(username)
    };
  });

  return {
    buildings,
    generatedAt: new Date().toISOString(),
    isMock: true,
    anchorUsername: buildings[0]?.username ?? null,
    centerX: 0,
    centerZ: 0,
    radius: 0
  };
}
