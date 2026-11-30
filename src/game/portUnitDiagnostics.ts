import type { TemplateResult } from "lit-html";
import type { CatalogRules } from "@verticopolis/engine/catalog/catalogTypes";
import type { FacilityKind } from "@verticopolis/engine/model/types";
import type { EnginePort, PortRecord } from "@verticopolis/engine/port/enginePort";
import type { RenderCatalog } from "@verticopolis/components/render/renderModel";
import {
  NO_PROBLEM_PARTS,
  joinProblemParts,
  problemParts,
  type GripeFacts,
  type ProblemParts,
  type RoomProblemFacts,
} from "@verticopolis/components/windows/problemLines";
import type { ServiceSections } from "@verticopolis/components/windows/serviceLines";
import { helpTopicLink } from "../ui/templates/helpTopicLink";

/**
 * A room card's problem lines: the engine's `unitFacts` record read into
 * named facts, worded by the components card kit (`windows/problemLines`),
 * with a Help link to the manual after each line it answers. The engine
 * decides every fact; nothing here inspects or simulates the tower.
 */

interface Layout {
  records: { unitFacts: string[] };
  kinds: string[];
  accessLines: string[];
  noRateLines: string[];
  bindings: string[];
  vacateReasons: string[];
}

/** The catalog rules the card's copy follows, read once per card. */
export type DiagnosticRules = () => Pick<CatalogRules, "quotesLobbyDistance" | "advisesFixes">;

/** A unit's card lines. `between` reads lines that sit after the lobby
 *  advice and above any gripe or notice (a recycling center's block), read
 *  after the unit's facts so the engine reads keep their order. */
export type PortUnitLines = (id: number, between?: () => readonly TemplateResult[]) => readonly TemplateResult[];

/** Reads room `id`'s `unitFacts` record into named facts, or undefined for a
 *  record that is short or names another room. */
export function createUnitFacts(
  port: Pick<EnginePort, "viewLayout" | "unitFacts">,
): (id: number) => RoomProblemFacts | undefined {
  const layout = JSON.parse(port.viewLayout()) as Layout;
  const slots = new Map(layout.records.unitFacts.map((name, i) => [name, i]));
  const at = (r: PortRecord, name: string): number => r[slots.get(name) ?? -1];
  const named = (values: readonly string[], code: number): string | null =>
    Number.isSafeInteger(code) && code >= 0 && code < values.length ? values[code] : null;
  const flag = (r: PortRecord, field: string): boolean => at(r, field) === 1;

  const gripe = (r: PortRecord, prefix: "gripe" | "leaseGripe"): GripeFacts | null => {
    if (!flag(r, prefix)) return null;
    const cause = named(layout.vacateReasons, at(r, `${prefix}Cause`));
    if (cause === null) return null;
    const shaftKind = named(layout.kinds, at(r, `${prefix}ShaftKind`)) as FacilityKind | null;
    const shaft = (name: string) => at(r, `${prefix}Shaft${name}`);
    const coverage = at(r, `${prefix}Coverage`);
    return {
      cause,
      binding: named(layout.bindings, at(r, `${prefix}Binding`)),
      elevatorHere: flag(r, `${prefix}ElevatorHere`),
      adjacent: flag(r, `${prefix}Adjacent`),
      club: flag(r, `${prefix}Club`),
      coverage: Number.isFinite(coverage) ? coverage : null,
      floorReachable: flag(r, `${prefix}FloorReachable`),
      roomyShaft: shaftKind
        ? {
            kind: shaftKind,
            bottom: shaft("Bottom"),
            top: shaft("Top"),
            cars: shaft("Cars"),
            maxCars: shaft("MaxCars"),
          }
        : null,
    };
  };

  return (id) => {
    const r = port.unitFacts(id);
    if (r.length < layout.records.unitFacts.length || at(r, "id") !== id) return undefined;
    const noticeReason = flag(r, "notice") ? named(layout.vacateReasons, at(r, "noticeReason")) : null;
    const amenity = named(layout.kinds, at(r, "amenity")) as FacilityKind | null;
    const lift = at(r, "amenityLift");
    return {
      access: named(layout.accessLines, at(r, "access")),
      noRate: named(layout.noRateLines, at(r, "noRate")),
      farWalk: flag(r, "farWalk"),
      lobby: flag(r, "lobby")
        ? {
            distance: at(r, "lobbyDistance"),
            sinking: flag(r, "sinking"),
            slotFloor: flag(r, "slot") ? at(r, "slotFloor") : null,
            onSlot: flag(r, "onSlot"),
            needsSupport: flag(r, "needsSupport"),
            clearFirst: flag(r, "clearFirst"),
          }
        : null,
      gripe: gripe(r, "gripe"),
      wontLease: flag(r, "wontLease") ? { carry: at(r, "carry"), gripe: gripe(r, "leaseGripe") } : null,
      notice:
        noticeReason === null
          ? null
          : {
              reason: noticeReason,
              minutesLeft: at(r, "minutesLeft"),
              satisfaction: at(r, "noticeSatisfaction"),
              keepAt: at(r, "keepAt"),
            },
      amenity: amenity && lift > 0 ? { kind: amenity, lift } : null,
    };
  };
}

/** The room card's lines in their kept halves (`ProblemParts`); a room the
 *  engine sent no facts about has none. `service` reads a room's service
 *  sections, and `catalog` names the elevator and amenity a line mentions. */
export function createPortUnitParts(
  port: Pick<EnginePort, "viewLayout" | "unitFacts">,
  rules: DiagnosticRules,
  catalog: () => RenderCatalog,
  service?: (id: number) => ServiceSections | null,
): (id: number) => ProblemParts {
  const factsOf = createUnitFacts(port);
  const help = (topic: Parameters<typeof helpTopicLink>[0]) => helpTopicLink(topic, "inspector");
  return (id) => {
    const facts = factsOf(id);
    if (!facts) return NO_PROBLEM_PARTS;
    // Classic names each problem's cause only; Modern adds the fix.
    const modeRules = rules();
    return problemParts(facts, service?.(id) ?? null, {
      advises: modeRules.advisesFixes,
      quotesDistance: modeRules.quotesLobbyDistance,
      catalog: catalog(),
      help,
    });
  };
}

/** `createPortUnitParts` joined into the card's lines, with `between` in its
 *  place. */
export function createPortUnitDiagnostics(
  port: Pick<EnginePort, "viewLayout" | "unitFacts">,
  rules: DiagnosticRules,
  catalog: () => RenderCatalog,
  service?: (id: number) => ServiceSections | null,
): PortUnitLines {
  const parts = createPortUnitParts(port, rules, catalog, service);
  return (id, between) => joinProblemParts(parts(id), between);
}
