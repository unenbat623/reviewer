import { env } from "cloudflare:workers";
import { notFound } from "next/navigation";
import app from "@/worker/api";

/** For server components. The API lives in the same Worker, so this is a function call and not a network request. */
export async function serverApi<T>(path: string): Promise<T> {
  const response = await app.request(`/v1${path}`, {}, env as never);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as T;
}
