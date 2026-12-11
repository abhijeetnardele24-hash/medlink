import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { getDb } from "../db";
import { encounters, messages, appointments, patients, doctors, users } from "../db/schema";
import { eq } from "drizzle-orm";
import { asc } from "drizzle-orm";
import { ForbiddenError, NotFoundError } from "../errors";

const router = Router({ mergeParams: true }); // mergeParams lets us access :id from parent

const requireEncounterParticipant = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const db = getDb();
    const appointmentId = req.params.id as string; // This is actually the appointmentId
    
    const firebaseUid = res.locals.user.uid;
    let userId = firebaseUid;
    if (process.env.TEST_BYPASS_AUTH !== "true") {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.firebaseUid, firebaseUid)).limit(1);
      if (!u) throw new ForbiddenError("User not found in db");
      userId = u.id;
    }

    const apptRows = await db
      .select({
        appointment: appointments,
        patientUserId: patients.userId,
        doctorUserId: doctors.userId,
      })
      .from(appointments)
      .innerJoin(patients, eq(appointments.patientId, patients.id))
      .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
      .where(eq(appointments.id, appointmentId))
      .limit(1);

    if (apptRows.length === 0) {
      throw new NotFoundError("Appointment/Encounter not found");
    }

    const appt = apptRows[0];

    if (appt.patientUserId !== userId && appt.doctorUserId !== userId && res.locals.user.role !== "admin") {
      throw new ForbiddenError("Not authorized to access this encounter's messages");
    }

    // Find or create encounter
    let encRows = await db.select().from(encounters).where(eq(encounters.appointmentId, appointmentId)).limit(1);
    let encounterRecord = encRows[0];
    
    if (!encounterRecord) {
      const [newEnc] = await db.insert(encounters).values({
        appointmentId,
        status: "active",
        currentMode: appt.appointment.preferredMode || "video",
        startedAt: new Date(),
      }).returning();
      encounterRecord = newEnc;
      
      await db.update(appointments).set({ status: "in_progress", updatedAt: new Date() }).where(eq(appointments.id, appointmentId));
    }

    (req as any).encounter = encounterRecord;
    next();
  } catch (error) {
    next(error);
  }
};

router.use(requireEncounterParticipant);

router.get("/", async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const db = getDb();
    const encounterRecord = (req as any).encounter;

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.encounterId, encounterRecord.id))
      .orderBy(asc(messages.createdAt));

    res.json({ messages: msgs });
  } catch (error) {
    next(error);
  }
});

const postMessageSchema = z.object({
  body: z.string().min(1),
  isSystemEvent: z.boolean().optional(),
});

router.post("/", async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const db = getDb();
    const encounterRecord = (req as any).encounter;
    const firebaseUid = res.locals.user.uid;
    let userId = firebaseUid;
    if (process.env.TEST_BYPASS_AUTH !== "true") {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.firebaseUid, firebaseUid)).limit(1);
      if (!u) throw new ForbiddenError("User not found in db");
      userId = u.id;
    }

    const validated = postMessageSchema.parse(req.body);

    const [newMessage] = await db
      .insert(messages)
      .values({
        encounterId: encounterRecord.id,
        senderId: userId,
        body: validated.body,
        isSystemEvent: validated.isSystemEvent ?? false,
      })
      .returning();

    res.status(201).json(newMessage);
  } catch (error) {
    next(error);
  }
});

export default router;
