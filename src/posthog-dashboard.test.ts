import { describe, expect, it } from "vitest";
import {
  planAdditions,
  runSteps,
  bottomRow,
  buildInsights,
  THIS_GAME_SQL,
  THIS_GAME_GROUP,
  THIS_GAME_SUFFIX,
  SESSION_LENGTHS_VIEW,
  THIS_GAME_SESSION_LENGTHS_VIEW,
  thisGameTwin,
  withoutTestVisits,
  searchKindOf,
  AI_HOST_MATCH,
  SEARCH_HOST_MATCH,
  SEARCH_KIND,
  FROM_SEARCH,
} from "../scripts/posthog-dashboard.mjs";

const tile = (name: string, sm?: { x: number; y: number; w: number; h: number }, extra: object = {}) => ({
  insight: { name },
  layouts: sm ? { sm } : {},
  ...extra,
});

describe("posthog-dashboard planAdditions (add-only sync)", () => {
  it("adds only the missing overview tiles, full width below the lowest tile, and leaves the rest alone", () => {
    const specs = [
      { name: "Kept as the owner made it", overview: true, query: null },
      { name: "New table", overview: true, query: null },
      { name: "Not for the overview", query: null },
    ];
    const tiles = [
      tile("Kept as the owner made it", { x: 0, y: 0, w: 6, h: 4 }),
      tile("Another of his", { x: 6, y: 4, w: 6, h: 3 }),
    ];
    const plan = planAdditions(specs, tiles, new Set());
    expect(plan.onDashboard).toEqual(["Kept as the owner made it"]);
    expect(plan.elsewhere).toEqual([]);
    expect(plan.add.map((a) => a.spec.name)).toEqual(["New table"]);
    expect(plan.add[0].layout).toEqual({ x: 0, y: 7, w: 12, h: 5 });
  });

  it("skips a tile whose name an insight elsewhere in the project already uses, so nothing is rewritten or doubled", () => {
    const plan = planAdditions(
      [{ name: "Used elsewhere", overview: true, query: null }],
      [],
      new Set(["Used elsewhere"]),
    );
    expect(plan.add).toEqual([]);
    expect(plan.elsewhere).toEqual(["Used elsewhere"]);
  });

  it("stacks several new tiles one under another, using a spec's own height", () => {
    const specs = [
      { name: "First", overview: true, height: 6, query: null },
      { name: "Second", overview: true, query: null },
    ];
    const plan = planAdditions(specs, [tile("His", { x: 0, y: 0, w: 12, h: 2 })], new Set());
    expect(plan.add.map((a) => a.layout)).toEqual([
      { x: 0, y: 2, w: 12, h: 6 },
      { x: 0, y: 8, w: 12, h: 5 },
    ]);
  });

  it("reads the bottom from laid-out, live tiles only", () => {
    const tiles = [
      tile("Placed", { x: 0, y: 10, w: 12, h: 4 }),
      tile("No box yet"),
      tile("Deleted", { x: 0, y: 40, w: 12, h: 4 }, { deleted: true }),
    ];
    expect(bottomRow(tiles)).toBe(14);
    expect(bottomRow([])).toBe(0);
  });

  it("never adds a tile an earlier run added, even after the owner renames it", () => {
    const specs = [
      {
        name: "Session FPS by tower size and speed",
        overview: true,
        shortId: "CvqJXbSp",
        query: null,
      },
    ];
    const renamed = [
      tile("FPS by tower size (renamed by the owner)", {
        x: 0,
        y: 0,
        w: 12,
        h: 5,
      }),
    ];
    const plan = planAdditions(specs, renamed, new Set());
    expect(plan.add).toEqual([]);
    expect(plan.added).toEqual(["Session FPS by tower size and speed"]);
  });

  it("offers only the tiles marked for the overview from the real spec list, never the full set", () => {
    const all = buildInsights({ newGame: 1 });
    const overview = all.filter((s) => s.overview);
    expect(overview.length).toBeLessThan(all.length);
    const fresh = overview.map((s) => ({ ...s, shortId: undefined }));
    const plan = planAdditions([...all.filter((s) => !s.overview), ...fresh], [], new Set());
    expect(plan.add.map((a) => a.spec.name)).toEqual(overview.map((s) => s.name));
    expect(plan.add.map((a) => a.spec.name)).toContain("Session FPS by tower size and speed");
    expect(plan.add.map((a) => a.spec.name)).toContain("Engine cost per game hour by version, tower size and speed");
  });

  it("adds only the per-tower funnel and sky bridge looks for the real spec list today, because the other overview tiles carry the short id of the insight a run made", () => {
    const plan = planAdditions(buildInsights({ newGame: 1 }), [], new Set());
    expect(plan.add.map((a) => a.spec.name)).toEqual([
      "First-tower funnel per tower (24h)",
      "Sky bridge looks (Modern)",
    ]);
    expect(plan.added).toEqual([
      "Visits from search and AI assistants",
      "Search and AI visits that founded a tower",
      "Active devices, weekly (visit note)",
      "First-week return curve (devices)",
      "Session FPS by tower size and speed",
      "Engine cost per game hour by version, tower size and speed",
      ...BORN_THIS_GAME,
      "Visits from gumlark.com and BlipIt links, and towers started",
      ...TWINS.map(([, twin]) => twin),
    ]);
  });

  it("lets --update-view rewrite the view on a run with no tile to add, and writes no tile or action then", () => {
    const recorded = buildInsights({ newGame: 1 }).filter((s) => !s.overview || s.shortId);
    const plan = planAdditions(recorded, [], new Set());
    expect(plan.add).toEqual([]);
    expect(runSteps(plan, true)).toEqual({
      tiles: false,
      action: false,
      view: true,
    });
    expect(runSteps(plan, false)).toEqual({
      tiles: false,
      action: false,
      view: false,
    });
  });

  it("checks the action and the view whenever there is a tile to add", () => {
    const plan = planAdditions([{ name: "New table", overview: true, query: null }], [], new Set());
    expect(runSteps(plan, false)).toEqual({
      tiles: true,
      action: true,
      view: true,
    });
  });
});

/** Each filtered twin, by the name of the tile it copies and its own name. */
const TWINS: [string, string][] = [
  "Boots, sessions & new games over time",
  "Boots (30d)",
  "Distinct play sessions (30d)",
  "Session length percentiles (seconds)",
  "Sessions ended (30d)",
  "Session FPS percentiles (median & 5th-percentile low)",
  "First-tower funnel (new game → first build → 2★)",
].map((name) => [name, `${name} (this game only)`]);

/** Tiles written for this game alone from the start, so they carry the clause without a twin. */
const BORN_THIS_GAME = [
  "Visits by source and how many reached real play (this game only)",
  "Release health by version (this game only)",
  "Getting Started checklist: where first-time players stop (this game only)",
];

const PRODUCTION = { key: "environment", operator: "exact", type: "event", value: ["production"] };
const NOT_A_TEST = { key: "is_test", operator: "is_not", type: "event", value: ["true"] };
const NOT_A_TEST_SQL = "coalesce(toString(properties.is_test), '') != 'true'";

type Source = { kind: string; properties?: unknown; query?: string };
const sourceOf = (spec: { query: unknown }): Source => (spec.query as { source: Source }).source;

describe("posthog-dashboard this-game-only twins", () => {
  const specs = buildInsights({ newGame: 1 });
  const byName = new Map(specs.map((s) => [s.name, s]));
  const twinNames = new Set(TWINS.map(([, twin]) => twin));

  it("keeps a row when game is unset or verticopolis, in the HogQL clause and the property group alike", () => {
    expect(THIS_GAME_SUFFIX).toBe(" (this game only)");
    expect(THIS_GAME_SQL).toBe("(properties.game IS NULL OR properties.game = 'verticopolis')");
    expect(THIS_GAME_GROUP).toEqual({
      type: "OR",
      values: [
        { key: "game", operator: "is_not_set", type: "event" },
        { key: "game", operator: "exact", type: "event", value: ["verticopolis"] },
      ],
    });
  });

  it.each(TWINS)("adds %s as a new overview tile with the filter, and leaves the original without it", (name, twin) => {
    const original = byName.get(name);
    const copy = byName.get(twin);
    expect(original, `the original tile "${name}"`).toBeDefined();
    expect(copy, `the twin "${twin}"`).toBeDefined();
    expect(copy!.overview).toBe(true);
    // Each twin is on the dashboard now, so its short id is recorded and a run never adds it again.
    expect(copy!.shortId).toMatch(/^[A-Za-z0-9]{8}$/);

    const theirs = sourceOf(original!);
    const ours = sourceOf(copy!);
    expect(ours.kind).toBe(theirs.kind);
    if (ours.kind === "HogQLQuery") {
      expect(theirs.query).toContain("FROM session_lengths\n");
      expect(ours.query).toBe(theirs.query!.replace("FROM session_lengths\n", "FROM session_lengths_this_game\n"));
    } else {
      // The original keeps its flat, ANDed production and test-visit filters; the
      // twin was made from the production filter alone and got the test-visit one after.
      expect(theirs.properties).toEqual([PRODUCTION, NOT_A_TEST]);
      expect(ours.properties).toEqual({
        type: "AND",
        values: [{ type: "AND", values: [PRODUCTION] }, THIS_GAME_GROUP, { type: "AND", values: [NOT_A_TEST] }],
      });
      // Everything but the filter matches the original.
      expect({ ...ours, properties: null }).toEqual({ ...theirs, properties: null });
    }
  });

  it("never adds a twin again once its short id is recorded", () => {
    const twin = thisGameTwin(byName.get("Boots (30d)")!, "abc12345");
    expect(twin.shortId).toBe("abc12345");
    const plan = planAdditions([twin], [], new Set());
    expect(plan.add).toEqual([]);
    expect(plan.added).toEqual(["Boots (30d) (this game only)"]);
  });

  it("refuses to twin a tile it cannot filter", () => {
    expect(() => thisGameTwin({ name: "No source", query: null })).toThrow(/no source/);
    expect(() =>
      thisGameTwin({ name: "Raw SQL", query: { source: { kind: "HogQLQuery", query: "SELECT 1 FROM events" } } }),
    ).toThrow(/session_lengths exactly once/);
  });

  it("puts the clause on each tile written for this game alone", () => {
    for (const name of BORN_THIS_GAME) {
      const spec = byName.get(name)!;
      expect(spec.shortId, name).toMatch(/^\w{8}$/);
      expect(sourceOf(spec).query, name).toContain(THIS_GAME_SQL);
    }
  });

  it("puts the filter on no tile but the twins", () => {
    for (const spec of specs) {
      if (twinNames.has(spec.name) || BORN_THIS_GAME.includes(spec.name)) continue;
      const json = JSON.stringify(spec.query);
      expect(json, spec.name).not.toContain('"key":"game"');
      expect(json, spec.name).not.toContain("properties.game");
      expect(json, spec.name).not.toContain("session_lengths_this_game");
    }
  });

  it("builds the filtered view from the session_lengths view's SQL plus the clause, and leaves that view as it was", () => {
    expect(SESSION_LENGTHS_VIEW.name).toBe("session_lengths");
    expect(THIS_GAME_SESSION_LENGTHS_VIEW.name).toBe("session_lengths_this_game");
    expect(SESSION_LENGTHS_VIEW.query).not.toContain("properties.game");
    const clause = `      AND ${THIS_GAME_SQL}\n`;
    expect(THIS_GAME_SESSION_LENGTHS_VIEW.query).toContain(
      `      AND properties.environment = 'production'\n${clause}`,
    );
    expect(THIS_GAME_SESSION_LENGTHS_VIEW.query.replace(clause, "")).toBe(SESSION_LENGTHS_VIEW.query);
  });
});

describe("posthog-dashboard test visits", () => {
  const specs = buildInsights({ newGame: 1 });
  /** A production clause with no test-visit clause right after it. */
  const unfiltered =
    /properties\.environment = 'production'(?!\s+AND coalesce\(toString\(properties\.is_test\), ''\) != 'true')/;

  it("leaves test visits out of every tile, after its production filter", () => {
    for (const spec of specs) {
      const source = sourceOf(spec);
      if (source.kind === "HogQLQuery") {
        const sql = source.query!;
        // A tile that reads a session-length view gets the clause from the view.
        if (/FROM session_lengths/.test(sql)) continue;
        expect(sql, spec.name).toContain(NOT_A_TEST_SQL);
        // A tile written with the clause already may leave a helper subquery
        // unfiltered; every other tile has it after each production clause.
        if (!BORN_THIS_GAME.includes(spec.name)) expect(sql, spec.name).not.toMatch(unfiltered);
      } else if (Array.isArray(source.properties)) {
        expect(source.properties[source.properties.length - 1], spec.name).toEqual(NOT_A_TEST);
      } else {
        const { values } = source.properties as { values: unknown[] };
        expect(values[values.length - 1], spec.name).toEqual({
          type: "AND",
          values: [NOT_A_TEST],
        });
      }
    }
  });

  it("puts the clause in both session-length views, so the tiles that read them need none", () => {
    expect(SESSION_LENGTHS_VIEW.query).toContain(
      `      AND properties.environment = 'production'\n      AND ${NOT_A_TEST_SQL}\n`,
    );
    expect(THIS_GAME_SESSION_LENGTHS_VIEW.query).toContain(
      `      AND properties.environment = 'production'\n      AND ${THIS_GAME_SQL}\n      AND ${NOT_A_TEST_SQL}\n`,
    );
    const readsView = specs.filter((s) => /FROM session_lengths/.test(sourceOf(s).query ?? ""));
    expect(readsView.length).toBeGreaterThan(0);
    for (const spec of readsView) expect(sourceOf(spec).query, spec.name).not.toContain("is_test");
  });

  it("adds the clause after each production clause, on its own line when the clause has one", () => {
    const sql = [
      "SELECT count() FROM events",
      "WHERE event = 'boot'",
      "  AND properties.environment = 'production'",
      "  AND distinct_id IN (SELECT distinct_id FROM events WHERE properties.environment = 'production')",
    ].join("\n");
    const spec = withoutTestVisits({ name: "SQL", query: { source: { kind: "HogQLQuery", query: sql } } });
    expect(sourceOf(spec).query).toBe(
      [
        "SELECT count() FROM events",
        "WHERE event = 'boot'",
        "  AND properties.environment = 'production'",
        `  AND ${NOT_A_TEST_SQL}`,
        `  AND distinct_id IN (SELECT distinct_id FROM events WHERE properties.environment = 'production' AND ${NOT_A_TEST_SQL})`,
      ].join("\n"),
    );
  });

  it("adds the filter after a flat filter list or as its own group, without changing the spec it was given", () => {
    const flat = { name: "Flat", query: { source: { kind: "TrendsQuery", properties: [PRODUCTION] } } };
    expect(sourceOf(withoutTestVisits(flat)).properties).toEqual([PRODUCTION, NOT_A_TEST]);
    expect(flat.query.source.properties).toEqual([PRODUCTION]);
    const group = { type: "AND", values: [{ type: "AND", values: [PRODUCTION] }, THIS_GAME_GROUP] };
    const grouped = { name: "Grouped", query: { source: { kind: "FunnelsQuery", properties: group } } };
    expect(sourceOf(withoutTestVisits(grouped)).properties).toEqual({
      type: "AND",
      values: [...group.values, { type: "AND", values: [NOT_A_TEST] }],
    });
  });

  it("leaves a tile that already filters test visits as it is", () => {
    const sql = `SELECT 1 FROM events WHERE properties.environment = 'production' AND ${NOT_A_TEST_SQL}`;
    const spec = { name: "Done", query: { source: { kind: "HogQLQuery", query: sql } } };
    expect(withoutTestVisits(spec)).toBe(spec);
  });

  it("refuses a tile it cannot filter", () => {
    expect(() =>
      withoutTestVisits({ name: "Raw SQL", query: { source: { kind: "HogQLQuery", query: "SELECT 1 FROM events" } } }),
    ).toThrow(/no production clause/);
    expect(() => withoutTestVisits({ name: "No source", query: null })).toThrow(/no source/);
  });
});

describe("posthog-dashboard search tiles", () => {
  it("counts only search front ends and AI assistants, so mail, documents, groups and blogs on the same domains stay referrals", () => {
    const kinds = Object.fromEntries(
      [
        "www.google.com",
        "google.co.uk",
        "www.bing.com",
        "cn.bing.com",
        "duckduckgo.com",
        "html.duckduckgo.com",
        "search.yahoo.com",
        "uk.search.yahoo.com",
        "search.naver.com",
        "m.search.naver.com",
        "m.baidu.com",
        "yandex.ru",
        "chatgpt.com",
        "gemini.google.com",
        "perplexity.ai",
        "mail.google.com",
        "docs.google.com",
        "sites.google.com",
        "groups.google.com",
        "news.google.com",
        "mail.yahoo.com",
        "blog.naver.com",
        "cafe.naver.com",
        "notgoogle.com",
        "help.verticopolis.com",
        "$direct",
      ].map((host) => [host, searchKindOf(host)]),
    );
    expect(kinds).toEqual({
      "www.google.com": "Search engine",
      "google.co.uk": "Search engine",
      "www.bing.com": "Search engine",
      "cn.bing.com": "Search engine",
      "duckduckgo.com": "Search engine",
      "html.duckduckgo.com": "Search engine",
      "search.yahoo.com": "Search engine",
      "uk.search.yahoo.com": "Search engine",
      "search.naver.com": "Search engine",
      "m.search.naver.com": "Search engine",
      "m.baidu.com": "Search engine",
      "yandex.ru": "Search engine",
      "chatgpt.com": "AI assistant",
      "gemini.google.com": "AI assistant",
      "perplexity.ai": "AI assistant",
      "mail.google.com": null,
      "docs.google.com": null,
      "sites.google.com": null,
      "groups.google.com": null,
      "news.google.com": null,
      "mail.yahoo.com": null,
      "blog.naver.com": null,
      "cafe.naver.com": null,
      "notgoogle.com": null,
      "help.verticopolis.com": null,
      $direct: null,
    });
  });

  it("sorts the visits tile's AI assistants before Search with the same anchored patterns", () => {
    const tile = buildInsights({ newGame: 1 }).find((s) => s.name.startsWith("Visits by source"))!;
    const query = (tile.query as { source: { query: string } }).source.query;
    expect(SEARCH_KIND).toBe(`multiIf(${AI_HOST_MATCH}, 'AI assistant', 'Search engine')`);
    expect(SEARCH_HOST_MATCH).toContain(String.raw`^((www\\.)?google\\.[a-z.]+|`);
    const ai = query.indexOf(`${AI_HOST_MATCH}, 'AI assistants',`);
    const search = query.indexOf(`${SEARCH_HOST_MATCH}, 'Search',`);
    expect(ai).toBeGreaterThan(-1);
    expect(search).toBeGreaterThan(ai);
    expect(query.match(/'Search'/g)).toHaveLength(1);
  });

  it("puts the same anchored patterns in both tiles' HogQL, with each backslash doubled for the string literal", () => {
    expect(FROM_SEARCH).toMatch(/^match\(ref, '\^\(/);
    expect(FROM_SEARCH).toContain(String.raw`(www\\.)?google\\.[a-z.]+`);
    expect(SEARCH_KIND).toContain(String.raw`gemini\\.google\\.com`);
    const tiles = buildInsights({ newGame: 1 }).filter((s) =>
      ["Visits from search and AI assistants", "Search and AI visits that founded a tower"].includes(s.name),
    );
    expect(tiles).toHaveLength(2);
    for (const tile of tiles) {
      const query = (tile.query as { source: { query: string } }).source.query;
      expect(query).toContain(`WHERE ${FROM_SEARCH}`);
      expect(query).toContain(SEARCH_KIND);
    }
  });
});
