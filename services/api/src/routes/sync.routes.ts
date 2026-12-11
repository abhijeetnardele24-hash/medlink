import { Router, type Request, type Response } from "express";
import { getDb } from "../db";
import { messages } from "../db/schema";
import { authenticate } from "../middleware/auth";
import { eq, gt, or, inArray, and } from "drizzle-orm";
import { encounters, appointments, patients, doctors, users, prescriptions, notifications } from "../db/schema";
import { logger } from "../logger";

const router = Router();

// Require auth for all sync endpoints
router.use(authenticate);

// Helper to resolve DB user UUID from Firebase UID
async function resolveAuthDbUserId(db: any, firebaseUid: string): Promise<string | null> {
  if (process.env.TEST_BYPASS_AUTH === "true") {
    const [byUid] = await db.select({ id: users.id }).from(users).where(eq(users.firebaseUid, firebaseUid)).limit(1);
    return byUid ? byUid.id : firebaseUid;
  }
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.firebaseUid, firebaseUid)).limit(1);
  return u ? u.id : null;
}

// Helper to fetch authorized encounter IDs for a user
async function getAuthorizedEncounterIds(db: any, firebaseUid: string, encounterIds: string[]): Promise<string[]> {
  if (encounterIds.length === 0) return [];
  
  const userId = await resolveAuthDbUserId(db, firebaseUid);
  if (!userId) return [];

  const results = await db
    .select({ id: encounters.id })
    .from(encounters)
    .innerJoin(appointments, eq(encounters.appointmentId, appointments.id))
    .innerJoin(patients, eq(appointments.patientId, patients.id))
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .where(
      and(
        inArray(encounters.id, encounterIds),
        or(
          eq(patients.userId, userId),
          eq(doctors.userId, userId)
        )
      )
    );
    
  return results.map((r: any) => r.id);
}

// Helper to resolve either encounter.id or appointment.id (auto-creating encounter if authorized)
async function resolveAndAuthorizeEncounterId(
  db: any,
  firebaseUid: string,
  idOrAppointmentId: string
): Promise<string | null> {
  if (!idOrAppointmentId) return null;
  let resolvedEncounterId = idOrAppointmentId;

  const [encByAppt] = await db
    .select({ id: encounters.id })
    .from(encounters)
    .where(eq(encounters.appointmentId, idOrAppointmentId))
    .limit(1);

  if (encByAppt) {
    resolvedEncounterId = encByAppt.id;
  } else {
    const authUserId = await resolveAuthDbUserId(db, firebaseUid);
    if (authUserId) {
      const [apptRow] = await db
        .select({
          id: appointments.id,
          preferredMode: appointments.preferredMode,
          doctorUserId: doctors.userId,
          patientUserId: patients.userId,
        })
        .from(appointments)
        .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
        .innerJoin(patients, eq(appointments.patientId, patients.id))
        .where(eq(appointments.id, idOrAppointmentId))
        .limit(1);

      if (apptRow && (apptRow.doctorUserId === authUserId || apptRow.patientUserId === authUserId)) {
        const [createdEnc] = await db
          .insert(encounters)
          .values({
            appointmentId: apptRow.id,
            status: "active",
            currentMode: apptRow.preferredMode || "video",
            startedAt: new Date(),
          })
          .returning({ id: encounters.id });
        resolvedEncounterId = createdEnc.id;
      }
    }
  }

  const authorizedIds = await getAuthorizedEncounterIds(db, firebaseUid, [resolvedEncounterId]);
  return authorizedIds.length > 0 ? resolvedEncounterId : null;
}

// ──────────────── POST /v1/sync/push ─────────────────────────────────────────────────────────────
// Drain client's outbox to the server
router.post("/push", async (req: Request, res: Response): Promise<void> => {
  try {
    const { operations } = req.body;
    
    if (!Array.isArray(operations)) {
      res.status(400).json({ error: "operations must be an array" });
      return;
    }

    const results = [];
    const db = getDb();

    for (const op of operations) {
      const { idempotencyKey, entityType, action, payload } = op;

      if (entityType === "message" && action === "CREATE") {
        try {
          const { encounterId, body, attachmentId } = payload;
          
          if (!idempotencyKey) {
            results.push({ status: "error", error: "Missing idempotencyKey" });
            continue;
          }

          const resolvedEncounterId = await resolveAndAuthorizeEncounterId(db, res.locals.user.uid, encounterId);
          if (!resolvedEncounterId) {
            results.push({ idempotencyKey, status: "error", error: "Not authorized to access this encounter" });
            continue;
          }

          const senderDbId = await resolveAuthDbUserId(db, res.locals.user.uid);
          if (!senderDbId) {
            results.push({ idempotencyKey, status: "error", error: "User not found" });
            continue;
          }

          // Check if already processed (Idempotency)
          const existing = await db
            .select({ id: messages.id })
            .from(messages)
            .where(eq(messages.idempotencyKey, idempotencyKey))
            .limit(1);

          if (existing.length > 0) {
            results.push({ idempotencyKey, status: "success", serverId: existing[0].id });
            continue;
          }

          // Insert new message
          const inserted = await db.insert(messages).values({
            encounterId: resolvedEncounterId,
            senderId: senderDbId,
            body,
            attachmentId: attachmentId || null,
            idempotencyKey,
            createdAt: new Date(),
            updatedAt: new Date()
          }).returning({ id: messages.id });

          results.push({ idempotencyKey, status: "success", serverId: inserted[0].id });
        } catch (err: any) {
          logger.error({ err, op }, "Failed to process sync operation");
          results.push({ idempotencyKey, status: "error", error: err.message });
        }
      } else if (entityType === "prescription" && action === "CREATE") {
        try {
          const { encounterId, doctorId, medicinesJson, instructionsText } = payload;
          
          if (!idempotencyKey) {
            results.push({ status: "error", error: "Missing idempotencyKey" });
            continue;
          }

          const resolvedEncounterId = await resolveAndAuthorizeEncounterId(db, res.locals.user.uid, encounterId);
          if (!resolvedEncounterId) {
            results.push({ idempotencyKey, status: "error", error: "Not authorized to access this encounter" });
            continue;
          }

          // Resolve doctorId from DB if missing
          let resolvedDoctorId = doctorId;
          if (!resolvedDoctorId) {
            const [encDoc] = await db
              .select({ doctorId: appointments.doctorId })
              .from(encounters)
              .innerJoin(appointments, eq(encounters.appointmentId, appointments.id))
              .where(eq(encounters.id, resolvedEncounterId))
              .limit(1);
            resolvedDoctorId = encDoc?.doctorId;
          }

          // Check if already processed (Idempotency: 1 prescription per encounter)
          const existing = await db
            .select({ id: prescriptions.id })
            .from(prescriptions)
            .where(eq(prescriptions.encounterId, resolvedEncounterId))
            .limit(1);

          if (existing.length > 0) {
            results.push({ idempotencyKey, status: "success", serverId: existing[0].id });
            continue;
          }

          // Insert new prescription
          const inserted = await db.insert(prescriptions).values({
            encounterId: resolvedEncounterId,
            doctorId: resolvedDoctorId,
            medicinesJson,
            instructionsText,
            status: "issued",
            issuedAt: new Date(),
          }).returning({ id: prescriptions.id });

          // Also update encounter status
          await db.update(encounters)
            .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
            .where(eq(encounters.id, resolvedEncounterId));

          results.push({ idempotencyKey, status: "success", serverId: inserted[0].id });
        } catch (err: any) {
          logger.error({ err, op }, "Failed to process sync operation");
          results.push({ idempotencyKey, status: "error", error: err.message });
        }
      } else if (entityType === "appointment" && action === "CREATE") {
        try {
          const { doctorId, slotId, scheduledAt, concernCategory, preferredMode } = payload;
          
          if (!idempotencyKey) {
            results.push({ status: "error", error: "Missing idempotencyKey" });
            continue;
          }

          const dbUserId = await resolveAuthDbUserId(db, res.locals.user.uid);
          if (!dbUserId) {
            results.push({ idempotencyKey, status: "error", error: "User not found" });
            continue;
          }

          const [patient] = await db
            .select({ id: patients.id })
            .from(patients)
            .where(eq(patients.userId, dbUserId))
            .limit(1);
            
          if (!patient) {
            results.push({ idempotencyKey, status: "error", error: "Patient profile not found" });
            continue;
          }

          // Check if already processed or slot taken by another patient
          const existing = await db
            .select({ id: appointments.id, patientId: appointments.patientId })
            .from(appointments)
            .where(eq(appointments.slotId, slotId))
            .limit(1);

          if (existing.length > 0) {
            if (existing[0].patientId === patient.id) {
              results.push({ idempotencyKey, status: "success", serverId: existing[0].id });
            } else if (entityType === "patient_profile" && action === "UPDATE") {
        try {
          const dbUserId = await resolveAuthDbUserId(db, res.locals.user.uid);
          if (!dbUserId) {
            results.push({ idempotencyKey, status: "error", error: "User not found" });
            continue;
          }
          const toArray = (v: unknown): string[] | undefined =>
            Array.isArray(v)
              ? v.map(String)
              : typeof v === "string"
                ? v.split(",").map((s) => s.trim()).filter(Boolean)
                : undefined;

          const updateFields: Record<string, unknown> = { updatedAt: new Date() };
          if (payload.gender !== undefined) updateFields.gender = payload.gender || null;
          if (payload.dateOfBirth !== undefined) updateFields.dateOfBirth = payload.dateOfBirth || null;
          if (payload.bloodGroup !== undefined) updateFields.bloodGroup = payload.bloodGroup || null;
          if (payload.height !== undefined) updateFields.height = payload.height ? Number(payload.height) : null;
          if (payload.weight !== undefined) updateFields.weight = payload.weight ? Number(payload.weight) : null;
          if (payload.allergies !== undefined) updateFields.allergies = toArray(payload.allergies);
          if (payload.chronicConditions !== undefined) updateFields.chronicConditions = toArray(payload.chronicConditions);
          if (payload.currentMedications !== undefined) updateFields.currentMedications = toArray(payload.currentMedications);
          if (payload.pastSurgeries !== undefined) updateFields.pastSurgeries = toArray(payload.pastSurgeries);
          if (payload.emergencyContactName !== undefined) updateFields.emergencyContactName = payload.emergencyContactName || null;
          if (payload.emergencyContactPhone !== undefined) updateFields.emergencyContactPhone = payload.emergencyContactPhone || null;
          if (payload.address !== undefined) updateFields.address = payload.address || null;

          const [updated] = await db
            .update(patients)
            .set(updateFields)
            .where(eq(patients.userId, dbUserId))
            .returning({ id: patients.id });

          if (!updated) {
            results.push({ idempotencyKey, status: "error", error: "Patient profile not found" });
            continue;
          }
          results.push({ idempotencyKey, status: "success", serverId: updated.id });
        } catch (err: any) {
          logger.error({ err, op }, "Failed to process patient profile sync");
          results.push({ idempotencyKey, status: "error", error: err.message });
        }
      } else {
              results.push({ idempotencyKey, status: "conflict", error: "This time slot has already been booked" });
            }
            continue;
          }

          const [appointment] = await db
            .insert(appointments)
            .values({
              patientId: patient.id,
              doctorId,
              slotId,
              scheduledAt: new Date(scheduledAt),
              concernCategory,
              preferredMode,
              status: "requested",
            })
            .returning({ id: appointments.id });

          results.push({ idempotencyKey, status: "success", serverId: appointment.id });
        } catch (err: any) {
          logger.error({ err, op }, "Failed to process sync operation");
          results.push({ idempotencyKey, status: "error", error: err.message });
        }
      } else if (entityType === "notification" && action === "MARK_READ") {
        try {
          const { notificationId } = payload;
          const dbUserId = await resolveAuthDbUserId(db, res.locals.user.uid);
          if (!dbUserId || !notificationId) {
            results.push({ idempotencyKey, status: "error", error: "Invalid notification read request" });
            continue;
          }
          await db
            .update(notifications)
            .set({ isRead: true })
            .where(and(eq(notifications.id, notificationId), eq(notifications.userId, dbUserId)));
          results.push({ idempotencyKey, status: "success", serverId: notificationId });
        } catch (err: any) {
          logger.error({ err, op }, "Failed to process notification read sync");
          results.push({ idempotencyKey, status: "error", error: err.message });
        }
      } else if (entityType === "patient_profile" && action === "UPDATE") {
        try {
          const dbUserId = await resolveAuthDbUserId(db, res.locals.user.uid);
          if (!dbUserId) {
            results.push({ idempotencyKey, status: "error", error: "User not found" });
            continue;
          }
          const toArray = (v: unknown): string[] | undefined =>
            Array.isArray(v)
              ? v.map(String)
              : typeof v === "string"
                ? v.split(",").map((s) => s.trim()).filter(Boolean)
                : undefined;

          const updateFields: Record<string, unknown> = { updatedAt: new Date() };
          if (payload.gender !== undefined) updateFields.gender = payload.gender || null;
          if (payload.dateOfBirth !== undefined) updateFields.dateOfBirth = payload.dateOfBirth || null;
          if (payload.bloodGroup !== undefined) updateFields.bloodGroup = payload.bloodGroup || null;
          if (payload.height !== undefined) updateFields.height = payload.height ? Number(payload.height) : null;
          if (payload.weight !== undefined) updateFields.weight = payload.weight ? Number(payload.weight) : null;
          if (payload.allergies !== undefined) updateFields.allergies = toArray(payload.allergies);
          if (payload.chronicConditions !== undefined) updateFields.chronicConditions = toArray(payload.chronicConditions);
          if (payload.currentMedications !== undefined) updateFields.currentMedications = toArray(payload.currentMedications);
          if (payload.pastSurgeries !== undefined) updateFields.pastSurgeries = toArray(payload.pastSurgeries);
          if (payload.emergencyContactName !== undefined) updateFields.emergencyContactName = payload.emergencyContactName || null;
          if (payload.emergencyContactPhone !== undefined) updateFields.emergencyContactPhone = payload.emergencyContactPhone || null;
          if (payload.address !== undefined) updateFields.address = payload.address || null;

          const [updated] = await db
            .update(patients)
            .set(updateFields)
            .where(eq(patients.userId, dbUserId))
            .returning({ id: patients.id });

          if (!updated) {
            results.push({ idempotencyKey, status: "error", error: "Patient profile not found" });
            continue;
          }
          results.push({ idempotencyKey, status: "success", serverId: updated.id });
        } catch (err: any) {
          logger.error({ err, op }, "Failed to process patient profile sync");
          results.push({ idempotencyKey, status: "error", error: err.message });
        }
      } else {
        // Unrecognized entity/action
        results.push({ idempotencyKey, status: "error", error: `Unsupported operation: ${entityType} ${action}` });
      }
    }

    res.json({ results });
  } catch (err) {
    logger.error({ err }, "Push sync failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /v1/sync/pull ───────────────────────────────────────────────────
// Fetch changes from the server after the provided cursor
router.get("/pull", async (req: Request, res: Response): Promise<void> => {
  try {
    const cursor = req.query.cursor ? new Date(Number(req.query.cursor)) : new Date(0);
    const db = getDb();
    
    const encounterIdsParam = req.query.encounterIds as string;
    
    if (!encounterIdsParam) {
      res.json({ data: { messages: [] }, nextCursor: Date.now() });
      return;
    }

    const encounterIds = encounterIdsParam.split(',').filter(Boolean);
    if (encounterIds.length === 0) {
      res.json({ data: { messages: [] }, nextCursor: Date.now() });
      return;
    }

    // Filter to only encounters the user is authorized to read
    const authorizedIds = await getAuthorizedEncounterIds(db, res.locals.user.uid, encounterIds);
    if (authorizedIds.length === 0) {
      res.json({ data: { messages: [] }, nextCursor: Date.now() });
      return;
    }

    const pulledMessages = await db
      .select()
      .from(messages)
      .where(
        and(
          inArray(messages.encounterId, authorizedIds),
          gt(messages.updatedAt, cursor)
        )
      )
      .orderBy(messages.updatedAt);

    // Determine the next cursor
    const nextCursor = pulledMessages.length > 0 
      ? pulledMessages[pulledMessages.length - 1].updatedAt.getTime() 
      : Date.now();

    res.json({
      data: {
        messages: pulledMessages
      },
      nextCursor
    });
  } catch (err) {
    logger.error({ err }, "Pull sync failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /v1/sync/ack ───────────────────────────────────────────────────
// Acknowledge the client has received the data up to cursor
router.post("/ack", async (req: Request, res: Response): Promise<void> => {
  try {
    res.json({ status: "ok" });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
