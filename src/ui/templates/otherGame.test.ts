import { describe, it, expect } from "vitest";
import { otherGameTemplate } from "./otherGame";
import { renderToFragment } from "../testing/litTestUtils";

describe("otherGameTemplate", () => {
  it("puts Close first and the store link last, in the page's order, and starts on Close", () => {
    const view = otherGameTemplate("https://example.test/store", "https://example.test/trailer");
    const row = [...renderToFragment(view.body).querySelectorAll(".modal-footer .btn")];
    expect(row.map((b) => b.getAttribute("data-act"))).toEqual(["close", "trailer", "store"]);
    expect(row[0]!.hasAttribute("autofocus")).toBe(true);
  });
});
