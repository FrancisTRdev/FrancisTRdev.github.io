"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Calendar, MoveUpRight, MoveRight, Pin, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/utils";
import SectionHeading from "./SectionHeading";

type DevToUser = {
  name?: string;
  username?: string;
};

type DevBlog = {
  id: number;
  title: string;
  url: string;
  user: DevToUser;
  cover_image: string;
  social_image: string;
  published_timestamp: string;
  positive_reactions_count: number;
  description: string;
};

export function formatDate(isoString: string | number | Date) {
  return new Date(isoString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const PINNED_TITLES: Record<string, string> = {
  "Get Started on Dev.to! A Beginner's Guide to Engage with the Community! 💡":
    "🗺️ Listed as DEV's Official Community Resource Guide",
  "I used Google Gemini for the First Time. A Deep Analysis of my Experience so far! ✨":
    `🏆 Winner of the "Google Gemini: Writing Challenge"`,
};

const DEV_PROFILE_URL = "https://dev.to/francistrdev";

// dev.to serves cover images at 1000×420; reserving that ratio keeps every
// card the same shape and avoids layout shift while images load.
const COVER_WIDTH = 1000;
const COVER_HEIGHT = 420;

const FALLBACK_IMAGE =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzg0MCIgaGVpZ2h0PSIyMTYwIiB2aWV3Qm94PSIwIDAgMzg0MCAyMTYwIiBmaWxsPSJub25lIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgo8cmVjdCB3aWR0aD0iMzg0MCIgaGVpZ2h0PSIyMTYwIiBmaWxsPSIjMTQxNDE0Ii8+Cjx0ZXh0IHg9IjE5MjAiIHk9IjExODAiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiM2YjcyODAiIGZvbnQtc2l6ZT0iOTYiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmaWxsLW9wYWNpdHk9IjAuNSI+Tm8gSW1hZ2U8L3RleHQ+Cjwvc3ZnPg==";

function TiltCard({ children }: { children: ReactNode }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (
      !cardRef.current ||
      !contentRef.current ||
      typeof window === "undefined" ||
      window.innerWidth < 768
    ) {
      return;
    }
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (frameRef.current !== null) return;

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      if (!cardRef.current || !contentRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const x = pointerRef.current.x - rect.left;
      const y = pointerRef.current.y - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = ((centerY - y) / centerY) * 5;
      const rotateY = ((x - centerX) / centerX) * 5;
      contentRef.current.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
      contentRef.current.style.setProperty("--mouse-x", `${x}px`);
      contentRef.current.style.setProperty("--mouse-y", `${y}px`);
    });
  };

  const handleMouseLeave = () => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
    }
    // The highlight keeps its last position so it fades out in place.
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      if (!contentRef.current) return;
      contentRef.current.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        perspective: "1000px",
        transformStyle: "preserve-3d",
      }}
      className="w-full"
    >
      <div
        ref={contentRef}
        style={{
          transition: "transform 0.1s ease-out",
          willChange: "transform",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function BlogSkeleton() {
  return (
    <ul role="list" className="flex flex-col gap-8" aria-hidden="true">
      {Array.from({ length: 3 }, (_, i) => (
        <li key={i}>
          <Card className="animate-pulse p-6">
            <div className="mb-4 aspect-[1000/420] w-full rounded-md bg-muted" />
            <div className="mb-2 h-6 rounded bg-muted" />
            <div className="mb-1 h-4 w-1/3 rounded bg-muted" />
            <div className="h-4 w-3/4 rounded bg-muted" />
          </Card>
        </li>
      ))}
    </ul>
  );
}

function BlogError() {
  return (
    <div className="py-12 text-center">
      <p className="mb-4 text-muted-foreground">
        Unable to load blog posts at the moment.
      </p>
      <p className="text-sm text-muted-foreground">
        Please check back later or visit my Dev.to profile directly.
      </p>
      <a
        href={DEV_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Visit Francis Tran's Dev.to profile"
        className="mt-4 inline-flex items-center text-primary hover:underline"
      >
        Visit Dev.to Profile <MoveRight className="ml-1 h-4 w-4" />
      </a>
    </div>
  );
}

function BlogCard({ article, pinLabel }: { article: DevBlog; pinLabel?: string }) {
  const imgSrc =
    (article.cover_image && article.cover_image.trim()) ||
    (article.social_image && article.social_image.trim()) ||
    FALLBACK_IMAGE;

  return (
    <a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Read blog post: ${article.title}`}
      className="group block rounded-lg focus:outline-none"
    >
      <TiltCard>
        <Card
          className={cn(
            "relative w-full overflow-hidden p-6",
            "transition-[transform,box-shadow,border-color] duration-200",
            "group-hover:-translate-y-0.5 group-hover:border-primary/60 group-hover:shadow-md",
            "group-focus-visible:ring-2 group-focus-visible:ring-primary/60 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background",
            pinLabel && "pinned-border-animation border-transparent pt-12",
          )}
          data-pinned={pinLabel ? "true" : "false"}
        >
          {pinLabel && (
            <div className="absolute left-0 top-0 z-10">
              <span className="pinned-badge-border-animation inline-flex items-center justify-center gap-2 rounded-br-md bg-card/40 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-white shadow-sm [text-shadow:0_1px_0_#000,-1px_0_0_#000,1px_0_0_#000,0_-1px_0_#000]">
                <Pin className="h-3.5 w-3.5 stroke-[3px]" aria-hidden="true" />
                Pinned
              </span>
            </div>
          )}

          {/* Mouse-following highlight; TiltCard sets --mouse-x / --mouse-y. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-[0.15]"
            style={{
              background:
                "radial-gradient(600px circle at var(--mouse-x) var(--mouse-y), var(--shiny-color), transparent 80%)",
            }}
          />

          <CardHeader className="relative mb-4 p-0">
            <Image
              src={imgSrc}
              alt={`Cover image for ${article.title}`}
              width={COVER_WIDTH}
              height={COVER_HEIGHT}
              className="aspect-[1000/420] w-full rounded-md border border-muted-foreground/20 bg-[#141414] object-cover transition-[filter] duration-300 group-hover:brightness-110"
              loading="lazy"
            />
          </CardHeader>

          <CardContent className="relative flex w-full flex-col p-0">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="flex flex-1 flex-col gap-2 text-lg font-bold leading-tight text-primary">
                {pinLabel && (
                  <span
                    className="inline-flex w-fit items-center gap-1 rounded-sm bg-amber-200/25 p-2 text-[11px] uppercase tracking-wide text-amber-300 ring-1 ring-amber-300/60"
                    title={pinLabel}
                  >
                    {pinLabel}
                  </span>
                )}
                <span className="break-words">{article.title}</span>
              </div>

              <MoveUpRight
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:-translate-y-1 group-hover:translate-x-1 motion-reduce:transition-none"
              />
            </div>

            <div className="mb-3 flex items-center gap-4 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                <time dateTime={article.published_timestamp}>
                  {formatDate(article.published_timestamp)}
                </time>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                {article.positive_reactions_count}
              </span>
            </div>

            <CardDescription className="leading-relaxed">
              {article.description}
            </CardDescription>
          </CardContent>
        </Card>
      </TiltCard>
    </a>
  );
}

export default function Blog() {
  const [articles, setArticles] = useState<DevBlog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isUnmounted = false;
    let currentController: AbortController | null = null;

    const fetchArticles = () => {
      currentController?.abort();
      currentController = new AbortController();

      const url = new URL("https://dev.to/api/articles");
      url.searchParams.set("username", "francistrdev");
      url.searchParams.set("per_page", "100");

      fetch(url.toString(), {
        cache: "default",
        signal: currentController.signal,
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data: DevBlog[]) => {
          if (isUnmounted) return;
          setArticles(data);
          setError(null);
          setLoading(false);
        })
        .catch((err) => {
          if (isUnmounted) return;
          if (err instanceof DOMException && err.name === "AbortError") return;

          console.error("Failed to fetch articles:", err);
          setError("Unable to load blog posts at the moment.");
          setLoading(false);
        });
    };

    fetchArticles();

    return () => {
      isUnmounted = true;
      currentController?.abort();
    };
  }, []);

  let content: ReactNode;

  if (loading) {
    content = <BlogSkeleton />;
  } else if (error) {
    content = <BlogError />;
  } else {
    // Identify most recent top 3 posts (by published date)
    const recentTop3Ids = [...articles]
      .sort(
        (a, b) =>
          new Date(b.published_timestamp).getTime() -
          new Date(a.published_timestamp).getTime()
      )
      .slice(0, 3)
      .map((a) => a.id);

    // Ensure pinned posts appear at the top (stable ordering)
    const sortedArticles = articles
      .map((a, idx) => ({ a, idx, pin: !!PINNED_TITLES[a.title] }))
      .sort((x, y) => {
        if (x.pin === y.pin) return x.idx - y.idx;
        return x.pin ? -1 : 1;
      })
      .map((x) => x.a);

    // Show only recent (top 3) OR pinned
    const filteredArticles = sortedArticles.filter(
      (a) => recentTop3Ids.includes(a.id) || !!PINNED_TITLES[a.title]
    );

    content = (
      <>
        <ul role="list" className="flex flex-col gap-8">
          {filteredArticles.map((article) => (
            <li key={article.id}>
              <BlogCard article={article} pinLabel={PINNED_TITLES[article.title]} />
            </li>
          ))}
        </ul>

        <div className="mt-12 flex">
          <a
            className="group inline-flex items-center font-medium leading-tight text-foreground transition-colors hover:text-primary focus-visible:text-primary"
            href={DEV_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            View All Posts
            <MoveRight
              aria-hidden="true"
              className="ml-1 inline-block h-5 w-5 shrink-0 -translate-y-px transition-transform group-hover:translate-x-2 group-focus-visible:translate-x-2 motion-reduce:transition-none"
            />
          </a>
        </div>
      </>
    );
  }

  return (
    <section id="blog" className="scroll-mt-16" data-section="blog">
      <SectionHeading>Blog</SectionHeading>
      {content}
    </section>
  );
}
