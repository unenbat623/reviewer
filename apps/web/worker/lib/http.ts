import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export function fail(status: 401 | 404 | 409 | 413 | 415 | 422 | 429 | 501 | 502 | 503, detail: string): never {
  throw new HTTPException(status, { message: detail });
}

export type Issue = { type: string; loc: (string | number)[]; msg: string };

/** Answered as 422 with a list of issues, the shape clients of this API already know. */
export class ValidationError extends Error {
  constructor(readonly issues: Issue[]) {
    super("Validation failed");
  }
}

export function validate<T>(schema: z.ZodType<T>, value: unknown, where: "body" | "path" | "query", name?: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new ValidationError(result.error.issues.map((issue) => ({
    type: issue.code ?? "invalid",
    loc: [where, ...(name ? [name] : []), ...issue.path.map((part) => (typeof part === "symbol" ? String(part) : part))],
    msg: issue.message,
  })));
}

export async function readBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  const text = await c.req.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ValidationError([{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }]);
  }
  return validate(schema, body, "body");
}

export const newId = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

/** Reads one query parameter through a schema; anything unparseable is a 422. */
export const query = <T>(c: Context, name: string, schema: z.ZodType<T>) => validate(schema, c.req.query(name), "query", name);

export const limitParam = (fallback: number, max: number) => z.coerce.number().int().min(1).max(max).default(fallback);
export const offsetParam = z.coerce.number().int().min(0).max(1_000_000).default(0);

/** Trimmed text, where an empty string means "not given". */
export const optionalText = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null);
