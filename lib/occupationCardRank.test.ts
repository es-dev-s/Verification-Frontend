import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AnzscoCandidate, FamilyAdjustment, Gate1Track } from "./types";
import {
  buildOccupationCards,
  checkDisplayScore,
  etScoreBelowTopPe,
  familyRowFor,
  occupationShortName,
  formatPts,
  formatScorePct,
  occupationMatchesDegreeTitle,
  occupationCardTieNote,
  orderOccupationCards,
  preferredAssessmentViewingCode,
  rankOverrideNote,
  round1,
  trackPrioritiesFromGate1,
  trackSortPriority,
  type RankableOccupationCard,
} from "./occupationCardRank";

function card(
  partial: Partial<RankableOccupationCard> &
    Pick<RankableOccupationCard, "anzscoCode" | "title" | "displayedScore">,
): RankableOccupationCard {
  return {
    track: null,
    kind: "candidate",
    candidate: null,
    maybeSuitable: null,
    isFamilyPrimary: false,
    ownSubjectMatchPct: null,
    ...partial,
  };
}

function cand(
  code: string,
  title: string,
  score: number,
  track: AnzscoCandidate["track"] = "professional_engineer",
): AnzscoCandidate {
  return {
    anzscoCode: code,
    title,
    foundationalMatched: 0,
    foundationalExpected: 0,
    foundationalPct: 0,
    coreMatched: 0,
    coreExpected: 0,
    corePct: 0,
    tier3GateMet: true,
    confidenceScore: score,
    recommended: true,
    matches: [],
    missingSubjects: { tier1: [], tier2: [], tier3: [] },
    unmatched: [],
    track,
  };
}

/** Same priorities Gate1Box renders (PE = 1, ET = 2). */
const GATE1_TRACKS: Pick<Gate1Track, "track" | "priority">[] = [
  { track: "professional_engineer", priority: 1 },
  { track: "engineering_technologist", priority: 2 },
  { track: "engineering_associate", priority: 3 },
];

const GATE1_PRIORITIES = trackPrioritiesFromGate1(GATE1_TRACKS);

describe("occupation card ranking", () => {
  it("Check an ANZSCO uses the displayed card score for a matching occupation", () => {
    const cards = [
      card({
        anzscoCode: "233914",
        title: "Engineering Technologist",
        displayedScore: 89.5,
        ownSubjectMatchPct: 68.9,
      }),
    ];

    assert.equal(checkDisplayScore(cards, "233914", "Engineering Technologist", 68.9), 89.5);
    assert.equal(checkDisplayScore(cards, "233612", "Petroleum Engineer", 51.5), 51.5);
  });

  it("highest displayed score is always #1", () => {
    const ordered = orderOccupationCards([
      card({ anzscoCode: "233411", title: "Electronics Engineer", displayedScore: 57.7 }),
      card({
        anzscoCode: "233914",
        title: "Engineering Technologist",
        displayedScore: 64.1,
        kind: "et",
        track: "engineering_technologist",
      }),
      card({
        anzscoCode: "233311",
        title: "Electrical Engineer",
        displayedScore: 45.4,
        isFamilyPrimary: true,
      }),
    ]);
    assert.equal(ordered[0]!.anzscoCode, "233914");
    assert.deepEqual(
      ordered.map((c) => c.displayedScore),
      [64.1, 57.7, 45.4],
    );
  });

  it("tie at 1 decimal → degree-title match wins", () => {
    const ordered = orderOccupationCards(
      [
        card({ anzscoCode: "233411", title: "Electronics Engineer", displayedScore: 70 }),
        card({ anzscoCode: "233311", title: "Electrical Engineer", displayedScore: 70.04 }),
      ],
      { degreeTitle: "Bachelor of Electrical Engineering", fieldOfStudy: "Electrical Engineering" },
    );
    assert.equal(round1(70.04), 70);
    assert.equal(ordered[0]!.anzscoCode, "233311");
  });

  it("order is descending by displayed score", () => {
    const ordered = orderOccupationCards([
      card({ anzscoCode: "A", title: "A", displayedScore: 40 }),
      card({ anzscoCode: "B", title: "B", displayedScore: 90.5 }),
      card({ anzscoCode: "C", title: "C", displayedScore: 70 }),
    ]);
    assert.deepEqual(
      ordered.map((c) => c.anzscoCode),
      ["B", "C", "A"],
    );
  });

  it("buildOccupationCards places ET by adjusted card score among candidates", () => {
    const candidates = [
      cand("233311", "Electrical Engineer", 72),
      cand("233411", "Electronics Engineer", 57.7),
      cand("233914", "Engineering Technologist", 38.7, "engineering_technologist"),
      cand("233512", "Industrial Engineer", 45.4),
    ];
    const family: FamilyAdjustment = {
      primaryCode: "233311",
      primaryConfidence: 72,
      primaryFamilies: ["ECE"],
      occupations: [
        {
          anzscoCode: "233311",
          title: "Electrical Engineer",
          isPrimary: true,
          families: ["ECE"],
          skillLevel: 1,
          sharedFamilies: ["ECE"],
          originalConfidence: 72,
          adjustedConfidence: 72,
          changed: false,
          capped: false,
          reason: "Primary",
        },
        {
          anzscoCode: "233411",
          title: "Electronics Engineer",
          isPrimary: false,
          families: ["ECE"],
          skillLevel: 1,
          sharedFamilies: ["ECE"],
          originalConfidence: 57.7,
          adjustedConfidence: 57.7,
          changed: false,
          capped: false,
          reason: "Same family",
        },
        {
          anzscoCode: "233512",
          title: "Industrial Engineer",
          isPrimary: false,
          families: ["MIP"],
          skillLevel: 1,
          sharedFamilies: [],
          originalConfidence: 65.4,
          adjustedConfidence: 45.4,
          changed: true,
          capped: false,
          reason: "Different family −20 pp",
        },
      ],
      maybeSuitable: {
        anzscoCode: "233914",
        title: "Engineering Technologist",
        label: "Maybe Suitable",
        originalConfidence: 38.7,
        formulaConfidence: 64.1,
        adjustedConfidence: 64.1,
        source: "formula",
        capped: false,
        inCandidates: true,
      },
      notes: [],
    };
    const ordered = orderOccupationCards(buildOccupationCards(candidates, family));
    assert.deepEqual(
      ordered.map((c) => `${c.anzscoCode}:${c.displayedScore}`),
      ["233311:72", "233914:64.1", "233411:57.7", "233512:45.4"],
    );
  });

  it("rankOverrideNote explains a forced #1 below a higher scorer", () => {
    const featured = card({
      anzscoCode: "233311",
      title: "Electrical Engineer",
      displayedScore: 60,
      isFamilyPrimary: true,
    });
    const leader = card({
      anzscoCode: "233914",
      title: "Engineering Technologist",
      displayedScore: 64.1,
      kind: "et",
    });
    assert.match(
      rankOverrideNote(featured, leader, "Professional Engineer track priority")!,
      /Ranked first because Professional Engineer track priority, though Engineering Technologist scores higher/,
    );
    assert.equal(rankOverrideNote(leader, leader, "x"), null);
  });
});

describe("occupationMatchesDegreeTitle", () => {
  it("matches Electrical Engineer to an Electrical Engineering degree", () => {
    assert.equal(
      occupationMatchesDegreeTitle(
        "Electrical Engineer",
        "Bachelor of Electrical Engineering",
        "Electrical Engineering",
      ),
      true,
    );
    assert.equal(
      occupationMatchesDegreeTitle(
        "Electronics Engineer",
        "Bachelor of Electrical Engineering",
        "Electrical Engineering",
      ),
      false,
    );
  });
});

describe("formatScorePct polish", () => {
  it("always shows one decimal (38.7%, 54.0%)", () => {
    assert.equal(formatScorePct(38.7), "38.7%");
    assert.equal(formatScorePct(38), "38.0%");
    assert.equal(formatScorePct(54), "54.0%");
    assert.equal(formatScorePct(64.14), "64.1%");
  });

  it("own match 0.3874 → 38.7%", () => {
    assert.equal(formatScorePct(0.3874), "38.7%");
  });
});

describe("Gate 1 track priorities on score ties", () => {
  it("reads PE = 1 and ET = 2 from the same Gate 1 priority object", () => {
    assert.equal(trackSortPriority("professional_engineer", GATE1_PRIORITIES), 1);
    assert.equal(trackSortPriority("engineering_technologist", GATE1_PRIORITIES), 2);
  });

  it("PE-track card before ET-track card on a score tie (not ET first)", () => {
    const ordered = orderOccupationCards(
      [
        card({
          anzscoCode: "233914",
          title: "Engineering Technologist",
          displayedScore: 63.8,
          track: "engineering_technologist",
          kind: "et",
        }),
        card({
          anzscoCode: "263311",
          title: "Telecommunications Engineer",
          displayedScore: 63.8,
          track: "professional_engineer",
        }),
      ],
      { trackPriorities: GATE1_PRIORITIES },
    );
    assert.equal(ordered[0]!.anzscoCode, "263311");
    assert.equal(ordered[1]!.anzscoCode, "233914");
  });

  it("different-track tie note uses each card's Gate 1 priority (PE 1 before ET 2)", () => {
    const ordered = orderOccupationCards(
      [
        card({
          anzscoCode: "233914",
          title: "Engineering Technologist",
          displayedScore: 63.84,
          kind: "et",
          track: "engineering_technologist",
        }),
        card({
          anzscoCode: "263311",
          title: "Telecommunications Engineer",
          displayedScore: 63.76,
          track: "professional_engineer",
        }),
      ],
      { trackPriorities: GATE1_PRIORITIES },
    );
    assert.equal(ordered[0]!.anzscoCode, "263311");
    assert.equal(formatScorePct(ordered[0]!.displayedScore), "63.8%");
    assert.equal(formatScorePct(ordered[1]!.displayedScore), "63.8%");
    assert.equal(occupationCardTieNote(ordered, 0, { trackPriorities: GATE1_PRIORITIES }), null);
    assert.equal(
      occupationCardTieNote(ordered, 1, { trackPriorities: GATE1_PRIORITIES }),
      "Tied at 63.8% — ordered by track priority: Professional Engineer (1) before Engineering Technologist (2)",
    );
  });

  it("same-track PE–PE tie note uses own subject match, not track priority 2 vs 2", () => {
    const ordered = orderOccupationCards(
      [
        card({
          anzscoCode: "233411",
          title: "Electronics Engineer",
          displayedScore: 80,
          track: "professional_engineer",
          ownSubjectMatchPct: 58,
        }),
        card({
          anzscoCode: "233311",
          title: "Electrical Engineer",
          displayedScore: 80,
          track: "professional_engineer",
          ownSubjectMatchPct: 62,
        }),
      ],
      { trackPriorities: GATE1_PRIORITIES },
    );
    assert.equal(ordered[0]!.anzscoCode, "233311");
    assert.equal(ordered[1]!.anzscoCode, "233411");
    assert.equal(
      occupationCardTieNote(ordered, 1, { trackPriorities: GATE1_PRIORITIES }),
      "Tied at 80.0% — Electrical Engineer before Electronics Engineer — same track, ordered by own subject match 62.0% vs 58.0%",
    );
  });

  it("same-track tie falls back to alphabetical occupation name when own match is equal", () => {
    const ordered = orderOccupationCards(
      [
        card({
          anzscoCode: "233411",
          title: "Electronics Engineer",
          displayedScore: 80,
          track: "professional_engineer",
          ownSubjectMatchPct: 60,
        }),
        card({
          anzscoCode: "233311",
          title: "Electrical Engineer",
          displayedScore: 80,
          track: "professional_engineer",
          ownSubjectMatchPct: 60,
        }),
      ],
      { trackPriorities: GATE1_PRIORITIES },
    );
    assert.equal(ordered[0]!.anzscoCode, "233311");
    assert.equal(
      occupationCardTieNote(ordered, 1, { trackPriorities: GATE1_PRIORITIES }),
      "Tied at 80.0% — Electrical Engineer before Electronics Engineer — same track, ordered alphabetically",
    );
  });

  it("Barinder: Electrical 70.5, Electronics 69.5, Telecom PE before ET at 63.8", () => {
    const ordered = orderOccupationCards(
      [
        card({
          anzscoCode: "233311",
          title: "Electrical Engineer",
          displayedScore: 70.5,
          track: "professional_engineer",
        }),
        card({
          anzscoCode: "233411",
          title: "Electronics Engineer",
          displayedScore: 69.5,
          track: "professional_engineer",
        }),
        card({
          anzscoCode: "263311",
          title: "Telecommunications Engineer",
          displayedScore: 63.8,
          track: "professional_engineer",
        }),
        card({
          anzscoCode: "233914",
          title: "Engineering Technologist",
          displayedScore: 63.8,
          kind: "et",
          track: "engineering_technologist",
        }),
      ],
      {
        degreeTitle: "Bachelor of Electrical Engineering",
        fieldOfStudy: "Electrical",
        trackPriorities: GATE1_PRIORITIES,
      },
    );
    assert.deepEqual(
      ordered.map((c) => `${c.anzscoCode}:${c.displayedScore}`),
      ["233311:70.5", "233411:69.5", "263311:63.8", "233914:63.8"],
    );
    assert.equal(
      occupationCardTieNote(ordered, 3, { trackPriorities: GATE1_PRIORITIES }),
      "Tied at 63.8% — ordered by track priority: Professional Engineer (1) before Engineering Technologist (2)",
    );
  });

  it("Sri Lankan order unchanged: 71.9 / 64.1 / 57.7 / 45.4", () => {
    const ordered = orderOccupationCards([
      card({
        anzscoCode: "233311",
        title: "Electrical Engineer",
        displayedScore: 71.9,
        track: "professional_engineer",
      }),
      card({
        anzscoCode: "233914",
        title: "Engineering Technologist",
        displayedScore: 64.1,
        kind: "et",
        track: "engineering_technologist",
      }),
      card({
        anzscoCode: "233411",
        title: "Electronics Engineer",
        displayedScore: 57.7,
        track: "professional_engineer",
      }),
      card({
        anzscoCode: "233512",
        title: "Industrial Engineer",
        displayedScore: 45.4,
        track: "professional_engineer",
      }),
    ]);
    assert.deepEqual(
      ordered.map((c) => c.displayedScore),
      [71.9, 64.1, 57.7, 45.4],
    );
  });

  it("reopened ?case= recomputes the note — ignores a stale stored string", () => {
    // Saved cases may have carried an old wrong note; display always runs
    // occupationCardTieNote on current cards + Gate 1 priorities.
    const staleStoredNote =
      "Tied at 80.0% — Professional Engineer track priority 2 vs Professional Engineer track priority 2";
    const cards = orderOccupationCards(
      [
        card({
          anzscoCode: "233411",
          title: "Electronics Engineer",
          displayedScore: 80,
          track: "professional_engineer",
          ownSubjectMatchPct: 58,
        }),
        card({
          anzscoCode: "233311",
          title: "Electrical Engineer",
          displayedScore: 80,
          track: "professional_engineer",
          ownSubjectMatchPct: 62,
        }),
      ],
      { trackPriorities: GATE1_PRIORITIES },
    );
    const liveNote = occupationCardTieNote(cards, 1, { trackPriorities: GATE1_PRIORITIES });
    assert.notEqual(liveNote, staleStoredNote);
    assert.equal(
      liveNote,
      "Tied at 80.0% — Electrical Engineer before Electronics Engineer — same track, ordered by own subject match 62.0% vs 58.0%",
    );
  });
});

describe("occupations sharing ANZSCO 233999 (Engineering Professionals nec)", () => {
  const AUTOMATION = "Automation & Control Engineer (Mechatronics/Industrial specialisation)";
  const ctx = { trackPriorities: GATE1_PRIORITIES };

  it("same-track tie note names the occupations and the own-match key", () => {
    const ordered = orderOccupationCards(
      [
        card({ anzscoCode: "233999", title: AUTOMATION, displayedScore: 80, track: "professional_engineer", ownSubjectMatchPct: 79 }),
        card({ anzscoCode: "233999", title: "Mechatronics Engineer", displayedScore: 80, track: "professional_engineer", ownSubjectMatchPct: 81 }),
      ],
      ctx,
    );
    assert.equal(ordered[0]!.title, "Mechatronics Engineer");
    const note = occupationCardTieNote(ordered, 1, ctx);
    assert.equal(
      note,
      "Tied at 80.0% — Mechatronics Engineer before Automation & Control Engineer — same track, ordered by own subject match 81.0% vs 79.0%",
    );
    assert.doesNotMatch(note ?? "", /233999 before 233999/);
  });

  it("equal own match → alphabetical by occupation name, and the sort agrees", () => {
    for (const input of [
      ["Mechatronics Engineer", AUTOMATION],
      [AUTOMATION, "Mechatronics Engineer"],
    ]) {
      const ordered = orderOccupationCards(
        input.map((title) =>
          card({ anzscoCode: "233999", title, displayedScore: 80, track: "professional_engineer", ownSubjectMatchPct: 80 }),
        ),
        ctx,
      );
      assert.equal(ordered[0]!.title, AUTOMATION);
      assert.equal(
        occupationCardTieNote(ordered, 1, ctx),
        "Tied at 80.0% — Automation & Control Engineer before Mechatronics Engineer — same track, ordered alphabetically",
      );
    }
  });

  it("different-track note is unchanged", () => {
    const ordered = orderOccupationCards(
      [
        card({ anzscoCode: "233914", title: "Engineering Technologist", displayedScore: 80, kind: "et", track: "engineering_technologist" }),
        card({ anzscoCode: "233999", title: "Mechatronics Engineer", displayedScore: 80, track: "professional_engineer" }),
      ],
      ctx,
    );
    assert.equal(
      occupationCardTieNote(ordered, 1, ctx),
      "Tied at 80.0% — ordered by track priority: Professional Engineer (1) before Engineering Technologist (2)",
    );
  });

  // Live case cmxe4oyyz…: primary Mechatronics 90.2, Automation (also 233999) 80,
  // Mechanical 79 → 59, ET max(own 76.9, formula 84.2) = 84.2.
  const MECHATRONICS_FAMILY = {
    primaryCode: "233999",
    primaryConfidence: 90.2,
    primaryFamilies: ["OTHERS"],
    occupations: [
      { anzscoCode: "233999", title: "Mechatronics Engineer", isPrimary: true, families: ["OTHERS"], skillLevel: 1, sharedFamilies: ["OTHERS"], originalConfidence: 90.2, adjustedConfidence: 90.2, changed: false, capped: false, reason: "Primary" },
      { anzscoCode: "233999", title: AUTOMATION, isPrimary: false, families: ["OTHERS"], skillLevel: 1, sharedFamilies: ["OTHERS"], originalConfidence: 80, adjustedConfidence: 80, changed: false, capped: false, reason: "Same family (OTHERS)" },
      { anzscoCode: "233512", title: "Mechanical Engineer", isPrimary: false, families: ["MIP"], skillLevel: 1, sharedFamilies: [], originalConfidence: 79, adjustedConfidence: 59, changed: true, capped: false, reason: "Different family −20 pp" },
    ],
    maybeSuitable: {
      anzscoCode: "233914",
      title: "Engineering Technologist",
      label: "Maybe Suitable",
      originalConfidence: 76.9,
      ownSubjectMatchPct: 76.9,
      formulaConfidence: 84.2,
      adjustedConfidence: 84.2,
      source: "formula",
      capped: false,
      inCandidates: true,
    },
    notes: [],
  } as unknown as FamilyAdjustment;
  const MECHATRONICS_CANDIDATES = [
    cand("233999", "Mechatronics Engineer", 90.2),
    cand("233914", "Engineering Technologist", 84.2, "engineering_technologist"),
    cand("233999", AUTOMATION, 80),
    cand("233512", "Mechanical Engineer", 79),
  ];

  it("Mechatronics keeps its own 90.2 (not Automation's 80) and ET 84.2 ranks below it", () => {
    const ordered = orderOccupationCards(buildOccupationCards(MECHATRONICS_CANDIDATES, MECHATRONICS_FAMILY), {
      ...ctx,
      degreeTitle: "Bachelor of Science in Mechatronics Engineering",
    });
    assert.deepEqual(
      ordered.map((c) => `${occupationShortName(c.title)}:${formatScorePct(c.displayedScore)}`),
      [
        "Mechatronics Engineer:90.2%",
        "Engineering Technologist:84.2%",
        "Automation & Control Engineer:80.0%",
        "Mechanical Engineer:59.0%",
      ],
    );
    assert.equal(ordered[0]!.isFamilyPrimary, true);
    assert.equal(ordered.filter((c) => c.isFamilyPrimary).length, 1);
    assert.ok(ordered.every((c, i) => occupationCardTieNote(ordered, i, ctx) == null), "no false tie between the 233999 cards");
  });

  it("ET is capped one point below the top PE card actually displayed", () => {
    const pe = [card({ anzscoCode: "233999", title: "Mechatronics Engineer", displayedScore: 80, track: "professional_engineer" })];
    assert.equal(etScoreBelowTopPe(84.2, pe), 79);
    assert.equal(etScoreBelowTopPe(80, pe), 79);
    assert.equal(etScoreBelowTopPe(78.5, pe), 78.5);
    assert.equal(etScoreBelowTopPe(84.2, []), 84.2);
  });

  it("family row lookup matches code + title; code alone only when unique", () => {
    const rows = MECHATRONICS_FAMILY.occupations;
    assert.equal(familyRowFor(rows, "233999", "Mechatronics Engineer")?.adjustedConfidence, 90.2);
    assert.equal(familyRowFor(rows, "233999", AUTOMATION)?.adjustedConfidence, 80);
    assert.equal(familyRowFor(rows, "233999", "Some Other nec Engineer"), undefined);
    assert.equal(familyRowFor(rows, "2335 12", "Mechanical Engineer (renamed)")?.adjustedConfidence, 59);
  });
});

describe("formatPts", () => {
  it("formats penalty pts to 1 decimal without float garbage", () => {
    assert.equal(formatPts(-14.599999999999994), "-14.6");
    assert.equal(formatPts(5), "5");
    assert.equal(formatPts(10.2), "10.2");
  });
});

describe("preferredAssessmentViewingCode", () => {
  it("opens on User-selected, not the score-leader Electrical card", () => {
    assert.equal(
      preferredAssessmentViewingCode(["233311", "233914", "233411"], {
        prev: "233311",
        assessorSelectedCode: "233914",
        featuredCode: "233311",
      }),
      "233914",
    );
  });
});
