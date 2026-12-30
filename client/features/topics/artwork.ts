// Includes the exploratory Figma board for the development gallery only.
export const illustrations = [
  "justice",
  "press",
  "elections",
  "religion",
  "foreign-affairs",
  "west-bank",
  "transport",
  "rail",
  "roads",
  "road-safety",
  "health",
  "medicine",
  "mental-health",
  "elder-care",
  "security",
  "service",
  "bereavement",
  "emergency",
  "police",
  "violence-prevention",
  "education",
  "early-years",
  "students",
  "welfare",
  "workers",
  "accessibility",
  "equality",
  "immigration",
  "prices",
  "housing",
  "economy",
  "banking",
  "utilities",
  "local-gov",
  "culture-sport",
  "members",
  "science-tech",
  "environment",
  "other",
  "inquiry",
  "community-safety",
  "arab-society",
  "small-business",
  // The topic screens of December 2026 (Figma 1368:1129).
  "sword",
  "shield",
  "bus",
  "pin",
] as const;
export type Illustration = (typeof illustrations)[number];

// The persisted catalog is independent of the design board.
export const topicArt = {
  economy: "economy",
  health: "health",
  education: "education",
  security: "shield",
  military: "sword",
  policing: "police",
  justice: "justice",
  welfare: "welfare",
  work: "workers",
  "gender-equality": "equality",
  immigration: "immigration",
  housing: "housing",
  environment: "environment",
  transport: "bus",
  government: "elections",
  "local-gov": "pin",
  // Not active any more, but old sessions still point at it.
  "foreign-affairs": "foreign-affairs",
  "science-tech": "science-tech",
  "culture-sport": "culture-sport",
  other: "other",
} satisfies Record<string, Illustration>;

export function illustrationFor(id: string): Illustration {
  return Object.hasOwn(topicArt, id)
    ? topicArt[id as keyof typeof topicArt]
    : "other";
}
