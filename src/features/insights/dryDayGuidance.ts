/** Ground dry-day guidance in reported context, never inferred treatment use. */
export function buildDryDayGuidance(notes = "", factors: string[] = []) {
  const text = [factors.join(", "), notes].join(" ").toLowerCase();
  const observations: string[] = [];
  const relief: string[] = [];
  if (/low stress|restful|less stress/.test(text)) {
    observations.push("You reported low stress or a restful day.");
    relief.push("Restful Conditions: Keep the manageable rest and stress-reduction habits you reported, and compare symptoms on busier days.");
  }
  if (/harmattan/.test(text)) {
    observations.push("You noted the Harmattan period; this is reported seasonal context, not a measured temperature or humidity reading.");
    relief.push("Seasonal Context: Track whether dry periods continue as Harmattan conditions change; the season alone does not establish why sweating was absent.");
  }
  if (/indoor|staying inside/.test(text)) {
    observations.push("You reported staying indoors.");
    relief.push("Indoor Conditions: Note indoor warmth, ventilation and activity next time so you can compare comfortable indoor days with days spent outside.");
  }
  if (/continuous ac|personal fan|cool \/ low-humidity|breathable|natural fabrics/.test(text)) {
    observations.push("You reported cooling or clothing choices.");
    relief.push("Comfort Measures: Keep comfortable cooling and clothing choices when practical, and record whether they coincide with fewer symptoms.");
  }
  // Only selected factors establish treatment use; free text can explicitly deny it.
  if (factors.some(factor => /clinical antiperspirant/i.test(factor))) {
    observations.push("You selected antiperspirant use.");
    relief.push("Reported Antiperspirant: Follow the product instructions or your clinician's existing plan; a dry day alone is not a reason to increase or taper treatment.");
  }
  if (factors.some(factor => /oral medication|iontophoresis/i.test(factor))) {
    observations.push("You selected medication or therapy use.");
    relief.push("Reported Treatment: Keep to your prescribed plan and discuss changes with your clinician rather than adjusting treatment based on one dry day.");
  }
  if (!relief.length) relief.push("Record Context: Note your activity, surroundings and stress level; no specific contributing factor was established from this entry.");
  relief.push("Compare Future Logs: Record both dry periods and sweating episodes to look for repeated associations rather than assuming a cause.");
  const context = notes.replace(/^Factors:.*?(?:\|\s*Context:|$)/, "").trim();
  const analysis = [
    "You logged no sweating for this period.",
    ...observations,
    context ? `Your recorded context: ${context}` : "",
    "These conditions may be associated with your dry period, but this entry does not confirm a treatment effect, pore blockage, remission or nervous-system stability.",
  ].filter(Boolean).join(" ");
  return { analysis, relief, life: ["Track Changes: Compare stress, activity and environmental conditions across future logs without avoiding ordinary activities solely because of this entry."] };
}