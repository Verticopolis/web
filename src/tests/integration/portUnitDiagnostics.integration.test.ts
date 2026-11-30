import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { EnginePort } from "@verticopolis/engine/port/enginePort";
import { hasWasmPackage, wasm } from "../conformance/wasmEngine";
import { createPortUnitDiagnostics } from "../../game/portUnitDiagnostics";
import { readCatalog } from "@verticopolis/engine/binding/catalog";
import { CONFORMANCE_ROOT } from "../packagePaths";
import { renderToFragment } from "../../ui/testing/litTestUtils";

/**
 * The inspector's unit diagnostics, rendered by the production adapter from
 * the Rust engine's facts on a real saved tower (moved from the retired
 * `tsEngine.golden.integration.test.ts`, #1875). No synthetic facts: the save
 * holds unhappy tenants, and one of them must reach a player-visible gripe.
 */

type RustEngine = EnginePort & { free(): void };
const FIXTURES = resolve(CONFORMANCE_ROOT, "fixtures");

const freed: RustEngine[] = [];
afterEach(() => {
  for (const e of freed.splice(0)) e.free();
});

describe.skipIf(!hasWasmPackage())("the unit diagnostics adapter on the Rust engine", () => {
  it("renders a real low-satisfaction grievance from a saved tower", () => {
    const rust = wasm().Engine.newGame(1, "modern") as unknown as RustEngine;
    freed.push(rust);
    const saved = readFileSync(resolve(FIXTURES, "split-tower-4.vctower"), "utf8");
    expect(rust.loadVctower(saved)[0]).toBe(1);
    const catalog = readCatalog(wasm(), "modern");
    const diagnostic = createPortUnitDiagnostics(
      rust,
      () => catalog.rules,
      () => catalog,
    );
    const ids = (JSON.parse(rust.serialize()) as { units: { id: number }[] }).units.map((u) => u.id);
    const gripes = ids
      .map((id) =>
        diagnostic(id)
          .map((line) => (renderToFragment(line).textContent ?? "").trim())
          .join("\n"),
      )
      .filter((text) => text.includes("Main gripe:"));
    expect(gripes.length, "a real Rust save must reach a player-visible Main gripe").toBeGreaterThan(0);
    for (const text of gripes)
      expect(text).toMatch(/Main gripe: (a noisy|a nightclub|crowded|overcrowded|the rent|too few|shops)/);
  });

  it("names the amenity helping a room on a real saved tower, by the catalog's name (#1980)", () => {
    const rust = wasm().Engine.newGame(1, "modern") as unknown as RustEngine;
    freed.push(rust);
    const saved = readFileSync(resolve(FIXTURES, "split-tower-4.vctower"), "utf8");
    expect(rust.loadVctower(saved)[0]).toBe(1);
    const catalog = JSON.parse(wasm().catalog!("modern")) as {
      facilities: { key: string; name: string; halo: unknown }[];
    };
    const modern = readCatalog(wasm(), "modern");
    const diagnostic = createPortUnitDiagnostics(
      rust,
      () => modern.rules,
      () => modern,
    );
    const ids = (JSON.parse(rust.serialize()) as { units: { id: number }[] }).units.map((u) => u.id);
    const helped = ids
      .flatMap((id) => diagnostic(id).map((line) => (renderToFragment(line).textContent ?? "").trim()))
      .filter((text) => text.includes("Helped by a nearby"));
    const lifts = catalog.facilities
      .filter((f) => (f.halo as { effect?: string } | null)?.effect === "lift")
      .map((f) => f.name.toLowerCase());
    expect(helped.length, "split-tower-4's homes and hotels sit near its amenities").toBeGreaterThan(0);
    for (const text of helped)
      expect(
        lifts.some((name) => text.includes(`Helped by a nearby ${name}:`)),
        text,
      ).toBe(true);
  });
});
