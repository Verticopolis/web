import { describe, expect, it } from "vitest";
import { BASEBALL_GAME_URL, OTHER_GAME_TRAILER_URL, OTHER_GAME_URL } from "./otherGameLink";
import { SPONSOR_URL, STUDIO_URL } from "./splashTemplate";

/** The query a link carries, as name and value pairs in order. */
const query = (url: string): [string, string][] => [...new URL(url).searchParams.entries()];

describe("links to our other sites", () => {
  it("the studio and the baseball game links say they came from Verticopolis, with nothing else", () => {
    expect(new URL(STUDIO_URL).host).toBe("gumlark.com");
    expect(new URL(BASEBALL_GAME_URL).host).toBe("blipit.net");
    for (const url of [STUDIO_URL, BASEBALL_GAME_URL])
      expect(query(url), url).toEqual([["utm_source", "verticopolis"]]);
  });

  it("the store, trailer and Sponsor links carry no tag", () => {
    expect(query(OTHER_GAME_URL)).toEqual([]);
    expect(query(SPONSOR_URL)).toEqual([]);
    expect([...new URL(OTHER_GAME_TRAILER_URL).searchParams.keys()]).toEqual(["v"]);
  });
});
