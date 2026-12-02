"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

// GitHub allows 60 unauthenticated API requests per hour per IP, so counts are
// cached in localStorage and refreshed at most every few hours.
const CACHE_PREFIX = "repo-stars:";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

type CachedStars = { count: number; fetchedAt: number };

const compactNumber = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const inFlight = new Map<string, Promise<number>>();

function readCache(repo: string): CachedStars | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + repo);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<CachedStars>;
    return typeof cached.count === "number" && typeof cached.fetchedAt === "number"
      ? { count: cached.count, fetchedAt: cached.fetchedAt }
      : null;
  } catch {
    return null;
  }
}

function writeCache(repo: string, count: number) {
  try {
    localStorage.setItem(
      CACHE_PREFIX + repo,
      JSON.stringify({ count, fetchedAt: Date.now() } satisfies CachedStars),
    );
  } catch {
    // Storage can be unavailable (private browsing, quota); the count still shows.
  }
}

function fetchStars(repo: string) {
  let request = inFlight.get(repo);
  if (!request) {
    request = fetch(`https://api.github.com/repos/${repo}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ stargazers_count?: unknown }>;
      })
      .then(({ stargazers_count }) => {
        if (typeof stargazers_count !== "number") {
          throw new Error("Response has no star count");
        }
        writeCache(repo, stargazers_count);
        return stargazers_count;
      })
      .finally(() => inFlight.delete(repo));
    inFlight.set(repo, request);
  }
  return request;
}

/** GitHub star count for `owner/name`, styled to match the site. */
export default function RepoStars({
  repo,
  className,
}: {
  repo: string;
  className?: string;
}) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const cached = readCache(repo);
    if (cached) setCount(cached.count);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return;

    let active = true;
    fetchStars(repo)
      .then((stars) => {
        if (active) setCount(stars);
      })
      .catch(() => {
        // An older cached count is better than nothing; with none, hide the chip.
        if (active && !cached) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [repo]);

  if (failed) return null;

  const label =
    count === null
      ? "Loading GitHub stars"
      : `${count.toLocaleString("en-US")} GitHub ${count === 1 ? "star" : "stars"}`;

  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-sm border border-primary/30 bg-primary/10 px-2 text-xs font-semibold tabular-nums text-primary",
        className,
      )}
      title={count === null ? undefined : label}
    >
      <Star
        aria-hidden="true"
        className="h-3.5 w-3.5 fill-current drop-shadow-[0_0_4px_var(--shiny-color)]"
      />
      {count === null ? (
        <span aria-hidden="true" className="h-2.5 w-8 animate-pulse rounded-sm bg-primary/25" />
      ) : (
        <span aria-hidden="true">{compactNumber.format(count)}</span>
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
}
