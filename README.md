# SKETCH BRAWL v2 — Cliente Modular (Vite + TS) + Servidor Autoritativo (Colyseus)

Arquitectura migrada desde el `index.html` monolítico con PeerJS a un **monorepo profesional** con:

- **`shared/`**: Motor de física, colisiones `40×40`, Parry, efectos de estado (2s), proyectiles e IA adaptativa del Jefe (`SEÑOR ABISAL`). Lo ejecutan igual el servidor Colyseus (Online) y el navegador (Offline).
- **`server/`**: Servidor **Node.js + Colyseus + Express** con salas por código de 6 caracteres, simulación autoritativa a 60 Hz, snapshots a 30 Hz y endpoint `POST /api/audio` para compartir la música del Host por HTTP (con soporte opcional para **Supabase Storage**).
- **`client/`**: Cliente **Vite + TypeScript + Canvas 2D** con interpolación suave para el invitado, editor de 3 capas (Cuerpo, Arma, Proyectil), preset **Douma (Stickman)**, mapa **Castillo Infinito**, **Coliseo Imperial** y modo **Arena Jefe**.

---

## 1. Probar en tu PC (Local)

Requiere **Node.js 18 o superior**.

```bash
npm install
npm run build:shared
```

En una terminal levantá el servidor Colyseus:
```bash
npm run dev:server
```

En otra terminal levantá el cliente Vite:
```bash
npm run dev:client
```

Abrí `http://localhost:5173`. El modo **Online Server** apunta por defecto a `ws://localhost:2567`.

---

## 2. Desplegar el Servidor GRATIS en Render

1. Subí toda esta carpeta al repositorio `Alfaritohub/sketch-brawl` en GitHub.
2. Entrá a [render.com](https://render.com) (plan gratis, sin tarjeta), tocá **New → Blueprint** y elegí tu repositorio `Alfaritohub/sketch-brawl`.
3. Render detectará automáticamente `render.yaml` y creará el servicio `sketch-brawl-server`.
4. Cuando termine el deploy, copiá tu URL pública (por ejemplo `https://sketch-brawl-server.onrender.com`). Tu URL WebSocket será:
   ```
   wss://sketch-brawl-server.onrender.com
   ```
5. *(Opcional — Supabase Storage)* Si querés que las canciones subidas persistan incluso cuando Render se duerme, creá un bucket público `sketch-brawl-audio` en Supabase y cargá `SUPABASE_URL` y `SUPABASE_SERVICE_KEY` en las *Environment Variables* de Render. Sin eso funciona igual usando la memoria del servidor.

---

## 3. Publicar el Cliente GRATIS en GitHub Pages

El repo ya incluye `.github/workflows/deploy-pages.yml`:

1. En tu repositorio de GitHub andá a **Settings → Pages** y en *Build and deployment → Source* cambiá a **GitHub Actions**.
2. En **Settings → Secrets and variables → Actions → Variables** creá una variable llamada:
   - Nombre: `VITE_SERVER_URL`
   - Valor: `wss://sketch-brawl-server.onrender.com` *(tu URL de Render)*
3. Hacé un push a `main` (o ejecutá el workflow manualmente desde la pestaña **Actions**). GitHub compilará `client/` con Vite y publicará el juego en `https://alfaritohub.github.io/sketch-brawl/`.

*(También podés cambiar la URL del servidor en vivo desde el cuadro de texto dentro del panel Online sin recompilar.)*
