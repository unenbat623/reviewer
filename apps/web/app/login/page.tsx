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

function FieldIcon({ path }: { path: string }) {
  return (
    <svg
      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
}

const icons = {
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  mail: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z M3.5 7l8.5 6 8.5-6",
  lock: "M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z M8 11V7a4 4 0 0 1 8 0v4",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeOff:
    "M3 3l18 18 M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.9 17.9 0 0 1-3 3.9 M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.7-1.3 M9.9 9.9a3 3 0 0 0 4.2 4.2",
};

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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

  function switchMode(next: "login" | "register") {
    if (next === mode) return;
    setMode(next);
    setError(null);
  }

  const input =
    "w-full rounded-xl border border-line bg-paper py-3 pl-10 pr-3 text-sm outline-none transition-all placeholder:text-muted/70 focus:border-accent focus:shadow-[0_0_0_4px_var(--glow)]";

  return (
    <div className="login-scene relative mx-auto max-w-sm pt-4 sm:pt-10">
      {/* decorative passport stamps behind the card */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 select-none">
        <div className="absolute -left-24 top-6 hidden rotate-[-14deg] rounded-full border-2 border-dashed border-accent/25 px-6 py-8 text-[10px] font-bold uppercase tracking-[0.2em] text-accent/25 sm:block">
          Arrived
          <br />
          {new Date().getFullYear()}
        </div>
        <div className="absolute -right-24 bottom-24 hidden rotate-[11deg] rounded-lg border-2 border-gold/25 px-5 py-4 text-[10px] font-bold uppercase tracking-[0.2em] text-gold/30 sm:block">
          Life
          <br />
          Review
        </div>
        <div className="absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--glow),transparent_65%)]" />
      </div>

      <div className="rise mb-7 text-center">
        <div className="stamp-pop mx-auto mb-4 inline-flex rotate-[-2deg] items-center rounded border-2 border-accent px-3 py-1 text-xs font-bold uppercase tracking-[0.15em] text-accent">
          Life Passport
        </div>
        <div key={mode} className="rise">
          <h1 className="font-display text-3xl" style={{ textWrap: "balance" }}>
            {mode === "login" ? "Welcome back" : "Start stamping your life"}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {mode === "login"
              ? "Pick up where you left off."
              : "Every experience becomes part of your story."}
          </p>
        </div>
      </div>

      <div className="rise rounded-3xl border border-line bg-surface/85 p-6 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_24px_48px_-24px_rgb(0_0_0/0.25)] backdrop-blur sm:p-7">
        {/* mode toggle */}
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`press rounded-lg py-2 text-sm font-medium transition-all ${
                mode === m
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              {m === "login" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {googleReady !== false && (
          <>
            <div ref={googleDiv} className="flex justify-center" />
            {googleReady === null && <div className="skeleton h-10 rounded-full" />}
            <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
              <span className="h-px flex-1 bg-line" /> or with email{" "}
              <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={submit} className="flex flex-col gap-3">
          {mode === "register" && (
            <div className="relative">
              <FieldIcon path={icons.user} />
              <input
                className={input}
                placeholder="username (a-z, 0-9, _)"
                autoComplete="username"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
              />
            </div>
          )}
          <div className="relative">
            <FieldIcon path={icons.mail} />
            <input
              type="email"
              className={input}
              placeholder="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div className="relative">
            <FieldIcon path={icons.lock} />
            <input
              type={showPassword ? "text" : "password"}
              className={`${input} pr-11`}
              placeholder="password (min 8 chars)"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted transition-colors hover:text-ink"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d={showPassword ? icons.eyeOff : icons.eye} />
              </svg>
            </button>
          </div>

          {error && (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            disabled={busy}
            className="press group mt-1 flex items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-paper transition-all hover:bg-accent-2 hover:shadow-[0_8px_24px_-8px_var(--glow)] disabled:opacity-50"
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper/40 border-t-paper" />
            ) : (
              <>
                {mode === "login" ? "Sign in" : "Create account"}
                <svg
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M5 12h14 M13 6l6 6-6 6" />
                </svg>
              </>
            )}
          </button>
        </form>
      </div>

      <button
        type="button"
        onClick={() => {
          setForm({ ...form, email: "demo@lifereview.app", password: "password123" });
          switchMode("login");
        }}
        className="press mx-auto mt-6 flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-ink"
      >
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
        Try the demo — demo@lifereview.app
      </button>
    </div>
  );
}
