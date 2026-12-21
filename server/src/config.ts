export const SERVER_CONFIG = {
  port: Number(process.env.PORT || 2567),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  maxAudioBytes: 12 * 1024 * 1024, // 12 MB
  maxWsPayloadBytes: 2 * 1024 * 1024, // 2 MB for 3-layer drawings
  tickRateHz: 60
} as const;

export function parseCorsOrigin(raw: string): boolean | string[] {
  if (raw === '*') return true;
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}
