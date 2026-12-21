import crypto from 'node:crypto';

interface CachedAudio {
  buffer: Buffer;
  mimeType: string;
  name: string;
  createdAt: number;
}

const MAX_MEMORY_TRACKS = 16;
const memoryStore = new Map<string, CachedAudio>();

function cleanupMemoryStore(): void {
  if (memoryStore.size <= MAX_MEMORY_TRACKS) return;
  const entries = [...memoryStore.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt);
  while (memoryStore.size > MAX_MEMORY_TRACKS && entries.length > 0) {
    const oldest = entries.shift();
    if (oldest) memoryStore.delete(oldest[0]);
  }
}

export async function saveAudioTrack(
  buffer: Buffer,
  mimeType: string,
  originalName: string,
  publicBaseUrl: string
): Promise<{ id: string; url: string; name: string; provider: 'supabase' | 'memory' }> {
  const id = crypto.randomBytes(8).toString('hex');
  const cleanName = originalName.replace(/\.[^/.]+$/, '').slice(0, 48) || 'Música Host';
  const ext = originalName.includes('.') ? originalName.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'mp3' : 'mp3';

  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
  const supabaseBucket = process.env.SUPABASE_BUCKET || 'sketch-brawl-audio';

  if (supabaseUrl && supabaseKey) {
    const objectPath = `tracks/${id}.${ext}`;
    const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${supabaseBucket}/${objectPath}`;
    const res = await fetch(uploadEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${supabaseKey}`,
        apikey: supabaseKey,
        'Content-Type': mimeType || 'audio/mpeg',
        'x-upsert': 'true'
      },
      body: new Uint8Array(buffer)
    });

    if (res.ok) {
      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${supabaseBucket}/${objectPath}`;
      return { id, url: publicUrl, name: cleanName, provider: 'supabase' };
    }
    console.warn('[Storage] Supabase upload failed, falling back to memory:', res.status, await res.text());
  }

  memoryStore.set(id, { buffer, mimeType: mimeType || 'audio/mpeg', name: cleanName, createdAt: Date.now() });
  cleanupMemoryStore();
  return {
    id,
    url: `${publicBaseUrl.replace(/\/$/, '')}/api/audio/${id}`,
    name: cleanName,
    provider: 'memory'
  };
}

export function getMemoryAudioTrack(id: string): CachedAudio | undefined {
  return memoryStore.get(id);
}
