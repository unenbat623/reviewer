export function Avatar({
  user,
  size = 40,
  className = "",
}: {
  user: { display_name: string; avatar_url: string | null };
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-accent-soft font-display text-accent ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {user.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.avatar_url}
          alt={user.display_name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        user.display_name[0]?.toUpperCase()
      )}
    </span>
  );
}
