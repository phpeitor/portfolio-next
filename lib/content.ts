/**
 * Centralized site copy.
 *
 * This file holds the repeating, list-shaped content rendered across the
 * portfolio — nav links, projects, capabilities, the stack, footer columns,
 * and so on. One-off strings (headlines, section intros, CTA labels) stay
 * inline in their components; only data with a repeating pattern lives here so
 * it's easy to edit, translate, or hand off in one place.
 *
 * Each export is consumed by the component named in its comment.
 */

// --- Site identity --------------------------------------------------------
// app/layout.tsx — base for canonical + Open Graph URLs. Override per
// environment with NEXT_PUBLIC_SITE_URL.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://amvsoft.metadatape.com"

export const CONTACT_EMAIL = "admin@metadatape.com"

// --- Site header ----------------------------------------------------------
// components/site-header.tsx — primary + mobile nav.
export const NAV_LINKS = [
  { label: "Work", href: "#work" },
  { label: "Capabilities", href: "#capabilities" },
  { label: "Approach", href: "#process" },
  { label: "Stack", href: "#stack" },
  { label: "About", href: "#about" },
] as const

// --- Practice strip -------------------------------------------------------
// components/practice-strip.tsx — the thin band of practice areas.
export const PRACTICE_AREAS = [
  { k: "01", v: "AI SaaS products" },
  { k: "02", v: "Full-stack systems" },
  { k: "03", v: "Workflow automation" },
  { k: "04", v: "Product UI" },
  { k: "05", v: "API-first architecture" },
] as const

// --- Selected work --------------------------------------------------------
// components/selected-work.tsx — the project carousel.
export type Project = {
  index: string
  title: string
  description: string
  year: string
  status: string
  tags: readonly string[]
  /** Live URL. Omit until one exists — the card hides the link. */
  href?: string
  /** Screen recording of the live site shown on the card:
   *  public/assets/projects/<clip>.mp4 + .jpg poster. */
  clip: string
  /** Animation tech the site itself uses, shown on a chip over the clip. */
  tech?: string
  /** Text alternative for the recording. */
  clipAlt: string
}

export const PROJECTS: readonly Project[] = [
  {
    index: "01",
    title: "Dataset Report",
    description:
      "Digital platform specializing in data management, exploration, and visualization, designed to transform complex information into structured datasets, interactive dashboards, and decision-oriented analysis tools.",
    year: "2026",
    status: "Live · v1.2",
    tags: ["Data platform", "Dashboards", "API", "B2B"],
    href: "https://dataset.metadatape.com",
    clip: "dataset",
    tech: "Rive",
    clipAlt:
      "Screen recording of the Dataset Report sign-in: a chart-building verification step beside an animated avatar on a dark blue panel.",
  },
  {
    index: "02",
    title: "Cotix360",
    description:
      "A web platform specialized in the management and automation of commercial quotes, designed to simplify cost and sales price calculations. Its flexible architecture integrates tools for managing products, commercial recipes, freight, factors, margins, and exchange rates.",
    year: "2025",
    status: "Live",
    tags: ["Web Platform", "Product UX", "Commercial", "Teams"],
    href: "https://mgindusol.metadatape.com",
    clip: "cotix",
    tech: "Rive",
    clipAlt:
      "Screen recording of the Cotix360 sign-in: a verification step beside an animated polar bear character in a red scarf.",
  },
  {
    index: "03",
    title: "Xintra Elephpant",
    description:
      "Its flexible architecture combines a responsive interface with reusable components, dynamic data visualization, and a user experience optimized for handling large volumes of data.",
    year: "2024",
    status: "Private",
    tags: ["Dashboards", "Data viz", "Components", "Admin UI"],
    href: "https://sales.metadatape.com",
    clip: "xintra",
    clipAlt:
      "Screen recording of the Xintra sign-in: a sales summary and verification step beside a yeti avatar greeting the user.",
  },
  {
    index: "04",
    title: "Marketo Ecommerce",
    description:
      "A clean, vertically menued multi-vendor e-commerce platform, perfect for your online business. Marketo's design maximizes available space in an elegant and user-friendly way to showcase a wide range of products in various formats.",
    year: "2024",
    status: "Live",
    tags: ["Bagisto", "Ecommerce", "Multi-vendor", "Storefront"],
    href: "https://metadatape.com",
    clip: "marketo",
    clipAlt:
      "Screen recording of the Metadatape Store home page: a hero for production-ready templates with an animated logo and category carousel.",
  },
  {
    index: "05",
    title: "Pixitor Media",
    description:
      "A digital solution specialized in professional photography, designed to create high-impact visual experiences and manage portfolios, galleries, and content delivery from a single environment.",
    year: "2023",
    status: "Live",
    tags: ["Photography", "Galleries", "Portfolios", "Delivery"],
    href: "https://admin.metadatape.com",
    clip: "pixitor",
    tech: "GSAP · Three.js",
    clipAlt:
      "Screen recording of the Pixitor private gallery page: a token access form beside an illustrated photo frame and a 3D knot.",
  },
]

// --- Capabilities ---------------------------------------------------------
// components/capabilities.tsx — the three practice cards. Cards map to the
// icons in components/capability-icons.tsx by position.
export const CAPABILITIES = [
  {
    num: "— 01",
    title: "Product engineering",
    body: "End-to-end SaaS systems built for actual production load. Type-safe APIs, predictable data layers, and a frontend that survives real users without ceremony.",
    items: [
      "Next.js",
      "Hono / tRPC",
      "Postgres",
      "Drizzle",
      "Stripe",
      "Edge / Workers",
    ],
  },
  {
    num: "— 02",
    title: "AI workflow systems",
    body: "Image, text, and agent pipelines that respect latency, cost, and failure modes. The hard parts — queues, retries, observability — built in from day one.",
    items: [
      "OpenAI",
      "Replicate",
      "Vercel AI SDK",
      "Inngest",
      "Queues",
      "Vector DBs",
    ],
  },
  {
    num: "— 03",
    title: "Interface design",
    body: "Calm, opinionated product UI with restraint. Typography, hierarchy, and motion treated as engineering disciplines — not decoration applied at the end.",
    items: [
      "Design systems",
      "Tailwind",
      "Radix / shadcn",
      "Framer Motion",
      "Figma",
      "Prototyping",
    ],
  },
] as const

// --- Approach -------------------------------------------------------------
// components/approach.tsx — the four ordered process steps.
export const APPROACH_STEPS = [
  {
    k: "— Step 01",
    t: "Understand the business goal",
    d: "Before any UI or schema. What does this product change for the people using it, and how do we know it worked?",
  },
  {
    k: "— Step 02",
    t: "Design the smallest useful product",
    d: "The shortest path between a real user and a real outcome. Everything else is deferred until the core is honest.",
  },
  {
    k: "— Step 03",
    t: "Build with production architecture",
    d: "Type-safe from edge to database. Observability, retries, and migrations as first-class — not bolted on under pressure.",
  },
  {
    k: "— Step 04",
    t: "Refine until it feels effortless",
    d: "The last 20% is where products stop feeling like demos. Latency, copy, motion, edge cases — sanded down until they disappear.",
  },
] as const

// --- Stack ----------------------------------------------------------------
// components/stack.tsx — the editor-mockup panes. Each item is [name, tag].
export const STACK_PANES = [
  {
    title: "Application",
    items: [
      ["Next.js", "framework"],
      ["TypeScript", "language"],
      ["React 19", "ui"],
      ["Tailwind CSS", "styling"],
      ["Radix / shadcn", "primitives"],
    ],
  },
  {
    title: "Server & data",
    items: [
      ["Node.js / Hono", "runtime"],
      ["Postgres", "database"],
      ["Drizzle ORM", "data"],
      ["Cloudflare", "edge"],
      ["Vercel", "deploy"],
    ],
  },
  {
    title: "AI & workflows",
    items: [
      ["Vercel AI SDK", "orchestration"],
      ["OpenAI / Anthropic", "models"],
      ["Replicate", "image"],
      ["Inngest", "workflows"],
    ],
  },
  {
    title: "Infra",
    items: [
      ["Docker", "runtime"],
      ["Resend", "email"],
      ["Stripe", "payments"],
      ["PostHog / Sentry", "observability"],
    ],
  },
] as const

// components/stack.tsx — second flow on the same canvas (Laravel + API
// Platform). Same shape as STACK_PANES; pane count and order must match.
export const LARAVEL_PANES = [
  {
    title: "API layer",
    items: [
      ["Laravel", "framework"],
      ["API Platform", "rest · graphql"],
      ["PHP", "language"],
      ["OpenAPI / Swagger", "docs"],
      ["JSON-LD / Hydra", "format"],
    ],
  },
  {
    title: "Data & domain",
    items: [
      ["Eloquent ORM", "data"],
      ["PostgreSQL / MySQL", "database"],
      ["Redis", "cache"],
      ["Migrations", "schema"],
      ["Validation", "rules"],
    ],
  },
  {
    title: "Auth & async",
    items: [
      ["Sanctum", "auth"],
      ["Policies", "access"],
      ["Queues / Horizon", "jobs"],
      ["Scheduler", "cron"],
    ],
  },
  {
    title: "Delivery",
    items: [
      ["Pest / PHPUnit", "tests"],
      ["Docker", "runtime"],
      ["Nginx / PHP-FPM", "server"],
      ["GitHub Actions", "ci"],
    ],
  },
] as const

// --- About ----------------------------------------------------------------
// components/contact.tsx (About band) — the meta definition list. [key, value].
export const ABOUT_META = [
  ["Based", "Peru · UTC -5"],
  ["Practice", "AI-first SaaS products"],
  ["Years shipping", "10+"],
  ["Availability", "Selected product builds"],
  ["Engagements", "Fractional · Build · Advisory"],
] as const

// --- Site footer ----------------------------------------------------------
// components/site-footer.tsx — link columns. Each link is [label, href].
// WhatsApp for "Start a conversation" / "Start a project".
export const WHATSAPP_URL = "https://wa.me/51942890820"

// components/book-intro.tsx — "Book a 20-min intro". Any path under this
// address is its own meeting room, so a unique link needs no API or account.
export const MEETING_BASE_URL = "https://meet.jit.si"
// The developer's timezone, shown next to the visitor's own time.
export const STUDIO_TIMEZONE = "America/Lima"
// Intro calls must start and end inside these hours, in STUDIO_TIMEZONE, from
// Monday to Friday and never on a national holiday (lib/holidays-pe.ts).
export const STUDIO_HOURS = { open: "09:30", close: "19:00" } as const
// Other days without calls, as "YYYY-MM-DD" in STUDIO_TIMEZONE. Visitors can't
// book them; the administrator still can, as an exception.
export const STUDIO_DAYS_OFF: readonly string[] = ["2026-12-31"]
export const INTRO_MINUTES = 20

// Private list of intro reservations; the page itself asks for the token.
export const INTRO_ADMIN_PATH = "/admin/intro"

export const FOOTER_COLUMNS = [
  {
    title: "Site",
    links: [
      ["Work", "#work"],
      ["Capabilities", "#capabilities"],
      ["Approach", "#process"],
      ["Stack", "#stack"],
      ["About", "#about"],
    ],
  },
  {
    title: "Contact",
    links: [
      ["amvsoft.tech", `mailto:${CONTACT_EMAIL}`],
      ["Start a project", WHATSAPP_URL],
      ["Manage bookings", INTRO_ADMIN_PATH],
    ],
  },
  {
    title: "Social",
    links: [
      ["GitHub ↗", "https://github.com/phpeitor"],
      ["LinkedIn ↗", "https://www.linkedin.com/in/drphp"],
      ["X / Twitter ↗", "https://x.com/amvsoftech"],
    ],
  },
] as const

// --- Token-usage widget ---------------------------------------------------
// components/widgets/token-usage.tsx — sample usage rows.
export type Vendor = "Anthropic" | "OpenAI" | "Google" | "Mistral"

export type UsageRow = {
  model: string
  vendor: Vendor
  tokens: number
  costUsd: number
}

export const TOKEN_USAGE: UsageRow[] = [
  { model: "Opus 4.7", vendor: "Anthropic", tokens: 8_230_000, costUsd: 211 },
  { model: "Sonnet 4.6", vendor: "Anthropic", tokens: 2_400_000, costUsd: 42 },
  { model: "Haiku 4.5", vendor: "Anthropic", tokens: 1_140_000, costUsd: 19 },
  { model: "GPT-5", vendor: "OpenAI", tokens: 730_000, costUsd: 12 },
]
