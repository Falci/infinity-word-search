import type {
  FindRequest,
  FindResponse,
  SessionResponse,
  DailyResponse,
  BountyResponse,
  LeaderboardResponse,
  LeaderboardSubject,
  LeaderboardWindow,
} from "@iws/shared";

const BASE = "/api";

export async function mintSession(): Promise<SessionResponse> {
  const res = await fetch(`${BASE}/session`, { method: "POST" });
  if (!res.ok) throw new Error(`session mint failed: ${res.status}`);
  return res.json();
}

export async function submitFind(jwt: string, req: FindRequest): Promise<FindResponse> {
  const res = await fetch(`${BASE}/find`, {
    method: "POST",
    headers: { authorization: `Bearer ${jwt}`, "content-type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`find failed: ${res.status}`);
  return res.json();
}

export async function fetchDaily(): Promise<DailyResponse> {
  const res = await fetch(`${BASE}/daily`);
  return res.json();
}

export async function fetchBounty(): Promise<BountyResponse> {
  const res = await fetch(`${BASE}/bounty`);
  return res.json();
}

export async function fetchLeaderboard(
  subject: LeaderboardSubject,
  window: LeaderboardWindow = "all",
  n = 50,
): Promise<LeaderboardResponse> {
  const res = await fetch(`${BASE}/leaderboard?subject=${subject}&window=${window}&n=${n}`);
  return res.json();
}
