import type { ProcessedEpisode } from "@/types";

export function matchesHistoryFilters(episode: ProcessedEpisode, searchTerm: string, severityFilter: string) {
  const query = searchTerm.trim().toLowerCase();
  const searchable = [episode.notes || "", episode.is_dry_day ? "dry day" : "", ...episode.bodyAreas,
    ...episode.triggers.map(trigger => trigger?.label || "")];
  const matchesSearch = !query || searchable.some(value => value.toLowerCase().includes(query));
  const matchesSeverity = severityFilter === "all" ||
    (severityFilter === "dry" ? episode.is_dry_day : !episode.is_dry_day && episode.severityLevel.toString() === severityFilter);
  return matchesSearch && matchesSeverity;
}