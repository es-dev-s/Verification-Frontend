import type {
  AnzscoCandidate,
  FamilyAdjustment,
  Gate1Track,
  Gate1TrackId,
  MaybeSuitableEntry,
} from "./types";

/** Round to 1 decimal for display / tie equality. */
export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Display percent points. Accepts 0–100, or a 0–1 fraction (0.3874 → 38.74).
 */
export function asPercentPoints(score: number): number {
  if (!Number.isFinite(score)) return score;
  if (score > 0 && score <= 1) return score * 100;
  return score;
}

/** Occupation / dual-score display: always one decimal (38.7%, 54.0%). */
export function formatScorePct(score: number): string {
  if (!Number.isFinite(score)) return "—";
  return `${round1(asPercentPoints(score)).toFixed(1)}%`;
}

/**
 * Percentage-point deltas for UI (−14.6, −5, +4). Always 1-decimal precision;
 * whole numbers omit the trailing .0.
 */
export function formatPts(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const r = round1(n);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Gate 1 track → priority number (same object Gate 1 renders). */
export type TrackPriorityMap = Partial<Record<Gate1TrackId, number>>;

/** Defaults matching Gate 1 rule 3: PE = 1, ET = 2, Associate = 3. */
export const DEFAULT_TRACK_PRIORITIES: TrackPriorityMap = {
  professional_engineer: 1,
  engineering_technologist: 2,
  engineering_associate: 3,
};

/**
 * Read each track's priority from Gate 1's tracks array (the same values
 * Gate1Box shows as "Priority N"). Missing tracks fall back to defaults.
 */
export function trackPrioritiesFromGate1(
  tracks: ReadonlyArray<Pick<Gate1Track, "track" | "priority">> | null | undefined,
): TrackPriorityMap {
  const map: TrackPriorityMap = { ...DEFAULT_TRACK_PRIORITIES };
  for (const t of tracks ?? []) {
    if (t.priority != null) map[t.track] = t.priority;
  }
  return map;
}

/**
 * Card-list track order: lower number first. Always taken from the Gate 1
 * priority map (or defaults) — never from array index or a case-level selected track.
 */
export function trackSortPriority(
  track: Gate1TrackId | null | undefined,
  priorities: TrackPriorityMap | null | undefined = DEFAULT_TRACK_PRIORITIES,
): number {
  if (!track) return 99;
  const fromGate = priorities?.[track];
  if (fromGate != null) return fromGate;
  return DEFAULT_TRACK_PRIORITIES[track] ?? 99;
}

/** Track name used in tie notes (same labels Gate 1 uses). */
export function trackPriorityName(track: Gate1TrackId | null | undefined): string {
  if (track === "engineering_technologist") return "Engineering Technologist";
  if (track === "professional_engineer") return "Professional Engineer";
  if (track === "engineering_associate") return "Engineering Associate";
  return "Other";
}

function normCode(code: string | null | undefined): string {
  return String(code ?? "").replace(/\s+/g, "");
}

/** Occupation name for notes: "Automation & Control Engineer (Mechatronics/…)" → "Automation & Control Engineer". */
export function occupationShortName(title: string | null | undefined): string {
  const t = String(title ?? "").replace(/\s+/g, " ").trim();
  return t.replace(/\s*\([^)]*\)\s*$/, "").trim() || t;
}

function normTitle(title: string | null | undefined): string {
  return String(title ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * The family-adjusted row for one card. Several occupations can share an
 * ANZSCO code (233999 Engineering Professionals nec: Mechatronics, Automation
 * & Control, …), so match code and title; code alone only when it is unique.
 */
/**
 * Percentage Check an ANZSCO should show. A code that is already a card uses
 * that card's displayed score (family adjustment, field penalty, ET cap).
 * A code that is not on a card keeps the fresh single-occupation score.
 */
export function checkDisplayScore(
  cards: readonly RankableOccupationCard[],
  anzscoCode: string,
  title: string,
  fallback: number,
): number {
  const card = familyRowFor(cards, anzscoCode, title);
  return card ? card.displayedScore : fallback;
}

export function familyRowFor<T extends { anzscoCode: string; title: string }>(
  rows: readonly T[] | null | undefined,
  anzscoCode: string,
  title: string,
): T | undefined {
  const code = normCode(anzscoCode);
  const sameCode = (rows ?? []).filter((o) => normCode(o.anzscoCode) === code);
  return (
    sameCode.find((o) => normTitle(o.title) === normTitle(title)) ??
    (sameCode.length === 1 ? sameCode[0] : undefined)
  );
}

/** Strip degree/noise words so "Electrical Engineer" ↔ "Bachelor of Electrical Engineering". */
export function specialtyKey(text: string | null | undefined): string {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(
      /\b(?:bachelor|master|masters|diploma|associate|of|and|the|in|a|an|professional|engineer|engineering|technologist|technology|tech|science|sc|engg?)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when the occupation title matches the degree title and/or confirmed field
 * of study (tie-breaker #1).
 */
export function occupationMatchesDegreeTitle(
  occupationTitle: string,
  degreeTitle: string | null | undefined,
  fieldOfStudy: string | null | undefined,
): boolean {
  const occ = specialtyKey(occupationTitle);
  if (!occ) return false;
  const hay = specialtyKey(`${degreeTitle ?? ""} ${fieldOfStudy ?? ""}`);
  if (!hay) return false;
  if (hay.includes(occ) || occ.includes(hay)) return true;
  const occTokens = occ.split(" ").filter((t) => t.length > 2);
  if (!occTokens.length) return false;
  return occTokens.every((t) => hay.includes(t));
}

export type RankableOccupationCard = {
  anzscoCode: string;
  title: string;
  /** Displayed card % (family-adjusted when available). */
  displayedScore: number;
  /** This card's own Gate 1 track (occupation → track), never the case selected track. */
  track: Gate1TrackId | null;
  kind: "candidate" | "et";
  candidate: AnzscoCandidate | null;
  maybeSuitable: MaybeSuitableEntry | null;
  /** Family-adjust primary (for override messaging only). */
  isFamilyPrimary: boolean;
  /**
   * Own subject-match % for same-track ties (precise own match / original
   * confidence). Null when unknown — alphabetical ANZSCO is used instead.
   */
  ownSubjectMatchPct: number | null;
};

export type RankContext = {
  degreeTitle?: string | null;
  fieldOfStudy?: string | null;
  /** Gate 1 track priorities (from assessment.gate1.tracks). */
  trackPriorities?: TrackPriorityMap | null;
};

function ownMatchOf(card: RankableOccupationCard): number | null {
  const n = card.ownSubjectMatchPct;
  if (n == null || !Number.isFinite(n)) return null;
  return round1(asPercentPoints(n));
}

/**
 * Note for a card that shares the displayed (1-decimal) score with an earlier
 * card. Null for the first card in that score group. Wording matches the sort.
 */
export function occupationCardTieNote(
  ordered: RankableOccupationCard[],
  index: number,
  ctx: RankContext = {},
): string | null {
  const card = ordered[index];
  if (!card || index <= 0) return null;
  const score = round1(asPercentPoints(card.displayedScore));
  const ahead = ordered
    .slice(0, index)
    .find((c) => round1(asPercentPoints(c.displayedScore)) === score);
  if (!ahead) return null;
  const pct = score.toFixed(1);
  const priorities = ctx.trackPriorities ?? DEFAULT_TRACK_PRIORITIES;

  if (ahead.track && card.track && ahead.track !== card.track) {
    const first = ahead;
    const second = card;
    // Winner (ahead) first: lower Gate 1 priority number.
    const aPri = trackSortPriority(first.track, priorities);
    const bPri = trackSortPriority(second.track, priorities);
    const [winner, loser] =
      aPri <= bPri ? [first, second] : [second, first];
    return (
      `Tied at ${pct}% — ordered by track priority: ` +
      `${trackPriorityName(winner.track)} (${trackSortPriority(winner.track, priorities)}) ` +
      `before ${trackPriorityName(loser.track)} (${trackSortPriority(loser.track, priorities)})`
    );
  }

  // Same track (or missing): name both occupations (codes can be equal, e.g. 233999)
  // and say which key broke the tie — the same keys, in the same order, as the sort.
  const names = `${occupationShortName(ahead.title)} before ${occupationShortName(card.title)}`;
  const aTitle = occupationMatchesDegreeTitle(ahead.title, ctx.degreeTitle, ctx.fieldOfStudy);
  const bTitle = occupationMatchesDegreeTitle(card.title, ctx.degreeTitle, ctx.fieldOfStudy);
  if (aTitle !== bTitle) {
    return `Tied at ${pct}% — ${names} — same track, ordered by match with the degree title`;
  }
  const aOwn = ownMatchOf(ahead);
  const bOwn = ownMatchOf(card);
  if (aOwn != null && bOwn != null && aOwn !== bOwn) {
    return (
      `Tied at ${pct}% — ${names} — same track, ordered by own subject match ` +
      `${aOwn.toFixed(1)}% vs ${bOwn.toFixed(1)}%`
    );
  }
  return `Tied at ${pct}% — ${names} — same track, ordered alphabetically`;
}

/**
 * Compare by displayed card score (desc, 1 decimal). Ties: degree-title match,
 * then each card's Gate 1 track priority, then own subject match, then
 * occupation name (alphabetical — the tie note says so), then ANZSCO.
 */
export function compareOccupationCards(
  a: RankableOccupationCard,
  b: RankableOccupationCard,
  ctx: RankContext = {},
): number {
  const sa = round1(a.displayedScore);
  const sb = round1(b.displayedScore);
  if (sa !== sb) return sb - sa;

  const ma = occupationMatchesDegreeTitle(a.title, ctx.degreeTitle, ctx.fieldOfStudy) ? 0 : 1;
  const mb = occupationMatchesDegreeTitle(b.title, ctx.degreeTitle, ctx.fieldOfStudy) ? 0 : 1;
  if (ma !== mb) return ma - mb;

  const priorities = ctx.trackPriorities ?? DEFAULT_TRACK_PRIORITIES;
  const tp = trackSortPriority(a.track, priorities) - trackSortPriority(b.track, priorities);
  if (tp !== 0) return tp;

  const aOwn = ownMatchOf(a);
  const bOwn = ownMatchOf(b);
  if (aOwn != null && bOwn != null && aOwn !== bOwn) return bOwn - aOwn;

  const byName = occupationShortName(a.title).localeCompare(occupationShortName(b.title), "en", {
    sensitivity: "base",
  });
  if (byName !== 0) return byName;
  return normCode(a.anzscoCode).localeCompare(normCode(b.anzscoCode));
}

export function orderOccupationCards(
  cards: RankableOccupationCard[],
  ctx: RankContext = {},
): RankableOccupationCard[] {
  return [...cards].sort((a, b) => compareOccupationCards(a, b, ctx));
}

/**
 * ET card % stays capped one point below the top Professional Engineer card
 * actually displayed (same rule as the API's cap below the primary). A no-op
 * when the API cap already holds.
 */
export function etScoreBelowTopPe(etScore: number, cards: readonly RankableOccupationCard[]): number {
  const pe = cards
    .filter((c) => c.kind === "candidate" && c.track === "professional_engineer")
    .map((c) => round1(asPercentPoints(c.displayedScore)));
  if (!pe.length) return etScore;
  const top = Math.max(...pe);
  return round1(asPercentPoints(etScore)) >= top ? Math.max(0, round1(top - 1)) : etScore;
}

/**
 * Build the assessor-facing card list from candidates + family adjustment.
 * ET Maybe Suitable is included as its own card when present.
 */
export function buildOccupationCards(
  candidates: AnzscoCandidate[],
  family: FamilyAdjustment | null | undefined,
): RankableOccupationCard[] {
  const familyRows = family?.occupations ?? [];
  const et = family?.maybeSuitable ?? null;
  const etCode = et ? normCode(et.anzscoCode) : null;
  const primaryCode = family?.primaryCode ? normCode(family.primaryCode) : null;

  const cards: RankableOccupationCard[] = [];
  for (const c of candidates) {
    const code = normCode(c.anzscoCode);
    if (etCode && code === etCode && et) {
      // Shown once via the Maybe Suitable entry (avoids duplicate cards).
      continue;
    }
    const adj = familyRowFor(familyRows, c.anzscoCode, c.title);
    const isPrimary = adj ? adj.isPrimary : Boolean(primaryCode && code === primaryCode);
    const score =
      adj?.adjustedConfidence ??
      (isPrimary && family?.primaryConfidence != null
        ? family.primaryConfidence
        : typeof c.confidenceScore === "number"
          ? c.confidenceScore
          : 0);
    const own =
      adj?.originalConfidence ??
      (typeof c.confidenceScore === "number" ? c.confidenceScore : null);
    cards.push({
      anzscoCode: c.anzscoCode,
      title: c.title,
      displayedScore: score,
      track: c.track ?? null,
      kind: "candidate",
      candidate: c,
      maybeSuitable: null,
      isFamilyPrimary: isPrimary,
      ownSubjectMatchPct: own,
    });
  }

  if (et) {
    const etCandidate =
      candidates.find((c) => normCode(c.anzscoCode) === normCode(et.anzscoCode)) ?? null;
    cards.push({
      anzscoCode: et.anzscoCode,
      title: et.title,
      displayedScore: etScoreBelowTopPe(et.adjustedConfidence, cards),
      // Always this card's ET track — never copy another card's track.
      track: "engineering_technologist",
      kind: "et",
      candidate: etCandidate,
      maybeSuitable: et,
      isFamilyPrimary: false,
      ownSubjectMatchPct:
        et.ownSubjectMatchPct ?? et.originalConfidence ?? etCandidate?.confidenceScore ?? null,
    });
  }

  return cards;
}

/**
 * When a business rule keeps a different occupation at #1 than pure score order,
 * explain it on the featured card. Returns null when score order already matches.
 */
export function rankOverrideNote(
  featured: RankableOccupationCard,
  scoreLeader: RankableOccupationCard,
  ruleLabel: string,
): string | null {
  if (normCode(featured.anzscoCode) === normCode(scoreLeader.anzscoCode)) return null;
  if (round1(featured.displayedScore) >= round1(scoreLeader.displayedScore)) return null;
  return `Ranked first because ${ruleLabel}, though ${scoreLeader.title} scores higher`;
}

/**
 * Confidence / breakdown panel target when (re)opening Assessment.
 * Locked User-selected wins over a stale previous view and over the score leader.
 */
export function preferredAssessmentViewingCode(
  candidateCodes: string[],
  opts: {
    prev?: string | null;
    assessorSelectedCode?: string | null;
    featuredCode?: string | null;
  },
): string | null {
  const codes = new Set(candidateCodes.map((c) => normCode(c)).filter(Boolean));
  if (!codes.size) return null;
  const pick = (code: string | null | undefined) => {
    const n = normCode(code);
    return n && codes.has(n)
      ? candidateCodes.find((c) => normCode(c) === n) ?? code!
      : null;
  };
  return (
    pick(opts.assessorSelectedCode) ??
    pick(opts.prev) ??
    pick(opts.featuredCode) ??
    candidateCodes[0] ??
    null
  );
}
