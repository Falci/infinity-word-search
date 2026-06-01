import type { FoundWord } from "./found";

/** Browser-local persistence. The JWT in localStorage IS the Player identity — an
 * immutable bearer id (ADR-0012), written once at mint and never re-signed. */
const JWT_KEY = "iws.jwt";
const FOUND_KEY = "iws.found"; // FoundWord[] — own Finds with colour/points, browser-lifetime
const HELP_SEEN_KEY = "iws.helpSeen"; // set once the welcome/help dialog has been shown

export function loadJwt(): string | null {
  return localStorage.getItem(JWT_KEY);
}

export function saveJwt(jwt: string): void {
  localStorage.setItem(JWT_KEY, jwt);
}

/**
 * The Player's own Finds (ADR-0014): the browser-lifetime record that drives the Grid
 * highlights, the side panel, and the client-side per-Word "already found" guard. Reset
 * only by clearing storage, which yields a new Player.
 */
export function loadFoundWords(): FoundWord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FOUND_KEY) ?? "[]");
    return Array.isArray(raw) ? (raw as FoundWord[]) : [];
  } catch {
    return [];
  }
}

export function saveFoundWords(found: readonly FoundWord[]): void {
  localStorage.setItem(FOUND_KEY, JSON.stringify(found));
}

/** Whether the welcome/help dialog has been shown before (it auto-opens only once). */
export function loadHelpSeen(): boolean {
  return localStorage.getItem(HELP_SEEN_KEY) === "1";
}

export function saveHelpSeen(): void {
  localStorage.setItem(HELP_SEEN_KEY, "1");
}
