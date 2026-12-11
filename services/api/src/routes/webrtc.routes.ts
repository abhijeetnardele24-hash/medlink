import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import { authenticate } from "../middleware/auth";
import { logger } from "../logger";

const router = Router();

interface TurnixIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

interface TurnixResponse {
  iceServers?: TurnixIceServer[];
  expiresAt?: string;
}

function isValidIceServer(entry: any): entry is TurnixIceServer {
  if (!entry || typeof entry !== "object") return false;
  const hasUrls =
    (typeof entry.urls === "string" && entry.urls.trim().length > 0) ||
    (Array.isArray(entry.urls) && entry.urls.length > 0 && entry.urls.every((u: unknown) => typeof u === "string" && u.trim().length > 0));
  if (!hasUrls) return false;

  const urlList = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
  const needsAuth = urlList.some((u: string) => u.startsWith("turn:") || u.startsWith("turns:"));
  if (needsAuth) {
    return typeof entry.username === "string" && entry.username.length > 0 && typeof entry.credential === "string" && entry.credential.length > 0;
  }
  return true;
}

router.get("/credentials", authenticate, async (req: Request, res: Response) => {
  const servers: any[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  let hasDedicatedTurn = false;
  let expiresAt: string | undefined;

  // 1. Turnix.io ephemeral TURN credentials (primary external TURN provider)
  const turnixToken = process.env.TURNIX_API_TOKEN?.trim();
  if (turnixToken) {
    try {
      const turnixRes = await fetch("https://turnix.io/api/v1/credentials/ice", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${turnixToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 3600 }),
        signal: AbortSignal.timeout(10000),
      });

      if (turnixRes.ok) {
        const data = (await turnixRes.json()) as TurnixResponse;
        const parsedExpires = data?.expiresAt ? Date.parse(data.expiresAt) : NaN;
        const isNotExpired = Number.isNaN(parsedExpires) || parsedExpires > Date.now();
        const validServers = Array.isArray(data?.iceServers) ? data.iceServers.filter(isValidIceServer) : [];

        if (isNotExpired && validServers.length > 0) {
          servers.push(...validServers);
          expiresAt = data.expiresAt;
          hasDedicatedTurn = validServers.some((s) => {
            const list = Array.isArray(s.urls) ? s.urls : [s.urls];
            return list.some((u) => u.startsWith("turn:") || u.startsWith("turns:"));
          });
        } else {
          logger.warn(
            { validCount: validServers.length, hasExpiresAt: Boolean(data?.expiresAt) },
            "Turnix returned invalid or expired ICE server payload"
          );
        }
      } else {
        logger.warn({ status: turnixRes.status }, "Turnix credential request failed");
      }
    } catch (err: any) {
      logger.warn(
        { errorName: err?.name || "Error", message: err?.message || "Turnix fetch failed" },
        "Failed to fetch Turnix ICE credentials"
      );
    }
  }

  // 2. Cloudflare Realtime TURN (optional fallback if configured)
  const cfTurnKeyId = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const cfTurnApiToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (!hasDedicatedTurn && cfTurnKeyId && cfTurnApiToken) {
    try {
      const cfRes = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTurnKeyId)}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfTurnApiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ttl: 86400 }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (cfRes.ok) {
        const cfData = (await cfRes.json()) as { iceServers?: any[] };
        const validCf = Array.isArray(cfData.iceServers) ? cfData.iceServers.filter(isValidIceServer) : [];
        if (validCf.length > 0) {
          servers.push(...validCf);
          hasDedicatedTurn = true;
        }
      } else {
        logger.warn({ status: cfRes.status }, "Cloudflare TURN credential request failed");
      }
    } catch (err: any) {
      logger.warn(
        { errorName: err?.name || "Error", message: err?.message || "Cloudflare TURN fetch failed" },
        "Failed to fetch Cloudflare TURN credentials"
      );
    }
  }

  // 3. Self-hosted Coturn (HMAC-SHA1) or static-credential TURN provider
  // Never emit localhost TURN when Turnix/remote TURN is active or in production.
  const rawTurnUrls = (process.env.TURN_URLS || process.env.TURN_URL || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  const excludeLocalhost =
    hasDedicatedTurn ||
    process.env.NODE_ENV === "production" ||
    process.env.INCLUDE_LOCAL_TURN !== "true";
  const usableTurnUrls = excludeLocalhost
    ? rawTurnUrls.filter((u) => !u.includes("localhost") && !u.includes("127.0.0.1"))
    : rawTurnUrls;

  const turnSecret = process.env.TURN_STATIC_AUTH_SECRET || process.env.TURN_SECRET;
  const staticUsername = process.env.TURN_USERNAME?.trim();
  const staticCredential = process.env.TURN_CREDENTIAL?.trim();

  if (usableTurnUrls.length > 0) {
    if (turnSecret) {
      const expiry = Math.floor(Date.now() / 1000) + 86400;
      const userId = (req as any).user?.uid || "anonymous";
      const turnUsername = `${expiry}:${userId}`;
      const turnPassword = crypto
        .createHmac("sha1", turnSecret)
        .update(turnUsername)
        .digest("base64");

      servers.push({
        urls: usableTurnUrls.length === 1 ? usableTurnUrls[0] : usableTurnUrls,
        username: turnUsername,
        credential: turnPassword,
      });
      if (usableTurnUrls.some((u) => !u.includes("localhost") && !u.includes("127.0.0.1"))) {
        hasDedicatedTurn = true;
      }
    } else if (staticUsername && staticCredential) {
      servers.push({
        urls: usableTurnUrls.length === 1 ? usableTurnUrls[0] : usableTurnUrls,
        username: staticUsername,
        credential: staticCredential,
      });
      if (usableTurnUrls.some((u) => !u.includes("localhost") && !u.includes("127.0.0.1"))) {
        hasDedicatedTurn = true;
      }
    }
  }

  // 4. Last-resort public OpenRelay fallback only when no dedicated TURN succeeded
  if (!hasDedicatedTurn) {
    servers.push(
      { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
      { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
      { urls: "turn:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" },
      { urls: "turns:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" }
    );
  }

  res.json({
    iceServers: servers,
    ...(expiresAt ? { expiresAt } : {}),
  });
});

export default router;
