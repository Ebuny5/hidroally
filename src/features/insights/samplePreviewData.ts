/** Synthetic, read-only guest previews; never persisted or mixed with account history. */
export function buildSamplePreviewEpisodes(now = new Date()) {
  return Array.from({ length: 28 }, (_, index) => {
    const datetime = new Date(now.getFullYear(), now.getMonth(), now.getDate() - index, [9, 14, 18, 22][index % 4]);
    const dry = index % 4 === 3;
    return {
      id: `sample-episode-${index}`, datetime,
      date: `${datetime.getFullYear()}-${String(datetime.getMonth() + 1).padStart(2, "0")}-${String(datetime.getDate()).padStart(2, "0")}`,
      created_at: datetime.toISOString(), is_dry_day: dry,
      severityLevel: dry ? 0 : (index % 4) + 1,
      severity: dry ? 0 : (index % 4) + 1,
      bodyAreas: dry ? [] : [["palms", "underarms"], ["face"], ["feet_soles", "chest"]][index % 3],
      triggers: dry ? [] : [["Stress", "High Humidity"], ["Hot Temperature"], ["Anxiety", "Exercise / Exertion"]][index % 3],
      notes: "Synthetic sample entry",
    };
  });
}

export function selectEpisodeRows<T>(rows: T[] | null | undefined, signedIn: boolean, preview: boolean): T[] | ReturnType<typeof buildSamplePreviewEpisodes> {
  if (rows?.length) return rows;
  return !signedIn && preview ? buildSamplePreviewEpisodes() : [];
}
