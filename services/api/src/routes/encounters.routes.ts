import { Router, type Request, type Response } from "express";
import { eq, inArray, and, desc } from "drizzle-orm";
import { getDb } from "../db";
import { encounters, prescriptions, appointments, users as dbUsers, doctors, patients, doctorMedicineRecommendations, consultationSummaries } from "../db/schema";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import { validateBody } from "../middleware/validateBody";
import { createEncounterSchema, createPrescriptionSchema, endEncounterSchema, saveConsultationSummarySchema } from "../schemas/encounter.schema";
import { NotFoundError, ForbiddenError } from "../errors";
import multer from "multer";
import { getFirebaseAdmin } from "../firebase";
import { v4 as uuidv4 } from "uuid";
import { attachments, notifications } from "../db/schema";
import { sendPushNotification } from "../services/push.service";
import { emitNotification } from "../socket/emitter";

const upload = multer({ storage: multer.memoryStorage() });

import { logger } from "../logger";
import messagesRouter from "./messages.routes";

const router = Router();

router.use("/:id/messages", messagesRouter);

// Helper to resolve DB user ID from Firebase UID
async function resolveAuthUserId(uid: string): Promise<string> {
  const [u] = await getDb().select({ id: dbUsers.id }).from(dbUsers).where(eq(dbUsers.firebaseUid, uid)).limit(1);
  if (u) return u.id;
  if (process.env.NODE_ENV === "production" || process.env.TEST_BYPASS_AUTH !== "true") {
    throw new ForbiddenError("User not found in db");
  }
  return uid;
}

// Helper to verify encounter participant authorization
async function verifyEncounterAccess(
  idOrAppointmentId: string,
  user: { uid: string; role: string },
  requireDoctorAssigned = false
) {
  const authUserId = await resolveAuthUserId(user.uid);
  let appointmentId = idOrAppointmentId;

  // Support passing either appointmentId or encounterId
  const [encById] = await getDb()
    .select({ appointmentId: encounters.appointmentId })
    .from(encounters)
    .where(eq(encounters.id, idOrAppointmentId))
    .limit(1);
  if (encById) {
    appointmentId = encById.appointmentId;
  }

  // 1. Get the appointment
  const apptRows = await getDb()
    .select({
      appointment: appointments,
      doctorUserId: doctors.userId,
      doctorId: doctors.id,
      patientUserId: patients.userId,
      patientId: patients.id,
    })
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .innerJoin(patients, eq(appointments.patientId, patients.id))
    .where(eq(appointments.id, appointmentId))
    .limit(1);

  if (apptRows.length === 0) throw new NotFoundError("Appointment");
  const enc = apptRows[0];

  // 2. Auth checks
  if (user.role !== "admin" && user.role !== "coordinator") {
    if (requireDoctorAssigned && enc.doctorUserId !== authUserId) {
      throw new ForbiddenError("You are not the assigned doctor for this encounter");
    }
    if (!requireDoctorAssigned && enc.patientUserId !== authUserId && enc.doctorUserId !== authUserId) {
      throw new ForbiddenError("You are not authorized to access this encounter");
    }
  }

  // 3. Find or create encounter
  let encRows = await getDb()
    .select()
    .from(encounters)
    .where(eq(encounters.appointmentId, appointmentId))
    .limit(1);
    
  let encounterRecord = encRows[0];
  
  if (!encounterRecord) {
    const [newEnc] = await getDb().insert(encounters).values({
      appointmentId,
      status: "active",
      currentMode: enc.appointment.preferredMode || "video",
      startedAt: new Date(),
    }).returning();
    encounterRecord = newEnc;
    
    await getDb().update(appointments)
      .set({ status: "in_progress", updatedAt: new Date() })
      .where(eq(appointments.id, appointmentId));
  }

  return { ...enc, encounter: encounterRecord, authUserId };
}

// ─── GET /encounters/summaries/me (Patient's approved consultation summaries) ─
router.get(
  "/summaries/me",
  authenticate,
  requireRole("patient"),
  async (_req: Request, res: Response): Promise<void> => {
    const authUserId = await resolveAuthUserId(res.locals.user.uid);
    const [pat] = await getDb()
      .select({ id: patients.id })
      .from(patients)
      .where(eq(patients.userId, authUserId))
      .limit(1);

    if (!pat) {
      res.json({ data: [] });
      return;
    }

    const rows = await getDb()
      .select({
        id: consultationSummaries.id,
        encounterId: consultationSummaries.encounterId,
        appointmentId: consultationSummaries.appointmentId,
        status: consultationSummaries.status,
        summaryJson: consultationSummaries.summaryJson,
        approvedAt: consultationSummaries.approvedAt,
        createdAt: consultationSummaries.createdAt,
        updatedAt: consultationSummaries.updatedAt,
        doctorFullName: doctors.fullName,
        doctorSpeciality: doctors.speciality,
      })
      .from(consultationSummaries)
      .innerJoin(doctors, eq(consultationSummaries.doctorId, doctors.id))
      .where(
        and(
          eq(consultationSummaries.patientId, pat.id),
          eq(consultationSummaries.status, "approved")
        )
      )
      .orderBy(desc(consultationSummaries.approvedAt), desc(consultationSummaries.createdAt))
      .limit(50);

    res.json({ data: rows });
  }
);

// ─── GET /encounters ────────────────────────────────────────────────────────
router.get(
  "/",
  authenticate,
  async (_req: Request, res: Response): Promise<void> => {
    const authUserId = await resolveAuthUserId(res.locals.user.uid);
    const role = res.locals.user.role;
    let myAppts: { id: string }[] = [];
    
    if (role === "doctor") {
      const [doc] = await getDb().select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, authUserId)).limit(1);
      if (!doc) {
        res.json({ data: [] });
        return;
      }
      myAppts = await getDb().select({ id: appointments.id }).from(appointments).where(eq(appointments.doctorId, doc.id));
    } else if (role === "patient") {
      const [pat] = await getDb().select({ id: patients.id }).from(patients).where(eq(patients.userId, authUserId)).limit(1);
      if (!pat) {
        res.json({ data: [] });
        return;
      }
      myAppts = await getDb().select({ id: appointments.id }).from(appointments).where(eq(appointments.patientId, pat.id));
    } else {
      // Coordinator / Admin
      myAppts = await getDb().select({ id: appointments.id }).from(appointments);
    }
    
    if (myAppts.length === 0) {
      res.json({ data: [] });
      return;
    }

    const apptIds = myAppts.map(a => a.id);

    const rows = await getDb()
      .select({
        id: encounters.id,
        appointmentId: encounters.appointmentId,
        status: encounters.status,
        startedAt: encounters.startedAt,
        endedAt: encounters.endedAt,
        prescriptionId: prescriptions.id,
        concernCategory: appointments.concernCategory,
        doctorFullName: dbUsers.displayName,
        doctorSpeciality: doctors.speciality,
      })
      .from(encounters)
      .innerJoin(appointments, eq(encounters.appointmentId, appointments.id))
      .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
      .innerJoin(dbUsers, eq(doctors.userId, dbUsers.id))
      .leftJoin(prescriptions, eq(encounters.id, prescriptions.encounterId))
      .where(inArray(encounters.appointmentId, apptIds))
      .orderBy(desc(encounters.startedAt))
      .limit(50);

    const formattedRows = rows.map(r => ({
      id: r.id,
      appointmentId: r.appointmentId,
      status: r.status,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      prescriptionId: r.prescriptionId,
      appointment: {
        concernCategory: r.concernCategory,
        doctor: {
          fullName: r.doctorFullName,
          speciality: r.doctorSpeciality
        }
      }
    }));

    res.json({ data: formattedRows });
  }
);

// ─── POST /encounters ───────────────────────────────────────────────────────
// Start a consultation session from an appointment
router.post(
  "/",
  authenticate,
  requireRole("doctor"),
  validateBody(createEncounterSchema),
  async (_req: Request, res: Response): Promise<void> => {
    const { appointmentId } = _req.body as { appointmentId: string };
    const authUserId = await resolveAuthUserId(res.locals.user.uid);

    const [doc] = await getDb().select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, authUserId)).limit(1);
    if (!doc) throw new ForbiddenError("Doctor profile not found");

    const apptRows = await getDb()
      .select()
      .from(appointments)
      .where(eq(appointments.id, appointmentId))
      .limit(1);

    if (apptRows.length === 0) throw new NotFoundError("Appointment");
    if (apptRows[0].doctorId !== doc.id && res.locals.user.role !== "admin") {
      throw new ForbiddenError("You are not the assigned doctor for this appointment");
    }

    // Atomic creation and status update
    const [encounter] = await getDb().transaction(async (tx) => {
      const [newEnc] = await tx
        .insert(encounters)
        .values({
          appointmentId,
          status: "active",
          currentMode: apptRows[0].preferredMode || "video",
          startedAt: new Date(),
        })
        .returning();

      await tx
        .update(appointments)
        .set({ status: "in_progress", updatedAt: new Date() })
        .where(eq(appointments.id, appointmentId));

      return [newEnc];
    });

    res.status(201).json(encounter);
  }
);

// ─── GET /encounters/:id ──────────────────────────────────────────────────────
router.get(
  "/:id",
  authenticate,
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const access = await verifyEncounterAccess(id, res.locals.user);
    const [pat] = await getDb()
      .select({
        allergies: patients.allergies,
        currentMedications: patients.currentMedications,
      })
      .from(patients)
      .where(eq(patients.id, access.patientId))
      .limit(1);

    res.json({
      ...access.encounter,
      patientId: access.patientId,
      patientAllergies: pat?.allergies || [],
      patientCurrentMedications: pat?.currentMedications || [],
    });
  }
);

// ─── POST /encounters/:id/prescriptions ─────────────────────────────────────
router.post(
  "/:id/prescriptions",
  authenticate,
  requireRole("doctor"),
  validateBody(createPrescriptionSchema),
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const { medicinesJson, instructionsText } = _req.body;

    const access = await verifyEncounterAccess(id, res.locals.user, true);

    const recommendedMedicineIds = medicinesJson
      .filter((m: any) => m.medicineId && m.recommend === true)
      .map((m: any) => m.medicineId);

    // Atomic transaction for prescription insert, recommendations upsert, encounter completion, and appointment completion
    const prescription = await getDb().transaction(async (tx) => {
      const [newPrescription] = await tx
        .insert(prescriptions)
        .values({
          encounterId: access.encounter.id,
          doctorId: access.doctorId,
          medicinesJson,
          instructionsText,
          status: "issued",
          issuedAt: new Date(),
        })
        .returning();

      if (recommendedMedicineIds.length > 0) {
        await tx
          .insert(doctorMedicineRecommendations)
          .values(
            recommendedMedicineIds.map((medicineId: string) => ({
              doctorId: access.doctorId,
              medicineId,
            }))
          )
          .onConflictDoNothing({ target: [doctorMedicineRecommendations.doctorId, doctorMedicineRecommendations.medicineId] });
      }

      await tx
        .update(encounters)
        .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
        .where(eq(encounters.id, id));

      await tx
        .update(appointments)
        .set({ status: "completed", updatedAt: new Date() })
        .where(eq(appointments.id, access.appointment.id));

      return newPrescription;
    });

    // Notify patient via push
    await sendPushNotification(access.patientUserId, {
      title: "New Prescription Issued",
      body: `Your doctor has issued a new prescription for your recent consultation.`,
      url: `/patient/history`,
    });

    // Notify patient via DB + Socket.IO with structured metadata
    await emitNotification(
      access.patientUserId,
      "prescription_issued",
      "New Prescription Issued",
      `Your doctor has issued a new prescription for your recent consultation.`,
      {
        entityType: "prescription",
        entityId: prescription.id,
        prescriptionId: prescription.id,
        encounterId: access.encounter.id,
        appointmentId: access.appointment.id,
        patientId: access.patientId,
      }
    );

    res.status(201).json(prescription);
  }
);

// ─── POST /encounters/:id/end ────────────────────────────────────────────────
router.post(
  "/:id/end",
  authenticate,
  requireRole("doctor"),
  validateBody(endEncounterSchema),
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const { summaryNotes } = _req.body;

    const access = await verifyEncounterAccess(id, res.locals.user, true);

    const updatedEncounter = await getDb().transaction(async (tx) => {
      const [enc] = await tx
        .update(encounters)
        .set({
          status: "ended",
          endedAt: new Date(),
          networkEventSummary: summaryNotes ? { notes: summaryNotes } : undefined,
          updatedAt: new Date(),
        })
        .where(eq(encounters.id, access.encounter.id))
        .returning();

      await tx
        .update(appointments)
        .set({ status: "completed", updatedAt: new Date() })
        .where(eq(appointments.id, access.appointment.id));

      return enc;
    });

    res.json({ message: "Encounter ended successfully", encounter: updatedEncounter });
  }
);

// ─── POST /encounters/:id/recording ─────────────────────────────────────────
router.post(
  "/:id/recording",
  authenticate,
  requireRole("doctor"),
  upload.single("recording"),
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const file = _req.file;

    const access = await verifyEncounterAccess(id, res.locals.user, true);

    if (!file) {
      res.status(400).json({ error: "No recording file provided" });
      return;
    }

    const bucket = getFirebaseAdmin().storage().bucket();
    const fileName = `encounters/${access.encounter.id}/recording_${uuidv4()}.webm`;
    const fileUpload = bucket.file(fileName);

    await fileUpload.save(file.buffer, {
      metadata: { contentType: file.mimetype },
    });

    // Private by default, we just store the gs:// or private bucket path in storageKey
    const storagePath = `gs://${bucket.name}/${fileName}`;

    const [attachment] = await getDb()
      .insert(attachments)
      .values({
        ownerId: res.locals.user.uid,
        encounterId: access.encounter.id,
        storageKey: storagePath,
        contentType: file.mimetype,
        byteSize: file.size,
        checksum: "uploaded",
        scanStatus: "clean",
      })
      .returning();

    res.status(201).json(attachment);
  }
);

// ─── GET /encounters/:id/recording-url ──────────────────────────────────────
router.get(
  "/:id/recording-url",
  authenticate,
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const access = await verifyEncounterAccess(id, res.locals.user);
    const firebaseUid = res.locals.user.uid;
    let userId = firebaseUid;
    if (process.env.TEST_BYPASS_AUTH !== "true") {
      const [u] = await getDb().select({ id: dbUsers.id }).from(dbUsers).where(eq(dbUsers.firebaseUid, firebaseUid)).limit(1);
      if (!u) throw new ForbiddenError("User not found in db");
      userId = u.id;
    }

    // Verify ownership
    const encounterRows = await getDb()
      .select({ 
        doctorId: appointments.doctorId, 
        patientId: appointments.patientId 
      })
      .from(encounters)
      .innerJoin(appointments, eq(encounters.appointmentId, appointments.id))
      .where(eq(encounters.id, access.encounter.id))
      .limit(1);

    if (encounterRows.length === 0) {
      throw new NotFoundError("Encounter");
    }

    const { doctorId, patientId } = encounterRows[0];
    if (userId !== doctorId && userId !== patientId) {
      throw new ForbiddenError("Not authorized to view this recording");
    }
    
    // Find the attachment
    const attachmentRows = await getDb()
      .select()
      .from(attachments)
      .where(eq(attachments.encounterId, access.encounter.id))
      .limit(1);

    if (attachmentRows.length === 0) {
      throw new NotFoundError("Recording");
    }

    const storageKey = attachmentRows[0].storageKey;
    const bucket = getFirebaseAdmin().storage().bucket();
    
    // Extract file name from gs://bucket/file
    const fileNameMatch = storageKey.match(/gs:\/\/[^\/]+\/(.+)/);
    if (!fileNameMatch) {
      res.status(500).json({ error: "Invalid storage key" });
      return;
    }

    const file = bucket.file(fileNameMatch[1]);
    
    const [url] = await file.getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + 15 * 60 * 1000, // 15 minutes
    });

    res.json({ url });
  }
);

// ─── POST /encounters/:id/summary/generate (Doctor structured draft) ────────
router.post(
  "/:id/summary/generate",
  authenticate,
  requireRole("doctor"),
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const access = await verifyEncounterAccess(id, res.locals.user, true);
    const db = getDb();

    // Return existing summary if already saved/generated so doctor edits are preserved
    const [existing] = await db
      .select()
      .from(consultationSummaries)
      .where(eq(consultationSummaries.encounterId, access.encounter.id))
      .limit(1);

    if (existing) {
      res.json({ data: existing });
      return;
    }

    // Gather factual records from DB (no invented symptoms/diagnoses/medicines)
    const [patientRow] = await db
      .select({
        displayName: dbUsers.displayName,
        gender: patients.gender,
        dateOfBirth: patients.dateOfBirth,
        bloodGroup: patients.bloodGroup,
        allergies: patients.allergies,
      })
      .from(patients)
      .innerJoin(dbUsers, eq(patients.userId, dbUsers.id))
      .where(eq(patients.id, access.patientId))
      .limit(1);

    const [doctorRow] = await db
      .select({
        fullName: doctors.fullName,
        speciality: doctors.speciality,
        facilityName: doctors.facilityName,
      })
      .from(doctors)
      .where(eq(doctors.id, access.doctorId))
      .limit(1);

    const [rxRow] = await db
      .select()
      .from(prescriptions)
      .where(eq(prescriptions.encounterId, access.encounter.id))
      .limit(1);

    const patientParts: string[] = [patientRow?.displayName || "Not recorded"];
    if (patientRow?.gender) patientParts.push(`Gender: ${patientRow.gender}`);
    if (patientRow?.bloodGroup) patientParts.push(`Blood Group: ${patientRow.bloodGroup}`);
    if (Array.isArray(patientRow?.allergies) && patientRow.allergies.length > 0) {
      patientParts.push(`Allergies: ${patientRow.allergies.join(", ")}`);
    }

    const doctorName = doctorRow?.fullName
      ? (doctorRow.fullName.startsWith("Dr.") ? doctorRow.fullName : `Dr. ${doctorRow.fullName}`)
      : "Not recorded";
    const doctorDetails = `${doctorName}${doctorRow?.speciality ? ` — ${doctorRow.speciality}` : ""}${doctorRow?.facilityName ? ` (${doctorRow.facilityName})` : ""}`;

    let treatmentText = "Not recorded";
    if (rxRow) {
      const meds = Array.isArray(rxRow.medicinesJson) ? rxRow.medicinesJson : [];
      const medLines = meds.map((m: any) => {
        const parts = [m.name, m.dosage, m.frequency, m.duration || (m.durationDays ? `${m.durationDays} days` : "")].filter(Boolean);
        return `• ${parts.join(" — ")}`;
      });
      if (medLines.length > 0) {
        treatmentText = medLines.join("\n");
      }
      if (rxRow.instructionsText) {
        treatmentText = treatmentText === "Not recorded"
          ? rxRow.instructionsText
          : `${treatmentText}\n\nInstructions: ${rxRow.instructionsText}`;
      }
    }

    const chiefComplaint = access.appointment.concernCategory
      ? access.appointment.concernCategory.replace(/_/g, " ")
      : "Not recorded";

    const draftJson = {
      patientDetails: patientParts.join(" | "),
      consultationDate: new Date(access.encounter.startedAt || access.appointment.scheduledAt).toLocaleString(),
      doctorDetails,
      chiefComplaint,
      symptomsRecorded: "Not recorded",
      clinicalObservations: "Not recorded",
      assessment: "Not recorded",
      treatmentAndPrescription: treatmentText,
      recommendedFollowUp: "Not recorded",
      additionalInstructions: rxRow?.instructionsText || "Not recorded",
      generatorType: "structured_template",
    };

    const [created] = await db
      .insert(consultationSummaries)
      .values({
        encounterId: access.encounter.id,
        appointmentId: access.appointment.id,
        patientId: access.patientId,
        doctorId: access.doctorId,
        status: "draft",
        summaryJson: draftJson,
      })
      .returning();

    res.status(201).json({ data: created });
  }
);

// ─── GET /encounters/:id/summary ────────────────────────────────────────────
router.get(
  "/:id/summary",
  authenticate,
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const access = await verifyEncounterAccess(id, res.locals.user, false);

    const [summary] = await getDb()
      .select()
      .from(consultationSummaries)
      .where(eq(consultationSummaries.encounterId, access.encounter.id))
      .limit(1);

    if (!summary) {
      throw new NotFoundError("Consultation summary");
    }

    // Patients must NEVER see unapproved drafts
    if (res.locals.user.role === "patient" && summary.status !== "approved") {
      throw new NotFoundError("Consultation summary");
    }

    res.json({ data: summary });
  }
);

// ─── PUT /encounters/:id/summary (Doctor save draft or approve) ──────────────
router.put(
  "/:id/summary",
  authenticate,
  requireRole("doctor"),
  validateBody(saveConsultationSummarySchema),
  async (_req: Request, res: Response): Promise<void> => {
    const id = _req.params.id as string;
    const { status, summaryJson } = _req.body;
    const access = await verifyEncounterAccess(id, res.locals.user, true);
    const db = getDb();

    const approvedAt = status === "approved" ? new Date() : null;

    const saved = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: consultationSummaries.id })
        .from(consultationSummaries)
        .where(eq(consultationSummaries.encounterId, access.encounter.id))
        .limit(1);

      let record;
      if (existing) {
        const [updated] = await tx
          .update(consultationSummaries)
          .set({
            status,
            summaryJson,
            ...(approvedAt ? { approvedAt } : {}),
            updatedAt: new Date(),
          })
          .where(eq(consultationSummaries.id, existing.id))
          .returning();
        record = updated;
      } else {
        const [inserted] = await tx
          .insert(consultationSummaries)
          .values({
            encounterId: access.encounter.id,
            appointmentId: access.appointment.id,
            patientId: access.patientId,
            doctorId: access.doctorId,
            status,
            summaryJson,
            approvedAt,
          })
          .returning();
        record = inserted;
      }

      if (status === "approved") {
        await tx
          .update(encounters)
          .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
          .where(eq(encounters.id, access.encounter.id));
        await tx
          .update(appointments)
          .set({ status: "completed", updatedAt: new Date() })
          .where(eq(appointments.id, access.appointment.id));
      }

      return record;
    });

    if (status === "approved") {
      await emitNotification(
        access.patientUserId,
        "consultation_summary_approved",
        "Consultation Summary Available",
        "Your doctor has approved your consultation summary and follow-up instructions.",
        {
          entityType: "summary",
          entityId: saved.id,
          encounterId: access.encounter.id,
          appointmentId: access.appointment.id,
          patientId: access.patientId,
        }
      );
    }

    res.json({ data: saved });
  }
);

export default router;
