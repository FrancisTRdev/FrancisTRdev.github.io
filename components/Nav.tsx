"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ElementType,
} from "react";
import { Button } from "@/components/ui/button";
import { Mail, MailOpen, Github, Linkedin } from "lucide-react";
import { FaDev } from "react-icons/fa";
import { SiLeetcode } from "react-icons/si";
import { cn } from "@/lib/utils";
import PokemonProfile from "./PokemonProfile";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type NavItem = {
  name: string;
  href: string;
};

type Pokemon = {
  id: number;
  name: string;
  image?: string;
  rarity?: "common" | "uncommon" | "rare" | "legendary";
};

type SocialLink = {
  href: string;
  label: string;
  icon: ElementType;
};

// ---------------------------------------------------------------------------
// Hook: useActiveSection
// Tracks which <section id="..."> is currently in view so the side nav
// can highlight the matching link.
// ---------------------------------------------------------------------------

function useActiveSection() {
  const [activeSection, setActiveSection] = useState<string>("");

  useEffect(() => {
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>("section[id]")
    );
    const headerOffset = 96;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;

      requestAnimationFrame(() => {
        const scrollPos = window.scrollY + headerOffset + 1;
        let current = sections[0]?.id;

        for (const section of sections) {
          if (section.offsetTop <= scrollPos) {
            current = section.id;
          }
        }

        if (current) {
          setActiveSection((previous) =>
            previous === current ? previous : current,
          );
        }
        ticking = false;
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return activeSection;
}

// ---------------------------------------------------------------------------
// Hook: usePokemonCatch
// Drives the "hover to charge, reveal a random Pokémon" profile picture.
// Refs mirror state so the mouse/transition handlers always read fresh
// values without needing to be re-created on every render.
// ---------------------------------------------------------------------------

function usePokemonCatch() {
  const [isCharging, setIsCharging] = useState(false);
  const [hasCompletedProgress, setHasCompletedProgress] = useState(false);
  const [hasEvolved, setHasEvolved] = useState(false);
  const [pokemon, setPokemon] = useState<Pokemon[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasCompletedProgressRef = useRef(false);
  const hasEvolvedRef = useRef(false);
  const pokemonRef = useRef<Pokemon[] | null>(null);
  const isLoadingRef = useRef(false);
  const hasRequestedRef = useRef(false);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    hasCompletedProgressRef.current = hasCompletedProgress;
  }, [hasCompletedProgress]);

  useEffect(() => {
    hasEvolvedRef.current = hasEvolved;
  }, [hasEvolved]);

  useEffect(() => {
    pokemonRef.current = pokemon;
  }, [pokemon]);

  useEffect(() => {
    isLoadingRef.current = isLoading;
  }, [isLoading]);

  const requestFetch = useCallback(() => {
    if (
      hasEvolvedRef.current ||
      pokemonRef.current ||
      isLoadingRef.current ||
      hasRequestedRef.current
    ) {
      return;
    }
    hasRequestedRef.current = true;
    window.dispatchEvent(new CustomEvent("trigger-pokemon-fetch"));
  }, []);

  const reveal = useCallback((candidate?: Pokemon[] | null) => {
    const target = candidate ?? pokemonRef.current;
    if (!target || hasEvolvedRef.current) return;

    setPokemon(target);
    setHasCompletedProgress(true);
    setHasEvolved(true);
    setIsCharging(false);
    setIsLoading(false);
    setError(null);
    if (progressTimerRef.current) {
      clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
    }

    pokemonRef.current = target;
    hasCompletedProgressRef.current = true;
    hasEvolvedRef.current = true;
    isLoadingRef.current = false;
    window.dispatchEvent(new Event("pause-skill-physics"));
    window.dispatchEvent(new CustomEvent("pokemon-revealed", { detail: target }));
  }, []);

  const onMouseEnter = useCallback(() => {
    if (hasEvolvedRef.current) return;

    setError(null);
    setIsCharging(true);
    if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
    progressTimerRef.current = setTimeout(() => {
      setHasCompletedProgress(true);
      hasCompletedProgressRef.current = true;
      if (pokemonRef.current) reveal(pokemonRef.current);
    }, 1300);

    // Kick off the fetch as soon as hover starts so the Pokémon is
    // ready by the time the progress ring finishes charging.
    requestFetch();
  }, [requestFetch, reveal]);

  const onMouseLeave = useCallback(() => {
    // Once progress has completed, let the reveal flow finish on its own.
    if (hasEvolvedRef.current || hasCompletedProgressRef.current) return;

    if (progressTimerRef.current) {
      clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    setIsCharging(false);
    setHasCompletedProgress(false);
  }, []);

  const onFetchResult = useCallback(
    (result: Pokemon[] | null, loading: boolean, fetchError: string | null) => {
      setIsLoading(loading);
      setError(fetchError);

      if (fetchError) {
        hasRequestedRef.current = false;
      }

      if (result?.length) {
        setPokemon(result);
        pokemonRef.current = result;
        hasRequestedRef.current = false;

        // If charging already finished, reveal as soon as the data arrives.
        // Otherwise the charge timer in `onMouseEnter` reveals it.
        if (hasCompletedProgressRef.current && !hasEvolvedRef.current) {
          reveal(result);
        }
      }
    },
    [reveal]
  );

  return {
    isCharging,
    hasEvolved,
    pokemon,
    error,
    handlers: { onMouseEnter, onMouseLeave, onFetchResult },
  };
}

// ---------------------------------------------------------------------------
// Static data
// ---------------------------------------------------------------------------

const NAV_ITEMS: NavItem[] = [
  { name: "Skills", href: "#skills" },
  { name: "Projects", href: "#projects" },
  { name: "Blog", href: "#blog" },
];

const SOCIAL_LINKS: SocialLink[] = [
  { href: "https://github.com/FrancisTRdev", label: "GitHub", icon: Github },
  {
    href: "https://linkedin.com/in/francistran6832",
    label: "LinkedIn",
    icon: Linkedin,
  },
  { href: "https://dev.to/francistrdev", label: "Dev.to", icon: FaDev },
  {
    href: "https://leetcode.com/u/FrancisTRdev/",
    label: "LeetCode",
    icon: SiLeetcode,
  },
];

const EMAIL_HREF = "mailto:fatran@stthomas.edu";

const NAME = "Francis Tran";

// Letters are split per word so the name can only wrap between words, and
// each letter keeps its index in the full name for the staggered animation.
const NAME_WORDS = NAME.split(" ").map((word, wordIndex, words) => {
  const offset = words.slice(0, wordIndex).join(" ").length + (wordIndex > 0 ? 1 : 0);
  return word.split("").map((letter, letterIndex) => ({
    letter,
    index: offset + letterIndex,
  }));
});

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function Nav() {
  const activeSection = useActiveSection();
  const { isCharging, hasEvolved, error, handlers } = usePokemonCatch();

  // Underlines the highlighted phrases once a Pokémon has been revealed.
  const highlightClass = cn(
    "bg-[linear-gradient(to_right,var(--shiny-color),var(--shiny-color))] bg-left-bottom bg-no-repeat transition-[background-size,filter] duration-700 ease-out",
    hasEvolved
      ? "bg-[length:100%_2px] drop-shadow-[0_0_6px_var(--shiny-color)]"
      : "bg-[length:0%_2px]",
  );

  return (
    <header className="flex flex-col lg:sticky lg:top-0 lg:max-h-screen lg:w-1/2 lg:justify-between lg:gap-4 lg:py-24">
      <div className="flex flex-col items-center gap-4 px-6 text-center lg:items-start lg:px-0 lg:pr-20 lg:text-start">
        <div className="relative flex w-full flex-col-reverse items-center justify-center gap-4 sm:w-auto sm:gap-5 lg:flex-row lg:justify-start">
          <h1
            className={cn(
              "pokemon-name-target cursor-default text-center text-[length:clamp(2.25rem,11vw,3rem)] font-bold leading-tight sm:text-4xl lg:text-start",
              isCharging && "pokemon-name-charging",
              hasEvolved && "profile-name-evolved",
            )}
            aria-label={NAME}
            onMouseEnter={handlers.onMouseEnter}
            onMouseLeave={handlers.onMouseLeave}
          >
            {NAME_WORDS.map((letters, wordIndex) => (
              <span key={wordIndex}>
                {wordIndex > 0 && " "}
                <span className="whitespace-nowrap" aria-hidden="true">
                  {letters.map(({ letter, index }) => (
                    <span
                      key={index}
                      className="pokemon-name-letter"
                      style={{ "--letter-index": index } as React.CSSProperties}
                    >
                      {letter}
                    </span>
                  ))}
                </span>
              </span>
            ))}
          </h1>

          {error && !hasEvolved && (
            <span className="profile-catch-error">{error}</span>
          )}

          <PokemonProfile
            hasProfileEvolved={hasEvolved}
            onFetchPokemon={handlers.onFetchResult}
          />
        </div>

        <h2 className="shiny text-center text-2xl drop-shadow-[0_0_10px_rgba(206,245,255,0.6)] lg:text-start">
          <span className="custom-cursor">Senior Full-Stack Developer</span>
        </h2>

        <p className="text-center text-muted-foreground lg:text-start">
          Software Engineering student with{" "}
          <span className={highlightClass}>4+ years of experience</span>
          . Open-source{" "}
          <span className={highlightClass}>contributor on Forem (dev.to)</span>
          , a platform supporting a community of{" "}
          <span className={highlightClass}>4M+ developers</span> and backed by
          organizations such as{" "}
          <span className={highlightClass}>Google and GitHub</span>.
        </p>

        <ul className="mt-4 flex flex-wrap justify-center gap-4 lg:justify-start">
          <li>
            <Button
              asChild
              variant="outline"
              size="icon"
              className="group relative overflow-hidden"
            >
              <a
                href={EMAIL_HREF}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Email Francis Tran"
              >
                <span className="relative flex h-[1.2rem] w-[1.2rem] items-center justify-center">
                  <Mail className="pointer-events-none h-[1.2rem] w-[1.2rem] opacity-100 transition-opacity duration-300 group-hover:opacity-0 group-focus-visible:opacity-0" />
                  <MailOpen className="pointer-events-none absolute h-[1.2rem] w-[1.2rem] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100" />
                </span>
              </a>
            </Button>
          </li>

          {SOCIAL_LINKS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Button asChild variant="outline" size="icon">
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
                  <Icon className="h-[1.2rem] w-[1.2rem]" />
                </a>
              </Button>
            </li>
          ))}
        </ul>

        <nav className="mt-4 hidden lg:block">
          <ul className="flex w-max flex-col gap-6 text-start text-xs font-medium uppercase">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.href.substring(1);

              return (
                <li key={item.name} className="group">
                  <a href={item.href} className="py-3">
                    <span className={cn("nav-indicator", isActive && "active")} />
                    <span
                      className={cn(
                        "text-xs font-bold uppercase tracking-widest transition-colors",
                        isActive
                          ? "text-foreground"
                          : "text-slate-500 group-focus-within:text-foreground group-hover:text-foreground",
                      )}
                    >
                      {item.name}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}