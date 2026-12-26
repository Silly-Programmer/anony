// Request input checks shared by features.
import { z } from "zod";
import { AppError } from "./errors.ts";

export const notFound = () => new AppError(404, "not_found", "That content does not exist or was removed.");

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, "bad_request", result.error.issues[0]?.message ?? "The request is not valid.");
  return result.data;
}

/** An id from the URL. A malformed one simply does not exist. */
export function idParam(params: unknown): string {
  const result = z.object({ id: z.uuid() }).safeParse(params);
  if (!result.success) throw notFound();
  return result.data.id;
}

/** User text: trimmed, counted in characters (as PostgreSQL does), no control characters. */
export const textSchema = (max: number) =>
  z
    .string("Write something first.")
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .refine((value) => value.length > 0, "Write something first.")
    .refine((value) => [...value].length <= max, `Keep it under ${max} characters.`)
    .refine((value) => !/[\x00-\x08\x0B-\x1F\x7F]|\p{Cs}/u.test(value), "The text contains characters that are not allowed.");
