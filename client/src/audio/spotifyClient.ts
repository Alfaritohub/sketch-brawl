import type { SpotifyTrackPayload } from '@sketch-brawl/shared';

const CLIENT_ID_KEY = 'sketch_brawl_spotify_client_id';
const TOKEN_KEY = 'sketch_brawl_spotify_token';
const EXPIRES_KEY = 'sketch_brawl_spotify_expires';
const VERIFIER_KEY = 'sketch_brawl_spotify_verifier';

export interface SpotifyUserProfile {
  displayName: string;
  id: string;
}

function randomString(len: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

async function sha256Base64Url(plain: string): Promise<string> {
  const data = new TextEncoder().encode(plain);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hash);
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export class SpotifyClient {
  public user: SpotifyUserProfile | null = null;
  public currentTrack: SpotifyTrackPayload | null = null;

  public getClientId(): string {
    const saved = localStorage.getItem(CLIENT_ID_KEY)?.trim();
    if (saved) return saved;
    const envId = (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim();
    return envId || '';
  }

  public setClientId(id: string): void {
    const clean = id.trim();
    if (clean) localStorage.setItem(CLIENT_ID_KEY, clean);
    else localStorage.removeItem(CLIENT_ID_KEY);
  }

  public getRedirectUri(): string {
    return `${window.location.origin}${window.location.pathname}`;
  }

  public getAccessToken(): string | null {
    const token = localStorage.getItem(TOKEN_KEY);
    const exp = Number(localStorage.getItem(EXPIRES_KEY) || '0');
    if (!token || Date.now() >= exp - 15000) return null;
    return token;
  }

  public isConnected(): boolean {
    return !!this.getAccessToken();
  }

  public logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    this.user = null;
  }

  public async loginWithSpotify(): Promise<void> {
    const clientId = this.getClientId();
    if (!clientId) {
      throw new Error('Ingresá tu Spotify Client ID primero (gratis en developer.spotify.com).');
    }
    const verifier = randomString(64);
    const challenge = await sha256Base64Url(verifier);
    sessionStorage.setItem(VERIFIER_KEY, verifier);

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: 'user-read-private user-library-read playlist-read-private',
      code_challenge_method: 'S256',
      code_challenge: challenge,
      redirect_uri: this.getRedirectUri(),
      state: 'sketchbrawl_sp'
    });
    window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
  }

  public async handleAuthCallbackIfPresent(): Promise<boolean> {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || state !== 'sketchbrawl_sp') {
      if (this.isConnected()) {
        await this.fetchProfile().catch(() => {});
      }
      return false;
    }

    const clientId = this.getClientId();
    const verifier = sessionStorage.getItem(VERIFIER_KEY);
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    window.history.replaceState({}, '', url.toString());

    if (!clientId || !verifier) return false;

    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.getRedirectUri(),
      code_verifier: verifier
    });

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return false;

    localStorage.setItem(TOKEN_KEY, data.access_token);
    localStorage.setItem(EXPIRES_KEY, String(Date.now() + (data.expires_in || 3600) * 1000));
    sessionStorage.removeItem(VERIFIER_KEY);
    await this.fetchProfile().catch(() => {});
    return true;
  }

  public async fetchProfile(): Promise<SpotifyUserProfile | null> {
    const token = this.getAccessToken();
    if (!token) return null;
    const res = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      if (res.status === 401) this.logout();
      return null;
    }
    const data = (await res.json()) as { display_name?: string; id?: string };
    this.user = { displayName: data.display_name || data.id || 'Spotify', id: data.id || '' };
    return this.user;
  }

  public async searchTracks(query: string): Promise<SpotifyTrackPayload[]> {
    const token = this.getAccessToken();
    if (!token) throw new Error('Conectá tu cuenta de Spotify para buscar por nombre, o pegá un link directo de Spotify.');
    const q = encodeURIComponent(query.trim());
    const res = await fetch(`https://api.spotify.com/v1/search?type=track&limit=6&q=${q}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      if (res.status === 401) this.logout();
      throw new Error(`Error Spotify API (${res.status})`);
    }
    const data = (await res.json()) as {
      tracks?: {
        items?: Array<{
          id: string;
          uri: string;
          name: string;
          preview_url: string | null;
          artists?: Array<{ name: string }>;
        }>;
      };
    };
    return (data.tracks?.items || []).map((t) => ({
      trackId: t.id,
      uri: t.uri,
      title: t.name,
      artist: (t.artists || []).map((a) => a.name).join(', ') || 'Spotify',
      previewUrl: t.preview_url || null,
      embedUrl: `https://open.spotify.com/embed/track/${t.id}?utm_source=generator&theme=0`
    }));
  }

  public async getSavedTracks(): Promise<SpotifyTrackPayload[]> {
    const token = this.getAccessToken();
    if (!token) return [];
    const res = await fetch('https://api.spotify.com/v1/me/tracks?limit=6', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        track?: {
          id: string;
          uri: string;
          name: string;
          preview_url: string | null;
          artists?: Array<{ name: string }>;
        };
      }>;
    };
    return (data.items || [])
      .map((item) => item.track)
      .filter((t): t is NonNullable<typeof t> => !!t && !!t.id)
      .map((t) => ({
        trackId: t.id,
        uri: t.uri,
        title: t.name,
        artist: (t.artists || []).map((a) => a.name).join(', ') || 'Spotify',
        previewUrl: t.preview_url || null,
        embedUrl: `https://open.spotify.com/embed/track/${t.id}?utm_source=generator&theme=0`
      }));
  }

  public extractTrackId(raw: string): string | null {
    const s = raw.trim();
    const uriMatch = s.match(/spotify:track:([A-Za-z0-9]+)/);
    if (uriMatch) return uriMatch[1];
    const urlMatch = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]+)/i);
    if (urlMatch) return urlMatch[1];
    return null;
  }

  public async resolveTrackFromUrl(raw: string): Promise<SpotifyTrackPayload | null> {
    const trackId = this.extractTrackId(raw);
    if (!trackId) return null;
    let title = 'Canción de Spotify';
    let artist = 'Spotify';
    try {
      const oembedRes = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/track/${trackId}`)}`);
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string };
        if (meta.title) title = meta.title;
      }
    } catch {
      // fallback title
    }
    return {
      trackId,
      uri: `spotify:track:${trackId}`,
      title,
      artist,
      previewUrl: null,
      embedUrl: `https://open.spotify.com/embed/track/${trackId}?utm_source=generator&theme=0`
    };
  }
}
