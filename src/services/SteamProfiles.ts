type PublicProfile = {avatar: string | null; displayName: string | null};
const unavailable: PublicProfile = {avatar:null,displayName:null};

/** Public profile lookup; never ships a Steam API key. Unavailable/private profiles use the UI fallback. */
export class SteamProfiles {
  private cache = new Map<string, { at: number; profile: PublicProfile }>();
  private pending = new Map<string, Promise<PublicProfile>>();
  constructor(private fetchFn: (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; text(): Promise<string> }>) {}
  async avatar(id: string): Promise<string | null> { return (await this.profile(id)).avatar; }
  profile(id: string): Promise<PublicProfile> {
    if (!/^\d{17}$/.test(id)) return Promise.resolve(unavailable);
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < (hit.profile.avatar || hit.profile.displayName ? 3600000 : 300000)) return Promise.resolve(hit.profile);
    const pending = this.pending.get(id); if (pending) return pending;
    const task = this.load(id).finally(() => this.pending.delete(id)); this.pending.set(id, task); return task;
  }
  private async load(id: string): Promise<PublicProfile> {
    let avatar: string | null = null;
    let displayName: string | null = null;
    try {
      const r = await this.fetchFn(`https://steamcommunity.com/profiles/${id}/?xml=1`, { signal: AbortSignal.timeout(7000) });
      if (r.ok) {
        const xml = await r.text();
        // Use the display name only when the response identifies the requested account.
        const profileId = /<steamID64>\s*(\d{17})\s*<\/steamID64>/.exec(xml)?.[1];
        if (profileId === id) {
          const name = /<steamID>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/steamID>/.exec(xml)?.[1]?.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
          if (name && !/^\d{17}$/.test(name)) displayName = name.slice(0, 100);
        }
        const raw = /<avatarMedium>\s*(?:<!\[CDATA\[)?(https:[^<\]]+)/.exec(xml)?.[1]?.trim();
        if (raw) { const u = new URL(raw); if (/^(avatars\.(steamstatic\.com|cloudflare\.steamstatic\.com|akamai\.steamstatic\.com|fastly\.steamstatic\.com)|steamcdn-a\.akamaihd\.net)$/.test(u.hostname)) avatar = u.href; }
      }
    } catch { /* missing avatar must not interrupt live telemetry */ }
    const profile={avatar,displayName};
    this.cache.set(id, {at:Date.now(),profile});
    while(this.cache.size>500)this.cache.delete(this.cache.keys().next().value!);
    return profile;
  }
}
