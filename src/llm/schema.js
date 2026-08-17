import { z } from "zod";

// Input schema definition
export const triageInputSchema = z.object({
  text: z
    .string({
      required_error: "field 'text' is required",
      invalid_type_error: "field 'text' must be a string",
    })
    .min(1, "field 'text' must not be empty")
    .max(2000, "field 'text' exceeds maximum length of 2000 characters"),
});

// Output schema definition matching JOB-CARD.md
export const triageOutputSchema = z.object({
  category: z.enum(["billing", "bug", "feature", "other"], {
    errorMap: () => ({ message: "category must be one of: billing, bug, feature, other" }),
  }),
  urgency: z.enum(["low", "normal", "high"], {
    errorMap: () => ({ message: "urgency must be one of: low, normal, high" }),
  }),
  confidence: z
    .number()
    .min(0, "confidence must be between 0.0 and 1.0")
    .max(1, "confidence must be between 0.0 and 1.0"),
  reason: z.string().min(1, "reason must be a non-empty string"),
  suggested_team: z.enum(["finance", "engineering", "product", "support"], {
    errorMap: () => ({ message: "suggested_team must be one of: finance, engineering, product, support" }),
  }),
});

// Hardcoded stub response matching triageOutputSchema
export const STUB_RESPONSE = {
  category: "billing",
  urgency: "high",
  confidence: 0.95,
  reason: "User requested refund for double charge on invoice #1042.",
  suggested_team: "finance",
};
