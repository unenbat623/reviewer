import { serverApi } from "@/lib/server-api";

type Digest = {
  top_pros: [string, number][];
  top_cons: [string, number][];
  recommend_pct: number | null;
  quote: string | null;
  quote_author: string | null;
};

export async function DigestCard({ itemId }: { itemId: string }) {
  let d: Digest;
  try {
    d = await serverApi<Digest>(`/items/${itemId}/digest`);
  } catch {
    return null;
  }
  if (!d.top_pros.length && !d.top_cons.length && !d.quote) return null;

  return (
    <div className="rise mb-8 rounded-xl border border-line bg-surface p-5" style={{ animationDelay: "100ms" }}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">What people say</h2>
        {d.recommend_pct != null && (
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-accent">
            {d.recommend_pct}% recommend
          </span>
        )}
      </div>
      {(d.top_pros.length > 0 || d.top_cons.length > 0) && (
        <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
          {d.top_pros.map(([label, count]) => (
            <span key={label} className="rounded-full bg-accent-soft px-2.5 py-1 text-accent tabular-nums">
              + {label}{count > 1 && ` ×${count}`}
            </span>
          ))}
          {d.top_cons.map(([label, count]) => (
            <span key={label} className="rounded-full bg-gold-soft px-2.5 py-1 text-gold tabular-nums">
              − {label}{count > 1 && ` ×${count}`}
            </span>
          ))}
        </div>
      )}
      {d.quote && (
        <blockquote className="border-l-2 border-accent pl-3 text-sm italic text-muted">
          “{d.quote}” <span className="not-italic">— {d.quote_author}</span>
        </blockquote>
      )}
    </div>
  );
}
