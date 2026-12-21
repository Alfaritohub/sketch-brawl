import http from 'node:http';
import express from 'express';
import cors from 'cors';
import colyseus from 'colyseus';
import wsTransport from '@colyseus/ws-transport';
import { SERVER_CONFIG, parseCorsOrigin } from './config.js';
import { createHttpRouter } from './routes/httpRoutes.js';
import { BrawlRoom } from './rooms/BrawlRoom.js';

const { Server } = colyseus;
const { WebSocketTransport } = wsTransport;

const app = express();
app.use(cors({ origin: parseCorsOrigin(SERVER_CONFIG.corsOrigin) }));
app.use(express.json({ limit: '4mb' }));
app.use(createHttpRouter());

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    maxPayload: SERVER_CONFIG.maxWsPayloadBytes,
    pingInterval: 0,
    pingMaxRetries: 0
  })
});

gameServer.define('brawl', BrawlRoom);

httpServer.listen(SERVER_CONFIG.port, () => {
  console.log(`[SKETCH BRAWL] Server ready on port ${SERVER_CONFIG.port} (${SERVER_CONFIG.tickRateHz}Hz)`);
});
