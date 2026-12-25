import type { Context } from "hono";

export const mediaUrl = (c: Context, name: string) => `${new URL(c.req.url).origin}/media/${name}`;

/** Only pictures uploaded here: a link to another site would let its owner track every reader. */
export const isOwnMedia = (c: Context, url: string) =>
  url.startsWith(mediaUrl(c, "")) && /\/media\/[0-9a-f]{32}\.(jpg|png|webp|gif)$/.test(url);
