import { Router } from 'express';
import multer from 'multer';
import { SERVER_CONFIG } from '../config.js';
import { getMemoryAudioTrack, saveAudioTrack } from '../storage.js';

export function createHttpRouter(): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: SERVER_CONFIG.maxAudioBytes }
  });

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'sketch-brawl-server',
      uptime: Math.round(process.uptime())
    });
  });

  router.post('/api/audio', upload.single('audio'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Falta el archivo de audio.' });
        return;
      }
      if (req.file.mimetype && !req.file.mimetype.startsWith('audio/')) {
        res.status(400).json({ error: 'El archivo debe ser de tipo audio.' });
        return;
      }
      const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
      const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${SERVER_CONFIG.port}`;
      const saved = await saveAudioTrack(
        req.file.buffer,
        req.file.mimetype,
        req.file.originalname,
        `${proto}://${host}`
      );
      res.json(saved);
    } catch (err) {
      console.error('[Audio Upload Error]', err);
      res.status(500).json({ error: 'No se pudo subir el audio.' });
    }
  });

  router.get('/api/audio/:id', (req, res) => {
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

  return router;
}
