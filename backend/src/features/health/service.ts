import type { Pool } from "pg";
import { AppError } from "../../core/errors.ts";

export async function checkDatabase(pool: Pool): Promise<void> {
  try {
    await pool.query("SELECT 1");
  } catch {
    throw new AppError(503, "unavailable", "The service is temporarily unavailable.");
  }
}
