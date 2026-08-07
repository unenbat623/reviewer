"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: object) => void;
          renderButton: (el: HTMLElement, options: object) => void;
        };
      };
    };
  }
}

function finishAuth(data: { token: string; user: object }, router: { push: (p: string) => void }) {
  localStorage.setItem("lr_token", data.token);
  localStorage.setItem("lr_user", JSON.stringify(data.user));
  window.dispatchEvent(new Event("lr-auth"));
  router.push("/");
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleReady, setGoogleReady] = useState<boolean | null>(null);
  const googleDiv = useRef<HTMLDivElement>(null);

  const onGoogleCredential = useCallback(
    async (response: { credential: string }) => {
      setError(null);
      const res = await fetch(`${API_URL}/auth/google`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });
      const data = await res.json();
      if (!res.ok)
        return setError(typeof data.detail === "string" ? data.detail : "Google sign-in failed");
      finishAuth(data, router);
    },
    [router]
  );

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/auth/config`)
      .then((r) => r.json())
      .then(({ google_client_id }) => {
        if (cancelled) return;
        if (!google_client_id) return setGoogleReady(false);
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.onload = () => {
          if (cancelled || !window.google || !googleDiv.current) return;
          window.google.accounts.id.initialize({
            client_id: google_client_id,
            callback: onGoogleCredential,
          });
          window.google.accounts.id.renderButton(googleDiv.current, {
            theme: "outline",
            size: "large",
            width: 320,
            text: "continue_with",
          });
          setGoogleReady(true);
        };
        document.head.appendChild(script);
      })
      .catch(() => setGoogleReady(false));
    return () => {
      cancelled = true;
    };
  }, [onGoogleCredential]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body =
        mode === "login"
          ? { email: form.email, password: form.password }
          : { username: form.username, email: form.email, password: form.password };
      const res = await fetch(`${API_URL}/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed");
      finishAuth(data, router);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none transition-colors focus:border-accent";

  return (
    <div className="rise mx-auto max-w-sm pt-4 sm:pt-10">
      <div className="mb-8 text-center">
        <div className="stamp mx-auto mb-4 inline-flex rotate-[-2deg] items-center rounded border-2 border-accent px-3 py-1 text-xs font-bold uppercase tracking-[0.15em] text-accent">
          Life Passport
        </div>
        <h1 className="font-display text-3xl" style={{ textWrap: "balance" }}>
          {mode === "login" ? "Welcome back" : "Start stamping your life"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {mode === "login" ? "Pick up where you left off." : "Every experience becomes part of your story."}
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        {googleReady !== false && (
          <>
            <div ref={googleDiv} className="flex justify-center" />
            {googleReady === null && (
              <div className="h-10 animate-pulse rounded-full bg-line/50" />
            )}
            <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
              <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={submit} className="flex flex-col gap-3">
          {mode === "register" && (
            <input
              className={input}
              placeholder="username (a-z, 0-9, _)"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
            />
          )}
          <input
            type="email"
            className={input}
            placeholder="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          <input
            type="password"
            className={input}
            placeholder="password (min 8 chars)"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <button
            disabled={busy}
            className="press rounded-lg bg-accent py-2.5 text-sm font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "…" : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>

      <button
        className="mt-5 w-full text-center text-sm text-accent hover:underline"
        onClick={() => setMode(mode === "login" ? "register" : "login")}
      >
        {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
      <p className="mt-6 text-center text-xs text-muted">Demo: demo@lifereview.app / password123</p>
    </div>
  );
}
