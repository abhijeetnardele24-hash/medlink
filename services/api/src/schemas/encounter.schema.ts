import { z } from "zod";

export const createEncounterSchema = z.object({
  appointmentId: z.string().uuid("appointmentId must be a valid UUID"),
});

export type CreateEncounterInput = z.infer<typeof createEncounterSchema>;

export const prescriptionMedicineItemSchema = z.object({
  medicineId: z.string().uuid().optional(),
  name: z.string().min(1).max(200),
  dosage: z.string().max(100).optional().default("As directed"),
  frequency: z.string().max(100).optional(),
  duration: z.string().max(100).optional(),
  durationDays: z.number().int().positive().optional(),
  recommend: z.boolean().optional(),
});

export const createPrescriptionSchema = z
  .object({
    medicinesJson: z.array(prescriptionMedicineItemSchema).default([]),
    instructionsText: z.string().max(2000).optional(),
  })
  .refine(
    (data) => data.medicinesJson.length > 0 || (data.instructionsText && data.instructionsText.trim().length > 0),
    { message: "At least one medicine or instructions/diagnosis is required" }
  );

export type CreatePrescriptionInput = z.infer<typeof createPrescriptionSchema>;

export const endEncounterSchema = z.object({
  summaryNotes: z.string().max(3000).optional(),
});

export type EndEncounterInput = z.infer<typeof endEncounterSchema>;

export const consultationSummaryPayloadSchema = z.object({
  patientDetails: z.string().min(1).max(1000),
  consultationDate: z.string().min(1).max(200),
  doctorDetails: z.string().min(1).max(1000),
  chiefComplaint: z.string().min(1).max(1000),
  symptomsRecorded: z.string().min(1).max(2000),
  clinicalObservations: z.string().min(1).max(3000),
  assessment: z.string().min(1).max(2000),
  treatmentAndPrescription: z.string().min(1).max(3000),
  recommendedFollowUp: z.string().min(1).max(2000),
  additionalInstructions: z.string().min(1).max(2000),
  generatorType: z.literal("structured_template").optional().default("structured_template"),
});

export const saveConsultationSummarySchema = z.object({
  status: z.enum(["draft", "approved"]),
  summaryJson: consultationSummaryPayloadSchema,
});

export type SaveConsultationSummaryInput = z.infer<typeof saveConsultationSummarySchema>;
