# MedLink Remote Two-Laptop Demo Guide (Different Wi-Fi Networks)

This guide explains how to demonstrate live WebRTC video consultations between **two separate laptops on different Wi-Fi networks** using **Cloudflare Quick Tunnels** (HTTPS + WSS) without exposing PostgreSQL or Redis to the public internet.

---

## 1. Architecture & Security Guarantees

- **PostgreSQL & Redis stay private**: Only the HTTP/WebSocket ports (`3005`, `5173`, `5176`) are tunneled over HTTPS. Database credentials never leave the host machine.
- **Strict CORS & Auth**: The Express API and Socket.IO server enforce `CORS_ORIGINS`, Firebase ID token authentication, and `appointments` participant authorization (`join-encounter`).
- **TURN Relay**: Across two different Wi-Fi networks (symmetric NAT / college firewalls), Google STUN alone often fails (`ICE checking -> failed`). Configure **Cloudflare Realtime TURN** (recommended) or a static TURN provider in `services/api/.env` so `/v1/webrtc/credentials` returns valid relay credentials without exposing TURN secrets to the browser.

---

## 2. Configure TURN Credentials (`services/api/.env`)

Option A — **Turnix.io TURN (Configured & Recommended)**:
1. Add your Turnix API token to `services/api/.env` (never to frontend `.env` files):
   ```env
   TURNIX_API_TOKEN=<your-turnix-api-token>
   ```
   `GET /v1/webrtc/credentials` requests temporary 1-hour (`ttl: 3600`) STUN/TURN credentials from `POST https://turnix.io/api/v1/credentials/ice` and automatically omits `turn:localhost:3478` when Turnix is active.

Option B — **Cloudflare Realtime TURN**:
1. In the Cloudflare Dashboard → **Calls / Realtime** → **TURN Keys**, create a TURN key.
2. Add to `services/api/.env`:
   ```env
   CLOUDFLARE_ACCOUNT_ID=<your-account-id>
   CLOUDFLARE_TURN_KEY_ID=<your-turn-key-id>
   CLOUDFLARE_TURN_API_TOKEN=<your-turn-api-token>
   ```

Option B — **Static TURN Provider (e.g., Metered.ca)**:
```env
TURN_URLS=turn:a.relay.metered.ca:80,turn:a.relay.metered.ca:443?transport=tcp
TURN_USERNAME=<your-username>
TURN_CREDENTIAL=<your-credential>
```

> **Important**: `TURN_URL=turn:localhost:3478` only works on the same machine and will not relay traffic between two separate laptops.

---

## 3. Start Local Services & Public HTTPS Tunnels

Install `cloudflared` on the host Mac (`brew install cloudflared`), then run:

### Step A: Start two Vite frontends & the API locally
```bash
npm run dev
```
This runs:
- API + Socket.IO on `http://localhost:3005`
- Doctor Portal on `http://localhost:5173`
- Patient Portal on `http://localhost:5176`

### Step B: Open HTTPS tunnels (2-Tunnel Same-Origin Mode — Simplest)
Because `apps/doctor-web/vite.config.ts` and `apps/patient-web/vite.config.ts` proxy `/v1` and `/socket.io` (with `ws: true`) to `http://localhost:3005`, you only need **two** tunnels:

1. Tunnel for **Doctor Portal**:
   ```bash
   cloudflared tunnel --url http://localhost:5173
   ```
   Copy the generated URL, e.g. `https://doctor-demo.trycloudflare.com`.

2. Tunnel for **Patient Portal**:
   ```bash
   cloudflared tunnel --url http://localhost:5176
   ```
   Copy the generated URL, e.g. `https://patient-demo.trycloudflare.com`.

### Step C: Set Frontend & CORS Env Vars
In `apps/doctor-web/.env` and `apps/patient-web/.env`:
```env
VITE_API_URL=same-origin
```
In `services/api/.env` (allow both exact tunnel origins):
```env
CORS_ORIGINS=http://localhost:5173,http://localhost:5176,https://doctor-demo.trycloudflare.com,https://patient-demo.trycloudflare.com
```
Restart `npm run dev` so the updated `.env` values take effect.

*(Alternative 3-Tunnel Mode: expose `http://localhost:3005` with a 3rd `cloudflared` tunnel `https://api-demo.trycloudflare.com` and set `VITE_API_URL=https://api-demo.trycloudflare.com` in both frontend `.env` files.)*

---

## 4. Two-Laptop, Different-Wi-Fi Testing Procedure

1. **Laptop 1 (Doctor — Wi-Fi A)**:
   - Open `https://doctor-demo.trycloudflare.com` in Chrome.
   - Sign in with Email/Password as the Doctor (if using Google Sign-In, add the tunnel domain to Firebase Console → Authentication → Settings → Authorized domains).
2. **Laptop 2 (Patient — Wi-Fi B / Mobile Hotspot)**:
   - Open `https://patient-demo.trycloudflare.com` in Chrome.
   - Sign in with Email/Password as the Patient and book/open an upcoming appointment with that Doctor.
3. **Join the same encounter**:
   - On Laptop 1, click **Join Room** on the appointment (`https://doctor-demo.trycloudflare.com/consultation/<appointmentId>`).
   - Allow Camera & Microphone permissions when prompted.
   - Click **Ring Patient (Start Call)** if Patient hasn't joined yet, or wait for Patient.
   - On Laptop 2, accept the incoming call or click **Join Room** (`https://patient-demo.trycloudflare.com/consultation/<appointmentId>`), and allow Camera & Microphone.
4. **Verify two-way media & ICE**:
   - Confirm both laptops display live remote video and hear remote audio (avoid echo by using headphones or keeping laptops in separate rooms).
   - Open the **WebRTC Debugger** panel in either portal and verify:
     - `Socket.IO`: `Yes`
     - `Connection State`: `connected`
     - `ICE State`: `connected` or `completed`
     - `Video Frames Sent > 0` and `Video Frames Received > 0`
   - In browser DevTools console, confirm `[Doctor WebRTC] Selected candidate-pair:` / `[Patient WebRTC] Selected candidate-pair:` shows `localType` / `remoteType` (expect `relay` across strict NATs when TURN is active).
