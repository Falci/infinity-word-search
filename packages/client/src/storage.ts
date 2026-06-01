/** Browser-local persistence. The JWT in localStorage IS the Player identity — an
 * immutable bearer id (ADR-0012), written once at mint and never re-signed. */
const JWT_KEY = "iws.jwt";
const FINDS_KEY = "iws.finds"; // own Finds, highlighted locally only (never others')

export function loadJwt(): string | null {
  return localStorage.getItem(JWT_KEY);
}

export function saveJwt(jwt: string): void {
  localStorage.setItem(JWT_KEY, jwt);
}

/** Global cell keys ("gx,gy") of the Player's own Finds, for local highlighting. */
export function loadOwnFindCells(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FINDS_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

export function saveOwnFindCells(cells: Set<string>): void {
  localStorage.setItem(FINDS_KEY, JSON.stringify([...cells]));
}
