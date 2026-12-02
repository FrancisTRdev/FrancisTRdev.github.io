'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import SectionHeading from './SectionHeading';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const WALL_THICKNESS = 40;
const WALL_PADDING = 2;
const BALL_SPAWN_HEIGHT_RATIO = 0.35;
const CAT_BALL = 0x0001;
const CAT_WALL = 0x0002;
const SCROLL_VELOCITY_CLAMP = 1;
const ANGULAR_VELOCITY_JITTER = 0.02;
const MIN_DIMENSION = 10;
const SCROLL_SHAKE_THROTTLE = 16; // ~60fps throttling (ms)
const OPTIMAL_PIXEL_RATIO = 1; // Keep the many physics canvases inexpensive during page scrolling
const MOBILE_BREAKPOINT = 768;
const RESIZE_DEBOUNCE = 150;
const SCROLL_RESUME_DELAY = 140;

// Fixed-step timing, matching Matter.Runner's defaults.
const ENGINE_DELTA = 1000 / 60;
const MAX_FRAME_DELTA = 1000 / 30; // at most two engine steps per frame
const FRAME_GAP_FALLBACK = 1000 / 15; // longer gaps (e.g. a background tab) count as one frame

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type MatterModule = typeof import('matter-js');

type PhysicsConfig = {
  minBalls?: number;
  maxBalls?: number;
  colors: string[];
  gravity?: number;
  radiusRange?: [number, number];
  restitution?: number;
  friction?: number;
  frictionAir?: number;
  pixelRatio?: number;
  shakeForce?: number;
};

type ResolvedPhysicsConfig = Required<PhysicsConfig>;

type Skill = {
  name: string;
  src: string;
  palette: string[];
  options?: Omit<PhysicsConfig, 'colors'>;
};

type RevealedPokemon = {
  id: number;
  name: string;
  image: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary';
};

type FrameCallback = (frameDelta: number) => void;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

const randInt = (a: number, b: number): number =>
  Math.floor(Math.random() * (b - a + 1)) + a;

/** Fills in defaults and applies responsive/device-aware overrides. */
function resolveConfig(config: PhysicsConfig): ResolvedPhysicsConfig {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < MOBILE_BREAKPOINT;

  return {
    minBalls: config.minBalls ?? 5,
    maxBalls: isMobile ? 4 : config.maxBalls ?? 8,
    colors: config.colors.length ? config.colors : ['#3b82f6', '#22c55e', '#ef4444'],
    gravity: config.gravity ?? 1,
    radiusRange: config.radiusRange ?? [10, 16],
    restitution: config.restitution ?? 0.85,
    friction: config.friction ?? 0.05,
    frictionAir: config.frictionAir ?? 0.003,
    pixelRatio: Math.min(
      OPTIMAL_PIXEL_RATIO,
      typeof window !== 'undefined' ? window.devicePixelRatio ?? 1 : 1
    ),
    shakeForce: config.shakeForce ?? 0.002,
  };
}

// ---------------------------------------------------------------------------
// Shared frame loop
// One requestAnimationFrame loop steps every running physics tile. Giving each
// tile its own Matter.Runner + Matter.Render meant two loops per tile, and
// calling `run` on a pair that was already running leaked loops that `stop`
// could no longer cancel. Adding/removing from a Set is idempotent.
// ---------------------------------------------------------------------------

const frameCallbacks = new Set<FrameCallback>();
let sharedFrameId: number | null = null;
let lastFrameTime: number | null = null;

function onSharedFrame(time: number) {
  sharedFrameId = null;
  const elapsed = lastFrameTime === null ? ENGINE_DELTA : time - lastFrameTime;
  lastFrameTime = time;
  // Snap to the nearest refresh rate (as Matter.Runner does) so a 60 Hz
  // display gets exactly one engine step per frame.
  const frameDelta =
    elapsed > 0 && elapsed <= FRAME_GAP_FALLBACK
      ? 1000 / Math.round(1000 / elapsed)
      : ENGINE_DELTA;

  frameCallbacks.forEach((callback) => callback(frameDelta));

  if (frameCallbacks.size && sharedFrameId === null) {
    sharedFrameId = requestAnimationFrame(onSharedFrame);
  }
}

function addFrameCallback(callback: FrameCallback) {
  frameCallbacks.add(callback);
  if (sharedFrameId === null) {
    lastFrameTime = null;
    sharedFrameId = requestAnimationFrame(onSharedFrame);
  }
}

function removeFrameCallback(callback: FrameCallback) {
  frameCallbacks.delete(callback);
  if (!frameCallbacks.size && sharedFrameId !== null) {
    cancelAnimationFrame(sharedFrameId);
    sharedFrameId = null;
  }
}

// ---------------------------------------------------------------------------
// Physics scene helpers
// Each of these operates on plain Matter.js primitives so they can be
// unit-reasoned about independently of the React lifecycle around them.
// ---------------------------------------------------------------------------

/** (Re)builds the four static bounding walls for the current canvas size. */
function createWalls(
  Bodies: MatterModule['Bodies'],
  Composite: MatterModule['Composite'],
  world: Matter.World,
  width: number,
  height: number
): Matter.Body[] {
  const half = WALL_THICKNESS / 2;
  const wallOptions: Matter.IChamferableBodyDefinition = {
    isStatic: true,
    collisionFilter: { category: CAT_WALL, mask: CAT_BALL },
    render: { visible: false },
  };

  const walls = [
    Bodies.rectangle(width / 2, -half, width, WALL_THICKNESS, wallOptions), // top
    Bodies.rectangle(width / 2, height + half, width, WALL_THICKNESS, wallOptions), // bottom
    Bodies.rectangle(-half, height / 2, WALL_THICKNESS, height, wallOptions), // left
    Bodies.rectangle(width + half, height / 2, WALL_THICKNESS, height, wallOptions), // right
  ];

  Composite.add(world, walls);
  return walls;
}

/** Spawns a random batch of colored balls near the top of the canvas. */
function createBalls(
  cfg: ResolvedPhysicsConfig,
  Bodies: MatterModule['Bodies'],
  Composite: MatterModule['Composite'],
  world: Matter.World,
  width: number,
  height: number
): Matter.Body[] {
  const [rmin, rmax] = cfg.radiusRange;
  const count = randInt(cfg.minBalls, cfg.maxBalls);
  const spawnHeight = Math.floor(height * BALL_SPAWN_HEIGHT_RATIO);

  const balls = Array.from({ length: count }, () => {
    const r = randInt(rmin, rmax);
    const x = randInt(r + WALL_PADDING, width - r - WALL_PADDING);
    const y = randInt(r + WALL_PADDING, Math.max(r + WALL_PADDING, spawnHeight));
    const color = cfg.colors[randInt(0, cfg.colors.length - 1)];

    return Bodies.circle(x, y, r, {
      restitution: cfg.restitution,
      friction: cfg.friction,
      frictionAir: cfg.frictionAir,
      collisionFilter: { category: CAT_BALL, mask: CAT_BALL | CAT_WALL },
      render: {
        fillStyle: color,
        strokeStyle: 'rgba(0,0,0,0.08)',
        lineWidth: 1,
      },
    });
  });

  Composite.add(world, balls);
  return balls;
}

/** Keeps a body fully inside the [0..width] x [0..height] rectangle. */
function clampBallInside(
  Body: MatterModule['Body'],
  ball: Matter.Body,
  width: number,
  height: number
) {
  const radius = (ball as unknown as { circleRadius?: number }).circleRadius ?? 12;
  const bounds = {
    minX: radius + WALL_PADDING,
    maxX: width - radius - WALL_PADDING,
    minY: radius + WALL_PADDING,
    maxY: height - radius - WALL_PADDING,
  };

  const nx = Math.min(bounds.maxX, Math.max(bounds.minX, ball.position.x));
  const ny = Math.min(bounds.maxY, Math.max(bounds.minY, ball.position.y));

  if (nx === ball.position.x && ny === ball.position.y) return;

  Body.setPosition(ball, { x: nx, y: ny });

  const { x: vx, y: vy } = ball.velocity;
  const isOutHorizontal = (ball.position.x <= bounds.minX && vx < 0) || (ball.position.x >= bounds.maxX && vx > 0);
  const isOutVertical = (ball.position.y <= bounds.minY && vy < 0) || (ball.position.y >= bounds.maxY && vy > 0);

  Body.setVelocity(ball, {
    x: isOutHorizontal ? 0 : vx,
    y: isOutVertical ? 0 : vy,
  });
}

/**
 * Nudges balls with a small force whenever the page is scrolled/wheeled.
 * The simulation is paused while scrolling and resumes shortly after, so the
 * accumulated nudge plays out once scrolling stops.
 */
function setupScrollShake(
  Body: MatterModule['Body'],
  balls: Matter.Body[],
  cfg: ResolvedPhysicsConfig,
  pauseRunner: () => void,
  resumeRunner: () => void
) {
  let lastY = window.scrollY;
  let lastT = performance.now();
  let lastShakeT = performance.now();
  let resumeTimeout: ReturnType<typeof setTimeout> | null = null;
  let isPaused = false;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const onScroll = () => {
    if (!isPaused) {
      pauseRunner();
      isPaused = true;
    }
    if (resumeTimeout) clearTimeout(resumeTimeout);
    resumeTimeout = setTimeout(() => {
      isPaused = false;
      resumeRunner();
    }, SCROLL_RESUME_DELAY);

    if (prefersReducedMotion) return;

    const now = performance.now();
    if (now - lastShakeT < SCROLL_SHAKE_THROTTLE) return;
    lastShakeT = now;

    const dy = window.scrollY - lastY;
    const dt = Math.max(8, now - lastT);
    lastY = window.scrollY;
    lastT = now;

    const velocity = Math.max(-SCROLL_VELOCITY_CLAMP, Math.min(SCROLL_VELOCITY_CLAMP, dy / dt));
    const forceY = cfg.shakeForce * velocity;
    const forceX = cfg.shakeForce * velocity * (Math.random() * 0.6 - 0.3);

    balls.forEach((ball) => {
      Body.applyForce(ball, ball.position, { x: forceX, y: forceY });
      Body.setAngularVelocity(
        ball,
        ball.angularVelocity + (Math.random() * ANGULAR_VELOCITY_JITTER - ANGULAR_VELOCITY_JITTER / 2)
      );
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('wheel', onScroll, { passive: true });

  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('wheel', onScroll);
    if (resumeTimeout) clearTimeout(resumeTimeout);
  };
}

// ---------------------------------------------------------------------------
// Component: PhysicsCanvas
// Mounts a Matter.js scene (walls + bouncing, scroll-reactive balls) behind
// a centered logo. Matter.js is loaded dynamically since it needs `window`.
// ---------------------------------------------------------------------------

function PhysicsCanvas({
  logoSrc,
  logoAlt,
  config,
}: {
  logoSrc: string;
  logoAlt: string;
  config: PhysicsConfig;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    const cleanups: Array<() => void> = [];

    // SSR-safe: load Matter.js only on the client.
    import('matter-js').then((Matter) => {
      if (cancelled) return;

      const { Engine, Render, Composite, Bodies, Body, Events, Sleeping } = Matter;
      const cfg = resolveConfig(config);

      const rect = el.getBoundingClientRect();
      let width = Math.max(MIN_DIMENSION, Math.floor(rect.width));
      let height = Math.max(MIN_DIMENSION, Math.floor(rect.height));

      // Sleeping lets balls that have come to rest cost nothing per frame.
      const engine = Engine.create({ enableSleeping: true });
      engine.gravity.y = cfg.gravity;

      const render = Render.create({
        element: el,
        engine,
        options: {
          width,
          height,
          background: 'transparent',
          wireframes: false,
          showSleeping: false, // otherwise resting balls are drawn at 50% opacity
          pixelRatio: cfg.pixelRatio,
        },
      });

      let walls = createWalls(Bodies, Composite, engine.world, width, height);
      const balls = createBalls(cfg, Bodies, Composite, engine.world, width, height);

      // Clamp every tick so no ball can escape the bounding box.
      Events.on(engine, 'afterUpdate', () => {
        for (const ball of balls) clampBallInside(Body, ball, width, height);
      });

      let timeBuffer = 0;
      let needsDraw = true;
      const tick: FrameCallback = (frameDelta) => {
        // Pending shake forces wake sleeping balls inside Engine.update.
        const isSettled = balls.every(
          (ball) => ball.isSleeping && ball.force.x === 0 && ball.force.y === 0,
        );
        if (!isSettled) {
          timeBuffer = Math.min(timeBuffer + frameDelta, MAX_FRAME_DELTA);
          while (timeBuffer >= ENGINE_DELTA) {
            Engine.update(engine, ENGINE_DELTA);
            timeBuffer -= ENGINE_DELTA;
            needsDraw = true;
          }
        }
        if (needsDraw) {
          Render.world(render);
          needsDraw = false;
        }
      };

      // Run only while on screen, not mid-scroll, and not frozen by the
      // Pokémon reveal.
      let isVisible = false;
      let isScrolling = false;
      let isFrozen = false;
      const syncLoop = () => {
        if (isVisible && !isScrolling && !isFrozen) addFrameCallback(tick);
        else removeFrameCallback(tick);
      };

      const freeze = () => {
        isFrozen = true;
        syncLoop();
      };
      window.addEventListener('pause-skill-physics', freeze);

      const teardownScrollShake = setupScrollShake(
        Body,
        balls,
        cfg,
        () => {
          isScrolling = true;
          syncLoop();
        },
        () => {
          isScrolling = false;
          syncLoop();
        },
      );

      const visibilityObserver = new IntersectionObserver(
        ([entry]) => {
          isVisible = entry.isIntersecting;
          syncLoop();
        },
        { threshold: 0.01 },
      );
      visibilityObserver.observe(el);

      // Resize the scene (debounced) whenever the container changes size.
      let resizeTimeout: ReturnType<typeof setTimeout> | null = null;
      const resizeObserver = new ResizeObserver(() => {
        if (resizeTimeout) clearTimeout(resizeTimeout);

        resizeTimeout = setTimeout(() => {
          const nextRect = el.getBoundingClientRect();
          const nextWidth = Math.max(MIN_DIMENSION, Math.floor(nextRect.width));
          const nextHeight = Math.max(MIN_DIMENSION, Math.floor(nextRect.height));
          if (nextWidth === width && nextHeight === height) return;
          width = nextWidth;
          height = nextHeight;

          render.canvas.width = width * cfg.pixelRatio;
          render.canvas.height = height * cfg.pixelRatio;
          render.canvas.style.width = `${width}px`;
          render.canvas.style.height = `${height}px`;
          render.options.width = width;
          render.options.height = height;

          Composite.remove(engine.world, walls);
          walls = createWalls(Bodies, Composite, engine.world, width, height);

          balls.forEach((ball) => {
            clampBallInside(Body, ball, width, height);
            Sleeping.set(ball, false); // let resting balls settle on the new floor
          });

          // Resizing clears the canvas; repaint now in case the loop is paused.
          Render.world(render);
          needsDraw = false;
        }, RESIZE_DEBOUNCE);
      });
      resizeObserver.observe(el);

      cleanups.push(() => {
        removeFrameCallback(tick);
        window.removeEventListener('pause-skill-physics', freeze);
        teardownScrollShake();
        visibilityObserver.disconnect();
        resizeObserver.disconnect();
        if (resizeTimeout) clearTimeout(resizeTimeout);
        Events.off(engine, 'afterUpdate');
        Engine.clear(engine);
        render.canvas.remove();
      });
    });

    return () => {
      cancelled = true;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [config]);

  return (
    <div
      ref={containerRef}
      className="relative aspect-square w-full overflow-hidden border-b border-white/10 bg-white/[0.03] [box-shadow:inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <Image
        src={logoSrc}
        alt={logoAlt}
        width={160}
        height={96}
        className="skills-card-logo pointer-events-none absolute inset-0 z-10 m-auto object-contain opacity-90"
        loading="lazy"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Static data
// ---------------------------------------------------------------------------

const SKILLS: Skill[] = [
  { name: 'Ruby on Rails', src: '/RubyonRails.webp', palette: ['#CC0000', '#8B0000', '#FF4D4D', '#660000'] },
  { name: 'HTML', src: '/html.webp', palette: ['#E34F26', '#F06529', '#FF8A50', '#FFC2A1'] },
  { name: 'CSS', src: '/css.webp', palette: ['#1572B6', '#2965F1', '#5DADE2', '#A9CCE3'] },
  { name: 'TypeScript', src: '/Typescript.webp', palette: ['#3178C6', '#235A97', '#5AA9E6', '#A7D3F5'] },
  { name: 'Next.js', src: '/Nextjs.webp', palette: ['#000000', '#111827', '#6B7280', '#E5E7EB'] },
  { name: 'Tailwind CSS', src: '/Tailwind.webp', palette: ['#06B6D4', '#0891B2', '#67E8F9', '#CFFAFE'] },
  { name: 'PostgreSQL', src: '/postgresql.webp', palette: ['#336791', '#2D5A88', '#6699CC', '#B3D4FC'] },
  { name: 'Redis', src: '/Redis.png', palette: ['#DC382D', '#A41E11', '#FF6B6B', '#F5B7B1'] },
  { name: 'Vite', src: '/Vite.webp', palette: ['#646CFF', '#4F46E5', '#A5B4FC', '#E0E7FF'] },
  { name: 'Docker', src: '/Docker.webp', palette: ['#2496ED', '#0B5FFF', '#6FB6FF', '#CFE8FF'] },
  { name: 'Salesforce', src: '/Salesforce.png', palette: ['#00A1E0', '#1589EE', '#6EC1FF', '#CFE9FF'] },
  { name: 'Git', src: '/Git.webp', palette: ['#F05032', '#BD2C00', '#FF7F50', '#FFD6CC'] },
];

const BASE_PHYSICS_CONFIG: Omit<PhysicsConfig, 'colors'> = {
  minBalls: 3,
  maxBalls: 5,
  gravity: 1,
  radiusRange: [8, 14],
  restitution: 0.85,
  friction: 0.05,
  frictionAir: 0.003,
  shakeForce: 0.002,
};

const SKILL_CONFIGS = SKILLS.map((skill) => ({
  ...BASE_PHYSICS_CONFIG,
  colors: skill.palette,
  ...(skill.options ?? {}),
}));

const POKEMON_GLOW_COLORS: Record<RevealedPokemon['rarity'], string> = {
  common: '#22c55e',
  uncommon: '#38bdf8',
  rare: '#a855f7',
  legendary: '#f59e0b',
};
const EXPERIENCE_BALL_IMAGES = ['/Pokeball.webp', '/GreatBall.webp'];
const MASTERBALL_IMAGE = '/Masterball.webp';

// ---------------------------------------------------------------------------
// Component: Skills
// ---------------------------------------------------------------------------

export default function Skills() {
  const [revealedPokemon, setRevealedPokemon] = useState<RevealedPokemon[]>([]);
  const [visiblePokemon, setVisiblePokemon] = useState<RevealedPokemon[]>([]);
  const [fallbackBallImages, setFallbackBallImages] = useState<string[]>([]);
  const [revealingIndex, setRevealingIndex] = useState<number | null>(null);
  const [loadedPokemonIds, setLoadedPokemonIds] = useState<Set<number>>(
    () => new Set(),
  );
  const [breakingPokemonIds, setBreakingPokemonIds] = useState<Set<number>>(
    () => new Set(),
  );
  const revealTimersRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const requestedImageIdsRef = useRef(new Set<number>());

  // Warm the cache while the name is charging so each Poké Ball is ready the
  // moment its tile opens.
  useEffect(() => {
    const preloadBalls = () => {
      [...EXPERIENCE_BALL_IMAGES, MASTERBALL_IMAGE].forEach((src) => {
        const image = new window.Image();
        image.src = src;
      });
    };
    window.addEventListener('trigger-pokemon-fetch', preloadBalls, { once: true });
    return () => window.removeEventListener('trigger-pokemon-fetch', preloadBalls);
  }, []);

  useEffect(() => {
    let revealTimer: ReturnType<typeof setTimeout> | null = null;
    let nextTimer: ReturnType<typeof setTimeout> | null = null;
    const onPokemonRevealed = (event: Event) => {
      const pokemon = (event as CustomEvent<RevealedPokemon[]>).detail;
      if (pokemon?.length !== SKILLS.length) return;

      if (revealTimer) clearTimeout(revealTimer);
      if (nextTimer) clearTimeout(nextTimer);
      setRevealedPokemon(pokemon);
      setVisiblePokemon([]);
      setFallbackBallImages(
        pokemon.map(
          ({ rarity }) =>
            rarity === 'legendary'
              ? MASTERBALL_IMAGE
              : EXPERIENCE_BALL_IMAGES[
                  Math.floor(Math.random() * EXPERIENCE_BALL_IMAGES.length)
                ],
        ),
      );
      setLoadedPokemonIds(new Set());
      setBreakingPokemonIds(new Set());
      revealTimersRef.current.forEach((timer) => clearTimeout(timer));
      revealTimersRef.current.clear();
      requestedImageIdsRef.current.clear();

      const revealNext = (index: number) => {
        if (index >= pokemon.length) {
          setRevealingIndex(null);
          return;
        }

        setRevealingIndex(index);
        revealTimer = setTimeout(() => {
          setVisiblePokemon((current) => [...current, pokemon[index]]);
          nextTimer = setTimeout(() => revealNext(index + 1), 350);
        }, 500);
      };

      revealNext(0);
    };

    window.addEventListener('pokemon-revealed', onPokemonRevealed);
    return () => {
      window.removeEventListener('pokemon-revealed', onPokemonRevealed);
      if (revealTimer) clearTimeout(revealTimer);
      if (nextTimer) clearTimeout(nextTimer);
      revealTimersRef.current.forEach((timer) => clearTimeout(timer));
      revealTimersRef.current.clear();
    };
  }, []);

  // Load each sprite once; the Poké Ball breaks open as soon as it is ready.
  useEffect(() => {
    visiblePokemon.forEach((pokemon) => {
      if (requestedImageIdsRef.current.has(pokemon.id)) return;
      requestedImageIdsRef.current.add(pokemon.id);

      const image = new window.Image();
      image.onload = () => {
        setBreakingPokemonIds((current) => new Set(current).add(pokemon.id));
        const timer = setTimeout(() => {
          setLoadedPokemonIds((current) => new Set(current).add(pokemon.id));
          setBreakingPokemonIds((current) => {
            const next = new Set(current);
            next.delete(pokemon.id);
            return next;
          });
          revealTimersRef.current.delete(pokemon.id);
        }, 800);
        revealTimersRef.current.set(pokemon.id, timer);
      };
      // Allow a retry the next time the list changes.
      image.onerror = () => requestedImageIdsRef.current.delete(pokemon.id);
      image.src = pokemon.image;
    });
  }, [visiblePokemon]);

  return (
    <section id="skills" className="scroll-mt-16" data-section="skills">
      <SectionHeading>Skills</SectionHeading>

      <div className="skills-pokemon-stage">
        <ul role="list" className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:gap-6">
        {SKILLS.map((skill, index) => (
          <li
            key={skill.name}
            className={`relative overflow-hidden rounded-lg border border-white/10 bg-card/90 transition-colors duration-200 hover:border-white/20 ${
              revealingIndex === index || visiblePokemon[index]
                ? "skills-card-revealing"
                : ""
            }`}
          >
            <PhysicsCanvas
              logoSrc={skill.src}
              logoAlt={`${skill.name} logo`}
              config={SKILL_CONFIGS[index]}
            />

            {(visiblePokemon[index] ||
              (revealingIndex === index && revealedPokemon[index])) && (
              <div
                className="skills-pokemon-overlay"
                aria-label={`Revealed Pokémon: ${
                  visiblePokemon[index]?.name ?? "Poké Ball"
                }`}
              >
                {visiblePokemon[index] &&
                loadedPokemonIds.has(visiblePokemon[index].id) ? (
                  <div
                    className="skills-pokemon-glow"
                    style={{
                      '--pokemon-glow':
                        POKEMON_GLOW_COLORS[visiblePokemon[index].rarity],
                    } as React.CSSProperties}
                  >
                    <img
                      src={visiblePokemon[index].image}
                      alt={`${visiblePokemon[index].name} reveal`}
                      className="skills-pokemon-image"
                      draggable={false}
                    />
                  </div>
                ) : (
                  <div
                    className={`skills-pokeball-break ${
                      visiblePokemon[index] &&
                      breakingPokemonIds.has(visiblePokemon[index].id)
                        ? "is-breaking"
                        : ""
                    }`}
                    role="img"
                    aria-label="Poké Ball"
                  >
                    <img
                      src={fallbackBallImages[index] ?? '/GreatBall.webp'}
                      alt=""
                      className="skills-pokeball"
                      draggable={false}
                    />
                    <span className="skills-pokeball-sparks" aria-hidden="true" />
                  </div>
                )}
                {visiblePokemon[index] && (
                  <span className="skills-pokemon-tooltip">
                    {visiblePokemon[index].name}
                  </span>
                )}
              </div>
            )}

            <div className="flex min-h-[3rem] items-center justify-center px-3 py-3">
              <p className="whitespace-normal break-words text-center text-sm font-medium leading-tight">
                {skill.name}
              </p>
            </div>
          </li>
        ))}
        </ul>
      </div>
    </section>
  );
}
