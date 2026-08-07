import Link from "next/link";
import type { Review } from "@/lib/api";
import { Avatar } from "./Avatar";
import { RatingStars } from "./RatingStars";
import { ReviewActions } from "./ReviewActions";

export function ReviewCard({
  review,
  showItem = true,
  delay = 0,
}: {
  review: Review;
  showItem?: boolean;
  delay?: number;
}) {
  const when = review.experienced_on ?? review.created_at.slice(0, 10);
  const item = review.item;

  return (
    <article
      className="rise lift overflow-hidden rounded-2xl border border-line bg-surface"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-stretch">
        {/* ---- poster rail ---- */}
        {showItem && (
          <Link
            href={`/i/${item.category.slug}/${item.slug}`}
            className="img-zoom relative block w-28 shrink-0 self-stretch overflow-hidden bg-accent-soft sm:w-36"
            aria-label={item.name}
          >
            {item.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.image_url}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-5xl opacity-50">
                {item.category.icon}
              </span>
            )}
            <span className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute bottom-2 left-2.5 text-sm font-bold tabular-nums text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">
              ★ {review.rating}
            </span>
          </Link>
        )}

        {/* ---- content ---- */}
        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <Link
              href={`/u/${review.user.username}`}
              className="flex items-center gap-1.5 font-semibold text-ink hover:text-accent"
            >
              <Avatar user={review.user} size={22} />
              {review.user.display_name}
              {review.user.is_verified && <span className="text-accent">✓</span>}
            </Link>
            <span>
              {showItem ? "stamped" : "reviewed"} · {when}
            </span>
            {review.would_recommend != null && (
              <span className="ml-auto hidden sm:inline">
                {review.would_recommend ? "✓ recommends" : "✗ doesn't recommend"}
              </span>
            )}
          </div>

          {showItem && (
            <Link
              href={`/i/${item.category.slug}/${item.slug}`}
              className="group/item block"
            >
              <h3
                className="font-display text-xl leading-snug transition-colors group-hover/item:text-accent sm:text-2xl"
                style={{ textWrap: "balance" }}
              >
                {item.name}
              </h3>
              <span className="text-xs text-muted">
                {item.category.icon} {item.category.name}
                {item.city && ` · ${item.city}`}
              </span>
            </Link>
          )}

          <div className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${showItem ? "mt-2" : ""}`}>
            <RatingStars rating={review.rating} size={showItem ? "text-sm" : "text-base"} />
            {review.title && (
              <span className={`font-semibold ${showItem ? "text-[15px]" : "font-display text-lg"}`}>
                {review.title}
              </span>
            )}
          </div>

          {review.body && (
            <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-ink/85">{review.body}</p>
          )}

          {(review.pros.length > 0 || review.cons.length > 0) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
              {review.pros.slice(0, 3).map((p) => (
                <span key={p} className="rounded-full bg-accent-soft px-2 py-0.5 text-accent">
                  + {p}
                </span>
              ))}
              {review.cons.slice(0, 2).map((c) => (
                <span key={c} className="rounded-full bg-gold-soft px-2 py-0.5 text-gold">
                  − {c}
                </span>
              ))}
            </div>
          )}

          {review.photos.length > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {review.photos.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="img-zoom block h-24 w-32 shrink-0 overflow-hidden rounded-lg border border-line"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="Review photo" loading="lazy" className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          )}

          <div className="mt-3">
            <ReviewActions
              reviewId={review.id}
              likeCount={review.like_count}
              helpfulCount={review.helpful_count}
              commentCount={review.comment_count}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
