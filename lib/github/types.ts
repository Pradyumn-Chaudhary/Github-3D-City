export type GitHubCityBuilding = {
  username: string;
  displayName: string;
  profileUrl: string;
  avatarUrl: string;
  location: string | null;
  lat: number;
  lng: number;
  cityX: number;
  cityZ: number;
  repoCount: number;
  yearContributions: number;
  activeContributionDays: number;
  height: number;
  width: number;
  lightIntensity: number;
  color: string;
};

export type GitHubCityPayload = {
  buildings: GitHubCityBuilding[];
  generatedAt: string;
  isMock: boolean;
  anchorUsername: string | null;
  centerX: number;
  centerZ: number;
  radius: number;
};
