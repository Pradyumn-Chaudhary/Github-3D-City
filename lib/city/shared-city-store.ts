type PlacementRow = {
  username: string;
  x: number;
  z: number;
};

type D1QueryMeta = {
  changes?: number;
};

type D1InnerResult<T> = {
  success: boolean;
  results?: T[];
  meta?: D1QueryMeta;
  error?: string;
};

type D1ApiResponse<T> = {
  success: boolean;
  errors?: Array<{ message?: string }>;
  result?: Array<D1InnerResult<T>>;
};

export type CityPlacement = {
  username: string;
  cityX: number;
  cityZ: number;
};

const CITY_GRID_STEP = 10;
const CITY_MAX_COORD = 250;
const CITY_MIN_CENTER_DISTANCE = 8.5;

const d1AccountId = process.env.CLOUDFLARE_D1_ACCOUNT_ID?.trim() ?? "";
const d1DatabaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim() ?? "";
const d1ApiToken = process.env.CLOUDFLARE_D1_API_TOKEN?.trim() ?? "";
const d1Enabled = Boolean(d1AccountId && d1DatabaseId && d1ApiToken);

const localPlacementStore = new Map<string, CityPlacement>();
let schemaReady = false;

async function runD1Query<T extends Record<string, unknown>>(
  sql: string,
  params: Array<string | number> = []
): Promise<D1InnerResult<T>> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${d1AccountId}/d1/database/${d1DatabaseId}/query`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${d1ApiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ sql, params }),
    cache: "no-store"
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(`D1 HTTP ${response.status}${bodyText ? `: ${bodyText}` : ""}`);
  }

  const body = (await response.json()) as D1ApiResponse<T>;
  if (!body.success) {
    const message = body.errors?.[0]?.message ?? "Unknown D1 API error";
    throw new Error(message);
  }
  const first = body.result?.[0];
  if (!first) {
    return { success: true, results: [] };
  }
  if (!first.success) {
    throw new Error(first.error ?? "Unknown D1 query error");
  }
  return first;
}

async function ensureSchema(): Promise<void> {
  if (schemaReady) {
    return;
  }

  if (!d1Enabled) {
    schemaReady = true;
    return;
  }

  await runD1Query(
    `CREATE TABLE IF NOT EXISTS city_users (
      username TEXT PRIMARY KEY,
      x REAL NOT NULL,
      z REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`
  );
  await runD1Query("CREATE UNIQUE INDEX IF NOT EXISTS city_users_coords_idx ON city_users(x, z)");
  await runD1Query("CREATE INDEX IF NOT EXISTS city_users_x_idx ON city_users(x)");
  await runD1Query("CREATE INDEX IF NOT EXISTS city_users_z_idx ON city_users(z)");
  schemaReady = true;
}

function toPlacement(row: PlacementRow): CityPlacement {
  return {
    username: row.username,
    cityX: Number(row.x),
    cityZ: Number(row.z)
  };
}

export async function getPlacement(username: string): Promise<CityPlacement | null> {
  await ensureSchema();
  const key = username.trim().toLowerCase();
  if (!key) {
    return null;
  }

  if (!d1Enabled) {
    return localPlacementStore.get(key) ?? null;
  }

  const result = await runD1Query<PlacementRow>(
    "SELECT username, x, z FROM city_users WHERE username = ?1 LIMIT 1",
    [key]
  );
  const row = result.results?.[0];
  return row ? toPlacement(row) : null;
}

async function getAllPlacements(): Promise<CityPlacement[]> {
  await ensureSchema();
  if (!d1Enabled) {
    return [...localPlacementStore.values()];
  }
  const result = await runD1Query<PlacementRow>("SELECT username, x, z FROM city_users");
  return (result.results ?? []).map(toPlacement);
}

async function insertPlacement(username: string, cityX: number, cityZ: number): Promise<boolean> {
  await ensureSchema();
  const key = username.trim().toLowerCase();
  if (!key) {
    return false;
  }

  if (!d1Enabled) {
    if (localPlacementStore.has(key)) {
      return false;
    }
    const overlaps = [...localPlacementStore.values()].some((item) => {
      const dx = item.cityX - cityX;
      const dz = item.cityZ - cityZ;
      return dx * dx + dz * dz < CITY_MIN_CENTER_DISTANCE * CITY_MIN_CENTER_DISTANCE;
    });
    if (overlaps) {
      return false;
    }
    localPlacementStore.set(key, { username: key, cityX, cityZ });
    return true;
  }

  const result = await runD1Query(
    "INSERT OR IGNORE INTO city_users (username, x, z) VALUES (?1, ?2, ?3)",
    [key, cityX, cityZ]
  );
  if (Number(result.meta?.changes ?? 0) > 0) {
    return true;
  }
  const verify = await runD1Query<PlacementRow>(
    "SELECT username, x, z FROM city_users WHERE username = ?1 LIMIT 1",
    [key]
  );
  const row = verify.results?.[0];
  if (!row) {
    return false;
  }
  return Number(row.x) === cityX && Number(row.z) === cityZ;
}

function hashU32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function buildStride(seed: number, totalCells: number): number {
  if (totalCells <= 1) {
    return 1;
  }
  let stride = (seed % (totalCells - 1)) + 1;
  while (gcd(stride, totalCells) !== 1) {
    stride += 1;
    if (stride >= totalCells) {
      stride = 1;
    }
  }
  return stride;
}

function* randomizedCandidates(
  username: string,
  maxGrid: number
): Generator<{ gx: number; gz: number }> {
  const width = maxGrid * 2 + 1;
  const totalCells = width * width;
  const seed = hashU32(username);
  const start = seed % totalCells;
  const stride = buildStride(seed ^ 0x9e3779b9, totalCells);

  for (let i = 0; i < totalCells; i += 1) {
    const idx = (start + i * stride) % totalCells;
    const gx = (idx % width) - maxGrid;
    const gz = Math.floor(idx / width) - maxGrid;
    yield { gx, gz };
  }
}

function isAvailable(
  cityX: number,
  cityZ: number,
  occupied: CityPlacement[]
): boolean {
  if (Math.abs(cityX) > CITY_MAX_COORD || Math.abs(cityZ) > CITY_MAX_COORD) {
    return false;
  }
  const minSq = CITY_MIN_CENTER_DISTANCE * CITY_MIN_CENTER_DISTANCE;
  for (let i = 0; i < occupied.length; i += 1) {
    const dx = occupied[i].cityX - cityX;
    const dz = occupied[i].cityZ - cityZ;
    if (dx * dx + dz * dz < minSq) {
      return false;
    }
  }
  return true;
}

export async function ensurePlacement(username: string): Promise<CityPlacement> {
  const key = username.trim().toLowerCase();
  if (!key) {
    throw new Error("Username is required for placement.");
  }
  const existing = await getPlacement(key);
  if (existing) {
    return existing;
  }

  const occupied = await getAllPlacements();
  const maxGrid = Math.floor(CITY_MAX_COORD / CITY_GRID_STEP);
  for (const candidate of randomizedCandidates(key, maxGrid)) {
    const cityX = candidate.gx * CITY_GRID_STEP;
    const cityZ = candidate.gz * CITY_GRID_STEP;
    if (!isAvailable(cityX, cityZ, occupied)) {
      continue;
    }
    const inserted = await insertPlacement(key, cityX, cityZ);
    if (!inserted) {
      const latest = await getPlacement(key);
      if (latest) {
        return latest;
      }
      continue;
    }
    return { username: key, cityX, cityZ };
  }

  throw new Error("City is full. No available coordinate found.");
}

export async function getNearbyPlacements(
  centerX: number,
  centerZ: number,
  radius: number,
  limit: number
): Promise<CityPlacement[]> {
  await ensureSchema();
  const safeLimit = Math.max(1, Math.min(320, Math.floor(limit)));
  const safeRadius = Number.isFinite(radius) && radius > 0
    ? Math.max(20, Math.min(CITY_MAX_COORD * 2, Math.floor(radius)))
    : Math.max(80, Math.min(CITY_MAX_COORD * 2, Math.ceil(Math.sqrt(safeLimit) * CITY_GRID_STEP * 3)));
  const minX = centerX - safeRadius;
  const maxX = centerX + safeRadius;
  const minZ = centerZ - safeRadius;
  const maxZ = centerZ + safeRadius;

  if (!d1Enabled) {
    const all = [...localPlacementStore.values()];
    const nearby = all.filter(
      (item) =>
        item.cityX >= minX &&
        item.cityX <= maxX &&
        item.cityZ >= minZ &&
        item.cityZ <= maxZ
    );
    const source = nearby.length >= safeLimit ? nearby : all;
    return source
      .sort((a, b) => {
        const da = (a.cityX - centerX) ** 2 + (a.cityZ - centerZ) ** 2;
        const db = (b.cityX - centerX) ** 2 + (b.cityZ - centerZ) ** 2;
        return da - db;
      })
      .slice(0, safeLimit);
  }

  const boundedResult = await runD1Query<PlacementRow>(
    `SELECT username, x, z
     FROM city_users
     WHERE x BETWEEN ?1 AND ?2
       AND z BETWEEN ?3 AND ?4
     ORDER BY ((x - ?5) * (x - ?5)) + ((z - ?6) * (z - ?6))
     LIMIT ?7`,
    [minX, maxX, minZ, maxZ, centerX, centerZ, safeLimit]
  );
  const boundedRows = boundedResult.results ?? [];
  if (boundedRows.length >= safeLimit) {
    return boundedRows.map(toPlacement);
  }

  const fallbackResult = await runD1Query<PlacementRow>(
    `SELECT username, x, z
     FROM city_users
     ORDER BY ((x - ?1) * (x - ?1)) + ((z - ?2) * (z - ?2))
     LIMIT ?3`,
    [centerX, centerZ, safeLimit]
  );

  return (fallbackResult.results ?? []).map(toPlacement);
}

export function isD1Configured(): boolean {
  return d1Enabled;
}

export const CITY_MAX_BUILDING_WIDTH = 6.8;
