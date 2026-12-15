// Brand marks for the technologies in the Stack section, as 24×24 SVG path
// data (simple-icons). Drawn inside the larger bubbles of the About plume
// (components/widgets/plume-embers.tsx). Named imports only, so the bundle
// carries just these paths.
import {
  siAnthropic,
  siCloudflare,
  siDocker,
  siDrizzle,
  siHono,
  siLaravel,
  siNextdotjs,
  siNodedotjs,
  siPhp,
  siPostgresql,
  siReact,
  siRedis,
  siStripe,
  siTailwindcss,
  siTypescript,
  siVercel,
} from "simple-icons"

export type StackIcon = { name: string; path: string }

export const STACK_ICONS: readonly StackIcon[] = [
  siNextdotjs,
  siReact,
  siTypescript,
  siTailwindcss,
  siNodedotjs,
  siHono,
  siPostgresql,
  siDrizzle,
  siVercel,
  siCloudflare,
  siAnthropic,
  siStripe,
  siDocker,
  siLaravel,
  siPhp,
  siRedis,
].map((icon) => ({ name: icon.title, path: icon.path }))
