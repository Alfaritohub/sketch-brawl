import http from 'node:http';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import colyseus from 'colyseus';
import wsTransport from '@colyseus/ws-transport';
const { Server } = colyseus;
const { WebSocketTransport } = wsTransport;
import { BrawlRoom } from './rooms/BrawlRoom.js';
import { getMemoryAudioTrack, saveAudioTrack } from './storage.js';

const PORT = Number(process.env.PORT || 2567);
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 } // 12 MB max custom track
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'sketch-brawl-server', uptime: Math.round(process.uptime()) });
});

app.post('/api/audio', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Falta el archivo de audio.' });
      return;
    }
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
    const publicBaseUrl = `${proto}://${host}`;

    const saved = await saveAudioTrack(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname,
      publicBaseUrl
    );
    res.json(saved);
  } catch (err) {
    console.error('[Audio Upload Error]', err);
    res.status(500).json({ error: 'No se pudo subir el audio.' });
  }
});

app.get('/api/audio/:id', (req, res) => {
  const track = getMemoryAudioTrack(req.params.id);
  if (!track) {
    res.status(404).json({ error: 'Pista no encontrada o expirada.' });
    return;
  }
  res.setHeader('Content-Type', track.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Accept-Ranges', 'bytes');
  res.send(track.buffer);
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    maxPayload: 2 * 1024 * 1024,
    pingInterval: 0,
    pingMaxRetries: 0
  })
});

gameServer.define('brawl', BrawlRoom);

httpServer.listen(PORT, () => {
  console.log(`[SKETCH BRAWL Server] Escuchando en http://localhost:${PORT} (Colyseus WS listo)`);
});
