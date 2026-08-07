"use client";

import { motion } from "motion/react";

export function RatingStars({ rating, size = "text-sm" }: { rating: number; size?: string }) {
  return (
    <span className={`${size} tracking-tight text-gold`} aria-label={`${rating} out of 5 stars`}>
      {"★".repeat(Math.round(rating))}
      <span className="text-line">{"★".repeat(5 - Math.round(rating))}</span>
    </span>
  );
}

export function RatingInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1 text-3xl">
      {[1, 2, 3, 4, 5].map((n) => (
        <motion.button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-label={`${n} stars`}
          className={n <= value ? "text-gold" : "text-line hover:text-gold/50"}
          whileHover={{ scale: 1.25, rotate: -8 }}
          whileTap={{ scale: 0.85 }}
          animate={n <= value ? { scale: [1, 1.3, 1] } : {}}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
        >
          ★
        </motion.button>
      ))}
    </div>
  );
}
