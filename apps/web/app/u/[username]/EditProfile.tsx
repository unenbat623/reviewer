"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { API_URL, authHeaders, type User } from "@/lib/api";
import { Avatar } from "@/components/Avatar";

export function EditProfile({ user, onSaved }: { user: User; onSaved: (u: User) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ display_name: user.display_name, bio: user.bio ?? "" });
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function uploadAvatar(files: FileList | null) {
    if (!files?.[0]) return;
    const fd = new FormData();
    fd.append("file", files[0]);
    const res = await fetch(`${API_URL}/media`, { method: "POST", headers: authHeaders(), body: fd });
    const data = await res.json();
    if (res.ok) setAvatarUrl(data.url);
    else setError(typeof data.detail === "string" ? data.detail : "Upload failed");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/me`, {
        method: "PATCH",
        headers: { "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          display_name: form.display_name,
          bio: form.bio || null,
          avatar_url: avatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Save failed");
      localStorage.setItem("lr_user", JSON.stringify(data));
      window.dispatchEvent(new Event("lr-auth"));
      onSaved(data);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="press rounded-full border border-line px-4 py-1.5 text-sm text-muted transition-colors hover:border-accent hover:text-accent">
          Edit profile
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-[rise_.2s_ease]" />
        <Dialog.Content className="stamp-pop fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-surface p-6 shadow-2xl">
          <Dialog.Title className="mb-4 font-display text-xl">Edit profile</Dialog.Title>
          <form onSubmit={save} className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <Avatar user={{ display_name: form.display_name, avatar_url: avatarUrl }} size={64} />
              <label className="press cursor-pointer rounded-lg border border-dashed border-line px-3 py-2 text-sm text-muted transition-colors hover:border-accent hover:text-accent">
                Change photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => uploadAvatar(e.target.files)}
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Display name
              <input
                className={input}
                value={form.display_name}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                maxLength={80}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Bio
              <textarea
                className={`${input} min-h-20`}
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                maxLength={500}
                placeholder="Tell people what you review…"
              />
            </label>
            {error && <p className="text-sm text-danger">{error}</p>}
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <button type="button" className="press rounded-lg border border-line px-4 py-2 text-sm text-muted">
                  Cancel
                </button>
              </Dialog.Close>
              <button
                disabled={busy}
                className="press rounded-lg bg-accent px-4 py-2 text-sm font-medium text-paper hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
