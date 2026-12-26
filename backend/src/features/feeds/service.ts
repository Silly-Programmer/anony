import { z } from "zod";
import { parse } from "../../core/input.ts";
import type { Cursor } from "../posts/index.ts";

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

export const encodeCursor = (row: Cursor) =>
  Buffer.from(`${row.created_at.toISOString()}|${row.id}`).toString("base64url");

export function decodeCursor(value: string): Cursor {
  const [time, id] = parse(cursorSchema, Buffer.from(value, "base64url").toString().split("|"));
  return { created_at: new Date(time), id };
}
