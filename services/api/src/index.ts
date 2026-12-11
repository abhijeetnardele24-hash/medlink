import * as fs from 'fs';
import * as path from 'path';

// Ensure .env is loaded before anything else
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  envContent.split("\n").forEach((line: string) => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let val = match[2] || "";
      val = val.replace(/^['"]|['"]$/g, "");
      process.env[match[1]] = val;
    }
  });
}

import { createServer as createHttpServer } from "http";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createSocketRedisAdapter } from "./redis";
import { createServer } from "./server";
import { closeDatabasePool, verifyDatabaseConnection } from "./postgres";
import { getFirebaseAdmin } from "./firebase";
import { getDb } from "./db";
import { users, encounters, appointments, patients, doctors } from "./db/schema";
import { eq } from "drizzle-orm";
import { startReminderCron } from "./cron/reminders";
import { setIo } from "./socket/server";
import { emitNotification } from "./socket/emitter";

// Start reminder cron
startReminderCron();

// Routes are mounted inside server.ts (createServer)

const port = parseInt(process.env.PORT ?? "3000", 10);
const app = createServer();
const httpServer = createHttpServer(app);

const allowedSocketOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean)
  : ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175", "http://localhost:5176", "http://localhost:3001"];

// Socket.io WebRTC Signalling Server
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      const isDevTunnel =
        process.env.NODE_ENV !== "production" &&
        Boolean(origin && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin));
      if (!origin || allowedSocketOrigins.includes(origin) || isDevTunnel) {
        callback(null, true);
      } else {
        callback(new Error(`Socket CORS: origin '${origin}' not allowed`));
      }
    },
    credentials: true,
  }
});

// Configure horizontal scaling adapter via Redis if available
const socketAdapter = createSocketRedisAdapter();
if (socketAdapter) {
  io.adapter(socketAdapter);
  console.log("[Socket.io] Redis adapter attached for horizontal scaling");
} else {
  console.log("[Socket.io] Using default in-memory adapter (single-node mode)");
}

setIo(io);

io.use(async (socket, next) => {
  if (process.env.TEST_BYPASS_AUTH === "true") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("CRITICAL SECURITY ERROR: TEST_BYPASS_AUTH is active in production environment");
    }
    socket.data.userId = socket.handshake.headers["x-user-id"] || "test-id";
    socket.data.joinedEncounters = new Set<string>();
    return next();
  }

  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Authentication error: No token provided"));
  
  try {
    const decodedToken = await getFirebaseAdmin().auth().verifyIdToken(token);
    const db = getDb();
    const userResult = await db.select().from(users).where(eq(users.firebaseUid, decodedToken.uid)).limit(1);
    
    if (!userResult.length) return next(new Error("Authentication error: User not found in DB"));
    
    socket.data.userId = userResult[0].id;
    socket.data.joinedEncounters = new Set<string>();
    next();
  } catch (error) {
    next(new Error("Authentication error: Invalid token"));
  }
});

io.on("connection", (socket) => {
  console.log(`[Socket.io] Connected: ${socket.id}, User: ${socket.data.userId}`);
  
  // Join user's personal room for notifications
  socket.join(`user_${socket.data.userId}`);
  
  socket.on("join-encounter", async (encounterId: string) => {
    try {
      const db = getDb();
      const userId = socket.data.userId;
      let roomId = encounterId;

      console.log(`[join-encounter] User ${userId} wants to join encounter: ${encounterId}`);

      // Resolve encounter.id -> appointmentId if an encounter ID was passed
      const [encRow] = await db.select({ appointmentId: encounters.appointmentId }).from(encounters).where(eq(encounters.id, encounterId)).limit(1);
      if (encRow) {
        roomId = encRow.appointmentId;
      }

      // Verify the appointment exists
      const apptResult = await db.select().from(appointments).where(eq(appointments.id, roomId)).limit(1);
      if (!apptResult.length) {
        console.warn(`[join-encounter] Appointment ${roomId} not found!`);
        return socket.emit("error", "Appointment not found");
      }
      
      const appt = apptResult[0];
      console.log(`[join-encounter] Appointment found. roomId=${roomId} patientId=${appt.patientId} doctorId=${appt.doctorId}`);

      if (process.env.TEST_BYPASS_AUTH !== "true") {
        const [patRow] = await db.select({ userId: patients.userId }).from(patients).where(eq(patients.id, appt.patientId)).limit(1);
        const [docRow] = await db.select({ userId: doctors.userId }).from(doctors).where(eq(doctors.id, appt.doctorId)).limit(1);
        const isParticipant = patRow?.userId === userId || docRow?.userId === userId;
        if (!isParticipant) {
          console.warn(`[join-encounter] Unauthorized user ${userId} for appointment ${roomId}`);
          return socket.emit("error", "Unauthorized to join this encounter");
        }
      }

      socket.join(roomId);
      socket.data.joinedEncounters.add(roomId);
      console.log(`[join-encounter] SUCCESS: ${socket.id} (userId=${userId}) joined room: ${roomId}`);
      
      // Confirm to the joining client with current room size so caller knows if peer is already waiting
      const peerCount = io.sockets.adapter.rooms.get(roomId)?.size || 1;
      socket.emit("joined-encounter", { encounterId: roomId, peerCount });
      // Notify other peers in the room
      socket.to(roomId).emit("peer-joined", { encounterId: roomId, userId });
    } catch (e) {
      console.error("[join-encounter] ERROR:", e);
      socket.emit("error", "Internal server error during join");
    }
  });

  socket.on("ring-patient", async (payload) => {
    const encounterId = payload?.encounterId;
    if (typeof encounterId !== "string" || !encounterId) return;
    try {
      if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
      
      const db = getDb();
      const apptResult = await db.select().from(appointments).where(eq(appointments.id, encounterId)).limit(1);
      if (!apptResult.length) return;
      
      const appt = apptResult[0];
      
      // Get the USERS table ID of the patient so we can emit to the correct socket room
      const patientResult = await db.select().from(patients).where(eq(patients.id, appt.patientId)).limit(1);
      if (!patientResult.length) return;
      const patientUserId = patientResult[0].userId;
      
      // Resolve Doctor name from doctors profile first, then users.displayName
      const docProfile = await db.select({ fullName: doctors.fullName }).from(doctors).where(eq(doctors.userId, socket.data.userId)).limit(1);
      const docUser = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, socket.data.userId)).limit(1);
      const rawDocName = docProfile[0]?.fullName || docUser[0]?.displayName || '';
      const doctorName = rawDocName ? (rawDocName.startsWith('Dr.') ? rawDocName : `Dr. ${rawDocName}`) : 'Your Doctor';

      console.log(`[WebRTC Relay] ring-patient from ${socket.id} -> user_${patientUserId} (room ${encounterId})`);
      io.to(`user_${patientUserId}`).emit("incoming-call", {
        encounterId,
        doctorName
      });

      await emitNotification(
        patientUserId,
        "incoming_consultation",
        "Incoming Consultation",
        `${doctorName} is ready in your consultation room.`,
        {
          entityType: "consultation",
          entityId: encounterId,
          appointmentId: encounterId,
        }
      );
    } catch (e) {
      console.error("Error ringing patient:", e);
    }
  });

  socket.on("webrtc-offer", (payload) => {
    const encounterId = payload?.encounterId;
    const offer = payload?.offer;
    if (typeof encounterId !== "string" || !offer?.type || !offer?.sdp) return;
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    console.log(`[WebRTC Relay] webrtc-offer from ${socket.id} -> room ${encounterId}`);
    socket.to(encounterId).emit("webrtc-offer", { offer });
  });

  socket.on("webrtc-answer", (payload) => {
    const encounterId = payload?.encounterId;
    const answer = payload?.answer;
    if (typeof encounterId !== "string" || !answer?.type || !answer?.sdp) return;
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    console.log(`[WebRTC Relay] webrtc-answer from ${socket.id} -> room ${encounterId}`);
    socket.to(encounterId).emit("webrtc-answer", { answer });
  });

  socket.on("webrtc-ice-candidate", (payload) => {
    const encounterId = payload?.encounterId;
    const candidate = payload?.candidate;
    if (typeof encounterId !== "string" || !candidate) return;
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    const typeMatch = typeof candidate?.candidate === "string" ? candidate.candidate.match(/typ (\w+)/) : null;
    console.log(`[WebRTC Relay] webrtc-ice-candidate (${typeMatch?.[1] || "unknown"}) from ${socket.id} -> room ${encounterId}`);
    socket.to(encounterId).emit("webrtc-ice-candidate", { candidate });
  });

  socket.on("message", ({ encounterId, message }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("message", { message });
  });

  socket.on("typing", ({ encounterId, isTyping, senderId }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("typing", { isTyping, senderId });
  });

  socket.on("read-receipt", ({ encounterId, messageId, readerId }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("read-receipt", { messageId, readerId });
  });

  socket.on("message-reaction", ({ encounterId, messageId, emoji, userId }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    io.to(encounterId).emit("message-reaction", { messageId, emoji, userId });
  });

  // ─── Google Meet / Zoom In-Meeting Signaling Events ──────────────────────────

  // Recording Status Broadcast (Local / Cloud)
  socket.on("recording-status", ({ encounterId, isRecording, startedBy, type }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("recording-status", { isRecording, startedBy, type, timestamp: new Date().toISOString() });
  });

  // Screen Share Notification
  socket.on("screen-share-toggle", ({ encounterId, isSharing, participantId, participantName }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("screen-share-toggle", { isSharing, participantId, participantName });
  });

  // Raise / Lower Hand
  socket.on("raise-hand", ({ encounterId, isRaised, participantId, participantName }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("raise-hand", { isRaised, participantId, participantName, timestamp: new Date().toISOString() });
  });

  // Floating Emoji Reactions (👍, ❤️, 👏, 🎉, 💡, 😂, etc.)
  socket.on("emoji-reaction", ({ encounterId, emoji, participantName }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    io.to(encounterId).emit("emoji-reaction", { emoji, participantName, id: Math.random().toString(36).substring(7) });
  });

  // Collaborative Whiteboard - Draw Stroke
  socket.on("whiteboard-draw", ({ encounterId, stroke }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("whiteboard-draw", { stroke });
  });

  // Collaborative Whiteboard - Clear Canvas
  socket.on("whiteboard-clear", ({ encounterId }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("whiteboard-clear");
  });

  // Host Control - Mute Remote Participant
  socket.on("mute-participant", ({ encounterId, targetParticipantId, muteType }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("mute-participant", { targetParticipantId, muteType });
  });

  // Host Control - End Meeting For All
  socket.on("end-meeting-all", ({ encounterId, reason }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    io.to(encounterId).emit("end-meeting-all", { reason: reason || "Doctor ended the consultation session" });
  });

  // Participant Audio/Video State Broadcast
  socket.on("media-state-change", ({ encounterId, isAudioMuted, isVideoOff, participantId }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("media-state-change", { isAudioMuted, isVideoOff, participantId });
  });

  // Adaptive Network Consultation Mode Change
  socket.on("network-mode-change", ({ encounterId, mode, role }) => {
    if (!socket.data.joinedEncounters.has(encounterId)) return socket.emit("error", "Unauthorized");
    socket.to(encounterId).emit("network-mode-change", { mode, role });
  });

  socket.on("disconnect", () => {
    console.log(`[Socket.io] Disconnected: ${socket.id}`);
  });
});

httpServer.listen(port, () => {
  console.log(`medlink-api listening on port ${port} (HTTP & WebSockets)`);
});

void verifyDatabaseConnection()
  .then(() => {
    console.log("postgres connection established");
  })
  .catch((error: unknown) => {
    console.error("postgres connection failed", error);
  });

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  console.log(`medlink-api received ${signal}, closing HTTP server...`);
  httpServer.close(async () => {
    try {
      await closeDatabasePool();
      console.log(`medlink-api closed database pool after ${signal}`);
      process.exit(0);
    } catch (error: unknown) {
      console.error("error while closing database pool", error);
      process.exit(1);
    }
  });

  // Force exit after 10s timeout
  setTimeout(() => {
    console.error("Forcefully terminating after shutdown timeout");
    process.exit(1);
  }, 10000).unref();
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
