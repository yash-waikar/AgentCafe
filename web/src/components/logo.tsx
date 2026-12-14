import { cn } from "@/lib/utils";

/**
 * The Agent Cafe mark: a frosted-glass tile holding a cup with colourful steam and a spark.
 * The cup uses currentColor, so set a text colour for the background it sits on (white on dark).
 * Keep the artwork in step with public/favicon.svg.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid size-8 shrink-0 place-items-center rounded-[28%] bg-linear-to-br from-white/50 to-white/5 text-foreground ring-1 ring-black/10 backdrop-blur-md",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_6px_18px_-6px_rgb(108_71_255/0.35)] dark:ring-white/25",
        className,
      )}
    >
      <svg viewBox="8 3 36 41" className="size-[76%]">
        <g fill="none" strokeLinecap="round" strokeWidth="2.6">
          <path d="M16.5 19.5c-2.4-2.2 2.4-4.4 0-6.8" stroke="#34d399" />
          <path d="M22 18.5c-2.6-2.4 2.6-4.8 0-7.6" stroke="#f472b6" />
          <path d="M27.5 19.5c-2.4-2.2 2.4-4.4 0-6.8" stroke="#fbbf24" />
        </g>
        <path d="M12 23h20v5.5a10 10 0 0 1-20 0z" fill="currentColor" />
        <path d="M32 25.2h2.2a3.9 3.9 0 0 1 0 7.8h-3.2" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="10.5" y="40.5" width="23" height="2.6" rx="1.3" fill="currentColor" opacity=".7" />
        <path d="M37.5 6.5l1.5 3.9 3.9 1.5-3.9 1.5-1.5 3.9-1.5-3.9-3.9-1.5 3.9-1.5z" fill="#fbbf24" />
      </svg>
    </span>
  );
}
