import { Hono } from "hono";
import type { App } from "../env";
import { requireUser } from "../lib/auth";
import { fail, nowIso } from "../lib/http";
import { mediaUrl } from "../lib/media";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const MAX_BYTES = 5 * 1024 * 1024;
const PER_DAY = 40;
// R2 stores 10 GB for free. Uploads stop before that, so photos can never cause a bill.
const MAX_TOTAL_BYTES = 9 * 1024 ** 3;

/** Looks at the content itself: the name and type that a client sends prove nothing. */
function imageKind(bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.subarray(0, 12));
  if (head.startsWith("\xff\xd8\xff")) return "jpg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "gif";
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") return "webp";
  return null;
}

export const uploads = new Hono<App>();

uploads.post("/media", requireUser, async (c) => {
  const file = (await c.req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) fail(422, "Send the image as the form field 'file'");
  if (file.size > MAX_BYTES) fail(413, "Image too large (max 5 MB)");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = imageKind(bytes) ?? fail(415, "Only JPEG, PNG, WebP or GIF images are allowed");
  const name = `${crypto.randomUUID().replaceAll("-", "")}.${kind}`;

  // The limits are part of the INSERT, so parallel uploads cannot slip past them.
  const { meta } = await c.env.DB.prepare(`INSERT INTO media (name, user_id, size, created_at) SELECT ?1, ?2, ?3, ?4
    WHERE (SELECT COUNT(*) FROM media WHERE user_id = ?2 AND created_at > ?5) < ?6 AND (SELECT COALESCE(SUM(size), 0) FROM media) + ?3 <= ?7`)
    .bind(name, c.var.user.id, bytes.length, nowIso(), new Date(Date.now() - 86_400_000).toISOString(), PER_DAY, MAX_TOTAL_BYTES).run();
  if (!meta.changes) fail(429, `Photo limit reached (${PER_DAY} a day). Try again tomorrow`);
  await c.env.MEDIA.put(name, bytes, { httpMetadata: { contentType: TYPES[kind] } });
  return c.json({ url: mediaUrl(c, name) }, 201);
});

export const media = new Hono<App>();

media.get("/:name{[0-9a-f]{32}\\.(jpg|png|webp|gif)}", async (c) => {
  const name = c.req.param("name");
  const object = await c.env.MEDIA.get(name);
  if (!object) fail(404, "Not Found");
  return c.body(object.body as unknown as ReadableStream, 200, {
    "Content-Type": TYPES[name.split(".")[1]],
    "Content-Length": String(object.size),
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
});
