import type { SeverityLevel } from "@/types";

/** A flare-up needs an explicit grade; a dry-day save takes its own path. */
export function hasSelectedSeverity(value: unknown): value is SeverityLevel {
  return value === 1 || value === 2 || value === 3 || value === 4;
}
