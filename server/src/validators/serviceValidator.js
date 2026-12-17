import { z } from "zod";

export const createServiceSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    url: z
      .string()
      .trim()
      .url("A valid URL is required")
      .refine((value) => {
        const protocol = new URL(value).protocol;
        return protocol === "http:" || protocol === "https:";
      }, "URL must use HTTP or HTTPS"),
    description: z.string().trim().max(1000).optional().default(""),
  })
  .strict();
