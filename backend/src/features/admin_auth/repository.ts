// The only code that touches admins and admin_sessions.
import type { Pool } from "pg";

export async function findAdmin(pool: Pool, username: string) {
  const result = await pool.query<{ id: string; password_hash: string; totp_secret: Buffer }>(
    "SELECT id, password_hash, totp_secret FROM admins WHERE username = $1",
    [username],
  );
  return result.rows[0] ?? null;
}

export async function saveAdmin(pool: Pool, username: string, passwordHash: string, secret: Buffer): Promise<void> {
  await pool.query(
    `INSERT INTO admins (username, password_hash, totp_secret) VALUES ($1, $2, $3)
     ON CONFLICT (username) DO UPDATE SET password_hash = $2, totp_secret = $3, last_totp_step = 0`,
    [username, passwordHash, secret],
  );
  await pool.query("DELETE FROM admin_sessions WHERE admin_id = (SELECT id FROM admins WHERE username = $1)", [username]);
}

/** False if this code, or a later one, was already used. */
export async function useStep(pool: Pool, adminId: string, step: number): Promise<boolean> {
  const result = await pool.query("UPDATE admins SET last_totp_step = $2 WHERE id = $1 AND last_totp_step < $2", [adminId, step]);
  return result.rowCount === 1;
}

export async function addSession(pool: Pool, hash: Buffer, adminId: string, minutes: number): Promise<void> {
  await pool.query("DELETE FROM admin_sessions WHERE expires_at < now()");
  await pool.query("INSERT INTO admin_sessions VALUES ($1, $2, now() + make_interval(mins => $3))", [hash, adminId, minutes]);
}

export async function sessionUser(pool: Pool, hash: Buffer): Promise<string | null> {
  const result = await pool.query(
    "SELECT a.username FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = $1 AND s.expires_at > now()",
    [hash],
  );
  return result.rows[0]?.username ?? null;
}

export async function endSession(pool: Pool, hash: Buffer): Promise<void> {
  await pool.query("DELETE FROM admin_sessions WHERE token_hash = $1", [hash]);
}
