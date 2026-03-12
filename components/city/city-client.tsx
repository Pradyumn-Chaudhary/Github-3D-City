"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { CityLandCanvas, type AvatarType } from "@/components/city/github-city-canvas";
import type { GitHubCityPayload } from "@/lib/github/types";

type CityClientProps = {
  initialData: GitHubCityPayload;
};

type AvatarControl =
  | "up"
  | "down"
  | "left"
  | "right"
  | "jump"
  | "sprint"
  | "descend";

const CHUNK_SIZE = 80;
const DESKTOP_CHUNK_LIMIT = 140;

export function CityClient({ initialData }: CityClientProps) {
  const [walkMode, setWalkMode] = useState(false);
  const [flyMode, setFlyMode] = useState(false);
  const [avatarType, setAvatarType] = useState<AvatarType>("male");
  const [buildings, setBuildings] = useState(initialData.buildings);
  const [selectedUsername, setSelectedUsername] = useState<string | null>(
    initialData.anchorUsername ?? initialData.buildings[0]?.username ?? null
  );
  const [anchorUsername, setAnchorUsername] = useState<string | null>(
    initialData.anchorUsername ?? initialData.buildings[0]?.username ?? null
  );
  const [spawnCycle, setSpawnCycle] = useState(0);
  const [spawnFromGlobe, setSpawnFromGlobe] = useState(true);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string | null>(
    "Shared city loaded. No search yet, so avatar spawns on the sky globe above center."
  );
  const [loading, setLoading] = useState(false);
  const [hideTopHud, setHideTopHud] = useState(false);
  const [hideInfoCard, setHideInfoCard] = useState(true);
  const loadedChunkKeys = useRef(new Set<string>());
  const activeChunkKey = useRef<string | null>(null);
  const inFlightChunkLoads = useRef(new Map<string, Promise<void>>());
  const chunkSession = useRef(0);
  const chunkLimit = DESKTOP_CHUNK_LIMIT;
  const joystickPadRef = useRef<HTMLDivElement>(null);
  const joystickKnobRef = useRef<HTMLDivElement>(null);
  const joystickPointerId = useRef<number | null>(null);

  const selectedBuilding = useMemo(
    () => buildings.find((item) => item.username === selectedUsername) ?? null,
    [buildings, selectedUsername]
  );

  const mergeBuildings = useCallback((incoming: GitHubCityPayload["buildings"]) => {
    if (!incoming.length) {
      return;
    }
    setBuildings((prev) => {
      const map = new Map(prev.map((item) => [item.username, item]));
      incoming.forEach((item) => {
        map.set(item.username, item);
      });
      return [...map.values()];
    });
  }, []);

  const chunkCoords = (x: number, z: number): { cx: number; cz: number } => ({
    cx: Math.floor(x / CHUNK_SIZE),
    cz: Math.floor(z / CHUNK_SIZE)
  });
  const chunkKey = (cx: number, cz: number): string => `${cx}:${cz}`;
  const chunkCenter = (chunkIndex: number): number => chunkIndex * CHUNK_SIZE + CHUNK_SIZE / 2;

  const loadNearbyChunk = useCallback(
    async (cx: number, cz: number, force = false): Promise<void> => {
      const key = chunkKey(cx, cz);
      if (!force && loadedChunkKeys.current.has(key)) {
        return;
      }
      const inflight = inFlightChunkLoads.current.get(key);
      if (inflight) {
        await inflight;
        return;
      }

      const session = chunkSession.current;
      loadedChunkKeys.current.add(key);
      const request = (async () => {
        try {
          const x = chunkCenter(cx);
          const z = chunkCenter(cz);
          const response = await fetch(
            `/api/github-city?x=${encodeURIComponent(x)}&z=${encodeURIComponent(z)}&limit=${chunkLimit}`
          );
          if (!response.ok) {
            loadedChunkKeys.current.delete(key);
            return;
          }
          const payload = (await response.json()) as GitHubCityPayload;
          if (session !== chunkSession.current) {
            return;
          }
          mergeBuildings(payload.buildings);
        } catch {
          loadedChunkKeys.current.delete(key);
        }
      })().finally(() => {
        inFlightChunkLoads.current.delete(key);
      });

      inFlightChunkLoads.current.set(key, request);
      await request;
    },
    [chunkLimit, mergeBuildings]
  );

  const loadChunkNeighborhood = useCallback(
    (x: number, z: number, forceCenter = false): void => {
      const { cx, cz } = chunkCoords(x, z);
      const offsets: Array<[number, number]> = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ];
      offsets.forEach(([dx, dz], index) => {
        void loadNearbyChunk(cx + dx, cz + dz, forceCenter && index === 0);
      });
    },
    [loadNearbyChunk]
  );

  const emitAvatarControl = (control: AvatarControl, active: boolean): void => {
    if (typeof window === "undefined") {
      return;
    }
    window.dispatchEvent(new CustomEvent("avatar-control", { detail: { control, active } }));
  };

  const emitJoystick = (x: number, y: number, active: boolean): void => {
    if (typeof window === "undefined") {
      return;
    }
    window.dispatchEvent(new CustomEvent("avatar-joystick", { detail: { x, y, active } }));
  };

  const setJoystickKnob = (dx: number, dy: number): void => {
    if (!joystickKnobRef.current) {
      return;
    }
    joystickKnobRef.current.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  };

  const resetJoystick = useCallback(() => {
    joystickPointerId.current = null;
    setJoystickKnob(0, 0);
    emitJoystick(0, 0, false);
  }, []);

  const updateJoystick = useCallback(
    (clientX: number, clientY: number) => {
      const pad = joystickPadRef.current;
      if (!pad) {
        return;
      }
      const rect = pad.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const maxRadius = Math.min(rect.width, rect.height) * 0.33;
      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const distance = Math.hypot(dx, dy);
      if (distance > maxRadius && distance > 0.0001) {
        const factor = maxRadius / distance;
        dx *= factor;
        dy *= factor;
      }
      const normX = dx / maxRadius;
      const normY = -dy / maxRadius;
      setJoystickKnob(dx, dy);
      emitJoystick(normX, normY, true);
    },
    []
  );

  useEffect(
    () => () => {
      resetJoystick();
    },
    [resetJoystick]
  );

  useEffect(() => {
    if (!walkMode) {
      resetJoystick();
    }
  }, [resetJoystick, walkMode]);

  const controlHandlers = (control: AvatarControl) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      emitAvatarControl(control, true);
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      emitAvatarControl(control, false);
    },
    onPointerLeave: () => emitAvatarControl(control, false),
    onPointerCancel: () => emitAvatarControl(control, false)
  });

  async function searchUser(): Promise<void> {
    const username = query.trim().toLowerCase();
    if (!username) {
      setStatus("Enter a GitHub username.");
      return;
    }

    setLoading(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/github-city?username=${encodeURIComponent(username)}`);
      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as { error?: string } | null;
        setStatus(failure?.error ? `Lookup failed: ${failure.error}` : "GitHub lookup failed. Try again.");
        return;
      }

      const payload = (await response.json()) as GitHubCityPayload;
      if (!payload.buildings.length) {
        setStatus("No public profile data returned for that username.");
        return;
      }

      const anchor = payload.anchorUsername ?? username;
      const target = payload.buildings.find((item) => item.username === anchor) ?? payload.buildings[0];
      setBuildings(payload.buildings);
      setSelectedUsername(target.username);
      setHideInfoCard(true);
      setAnchorUsername(target.username);
      setSpawnFromGlobe(false);
      setWalkMode(false);
      setFlyMode(false);
      setSpawnCycle((prev) => prev + 1);
      loadedChunkKeys.current.clear();
      activeChunkKey.current = null;
      inFlightChunkLoads.current.clear();
      chunkSession.current += 1;
      loadChunkNeighborhood(payload.centerX, payload.centerZ, true);
      setStatus(`Jumped to @${target.username}. Respawn now uses this user building.`);
    } catch {
      setStatus("Network error while fetching user data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadedChunkKeys.current.clear();
    activeChunkKey.current = null;
    inFlightChunkLoads.current.clear();
    chunkSession.current += 1;
    loadChunkNeighborhood(initialData.centerX, initialData.centerZ, true);
  }, [initialData.centerX, initialData.centerZ, loadChunkNeighborhood]);

  const onAvatarMove = useCallback(
    (x: number, z: number) => {
      const { cx, cz } = chunkCoords(x, z);
      const key = chunkKey(cx, cz);
      if (activeChunkKey.current === key) {
        return;
      }
      activeChunkKey.current = key;
      loadChunkNeighborhood(x, z);
    },
    [loadChunkNeighborhood]
  );

  const onBuildingSelect = useCallback((username: string) => {
    setSelectedUsername(username);
    setHideInfoCard(false);
  }, []);

  return (
    <main className="canvasOnlyRoot">
      <section className="canvasWrap canvasMega">
        <CityLandCanvas
          buildings={buildings}
          anchorUsername={anchorUsername}
          spawnFromGlobe={spawnFromGlobe}
          selectedUsername={selectedUsername}
          onSelect={onBuildingSelect}
          walkMode={walkMode}
          flyMode={flyMode}
          avatarType={avatarType}
          spawnCycle={spawnCycle}
          onAvatarMove={onAvatarMove}
        />

        {hideTopHud ? (
          <button
            className="button buttonGhost hudToggleFloating"
            onClick={() => setHideTopHud(false)}
          >
            Show Menu
          </button>
        ) : null}

        {!hideTopHud ? (
          <div className="hudPanel hudTop">
            <div className="hudTopHeader">
              <h1 className="brand">GitHub City 3D</h1>
              <button
                className="button buttonGhost hudHideBtn"
                onClick={() => setHideTopHud(true)}
              >
                Hide
              </button>
            </div>
            <p className="subtitle">
              One giant world canvas. Without search you spawn from sky globe. After searching a
              user, you spawn from that user building.
            </p>

            <div className="searchRow">
              <input
                className="input"
                placeholder="Search username (e.g. torvalds)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !loading) {
                    void searchUser();
                  }
                }}
              />
              <button className="button" onClick={() => void searchUser()} disabled={loading}>
                {loading ? "..." : "Find"}
              </button>
            </div>

            <div className="modeRow">
              {/* <span className="modeBadge">Avatar</span> */}
              <button
                className={`button buttonGhost ${avatarType === "male" ? "buttonActive" : ""}`}
                onClick={() => setAvatarType("male")}
              >
                Male
              </button>
              <button
                className={`button buttonGhost ${avatarType === "female" ? "buttonActive" : ""}`}
                onClick={() => setAvatarType("female")}
              >
                Female
              </button>
            </div>

            <div className="modeRow">
              <button
                className="button buttonGhost"
                onClick={() => {
                  setWalkMode((prev) => {
                    const next = !prev;
                    if (!next) {
                      setFlyMode(false);
                    }
                    return next;
                  });
                }}
              >
                {walkMode ? "Orbit Mode" : "Walk Mode"}
              </button>
              <button
                className={`button buttonGhost ${flyMode ? "buttonActive" : ""}`}
                onClick={() => {
                  if (!walkMode) {
                    setStatus("Enable Walk Mode first, then turn on Fly Mode.");
                    return;
                  }
                  setFlyMode((prev) => !prev);
                }}
              >
                {flyMode ? "Fly ON" : "Fly OFF"}
              </button>
              <button
                className="button buttonGhost"
                onClick={() => {
                  setWalkMode(true);
                  setFlyMode(false);
                  setSpawnCycle((prev) => prev + 1);
                  setStatus(
                    spawnFromGlobe
                      ? "Respawned on the sky globe above center."
                      : "Respawned on selected user building."
                  );
                }}
              >
                Drop Again
              </button>
            </div>

            {status ? <p className="status">{status}</p> : null}
          </div>
        ) : null}

        {selectedBuilding && !hideInfoCard ? (
          <div className="hudPanel hudInfo">
            <div className="hudInfoHead">
              <h3>
                {selectedBuilding.displayName} @{selectedBuilding.username}
              </h3>
              <button
                className="hudInfoClose"
                aria-label="Close details"
                onClick={() => setHideInfoCard(true)}
              >
                &times;
              </button>
            </div>
            <div className="meta">
              <span className="chip">Repos: {selectedBuilding.repoCount}</span>
              <span className="chip">Contributions: {selectedBuilding.yearContributions}</span>
              <span className="chip">Active days: {selectedBuilding.activeContributionDays}</span>
            </div>
            <p className="hint">
              Width = repos, height = active days, side lights = yearly contributions.
            </p>
            <a
              href={selectedBuilding.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="hint"
            >
              Open GitHub Profile
            </a>
          </div>
        ) : null}

        <div className="legend">
          <strong>City Scene</strong>
          {walkMode
            ? flyMode
              ? "Fly mode: WASD/arrow move, Space up, Shift/Ctrl down, drag to rotate camera, wheel to zoom."
              : "Walk mode: arrow keys/WASD move, drag on city to rotate camera (or use Q/E), wheel/trackpad zoom."
            : "Orbit mode: drag to inspect the full city from above the sky globe."}
        </div>

        {walkMode ? (
          <div className="touchControls" onContextMenu={(event) => event.preventDefault()}>
            <div
              ref={joystickPadRef}
              className="joystickPad"
              onPointerDown={(event) => {
                event.preventDefault();
                joystickPointerId.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                updateJoystick(event.clientX, event.clientY);
              }}
              onPointerMove={(event) => {
                if (joystickPointerId.current !== event.pointerId) {
                  return;
                }
                updateJoystick(event.clientX, event.clientY);
              }}
              onPointerUp={(event) => {
                if (joystickPointerId.current !== event.pointerId) {
                  return;
                }
                event.currentTarget.releasePointerCapture(event.pointerId);
                resetJoystick();
              }}
              onPointerCancel={() => resetJoystick()}
            >
              <div className="joystickRing" />
              <div ref={joystickKnobRef} className="joystickKnob" />
            </div>
            <div className="touchActions">
              {!flyMode ? (
                <button className="touchActionBtn" {...controlHandlers("jump")}>
                  JUMP
                </button>
              ) : (
                <>
                  <button className="touchActionBtn" {...controlHandlers("jump")}>
                    UP
                  </button>
                  <button className="touchActionBtn" {...controlHandlers("descend")}>
                    DOWN
                  </button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
