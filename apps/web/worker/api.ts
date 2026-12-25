import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { App } from "./env";
import { ValidationError } from "./lib/http";
import auth from "./routes/auth";
import battles from "./routes/battles";
import catalog from "./routes/catalog";
import collections from "./routes/collections";
import communities from "./routes/communities";
import copilot from "./routes/copilot";
import discovery from "./routes/discovery";
import imports from "./routes/imports";
import { media, uploads } from "./routes/media";
import reviews from "./routes/reviews";
import { social, socket } from "./routes/social";

const app = new Hono<App>();

// Before the middleware below: the headers of a WebSocket upgrade cannot be changed.
app.route("/v1", socket);

app.use(secureHeaders());
app.use("/v1/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

const MB = 1024 * 1024;
const smallBody = bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.json({ detail: "Request is too large" }, 413) });
// The form around a file needs some room of its own.
const photoBody = bodyLimit({ maxSize: 5 * MB + 64 * 1024, onError: (c) => c.json({ detail: "Image too large (max 5 MB)" }, 413) });
const csvBody = bodyLimit({ maxSize: 2 * MB + 64 * 1024, onError: (c) => c.json({ detail: "File too large (max 2 MB)" }, 413) });
app.use((c, next) => (c.req.path === "/v1/media" ? photoBody : c.req.path === "/v1/imports" ? csvBody : smallBody)(c, next));

app.get("/healthz", (c) => c.json({ status: "ok" }));
app.route("/media", media);
// Reviews and discovery come before the catalog, whose /items/{category}/{slug} would catch /items/{id}/reviews.
for (const routes of [auth, reviews, discovery, catalog, social, collections, communities, battles, uploads, imports, copilot]) {
  app.route("/v1", routes as Hono<App>);
}

app.notFound((c) => c.json({ detail: "Not Found" }, 404));

app.onError((error, c) => {
  if (error instanceof ValidationError) return c.json({ detail: error.issues }, 422);
  if (error instanceof HTTPException) return c.json({ detail: error.message }, error.status);
  console.error(error);
  return c.json({ detail: "Something went wrong. Try again" }, 500);
});

export default app;
