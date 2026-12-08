import type { TemplateResult } from "lit-html";
import {
  roomEditorTemplate,
  type RoomCinema,
  type RoomEditAction,
  type RoomPrice,
} from "@verticopolis/components/windows/roomEditor";
import { isOperational } from "@verticopolis/engine/model/unitState";
import { isHotelKind } from "@verticopolis/components/presentation/viewKinds";
import {
  catalogFilmRebook,
  catalogTicketPrice,
  filmEditAction,
  filmPolicyEditAction,
  catalogHouseholdPrice,
  rungFor,
  type Catalog,
  type CatalogCalendar,
  type CatalogRentCadence,
} from "@verticopolis/engine/catalog/catalogTypes";
import { catalogFacility } from "@verticopolis/components/render/catalogIndex";
import type { ScreenDetail, UnitDetail } from "@verticopolis/engine/port/panels";
import { catalogCalendar, priceOptionsFor, rentPerCollection } from "../catalogPricing";
import type { CalendarKind } from "@verticopolis/engine/model/engineTypes";
import { hasAccessDiagnostic } from "../../game/cardLines";
import { groupDigits } from "@verticopolis/components/windows/format";

/**
 * The unit editor card: the components' room card (`windows/roomEditor`), with
 * the lines this game's catalog prices worded here (the price line and its
 * control, a theater's films and ticket price) and every button offered. It
 * is rendered every pump: lit patches only what changed, so the buttons and
 * the rename input keep their elements across refreshes. Each button hands
 * its action to `opts.act`; the `data-edit` and `data-field` attributes are
 * markers that tests and tooling read.
 *
 * The phone's card folds in the problem lines (`diag`), the engine's facts
 * worded by the components' `windows/problemLines`, shared with the desktop
 * inspector card. The caller builds them on phones only.
 */

/** Every button the room's card can carry: the web game offers them all. */
const ROOM_OFFERS: ReadonlySet<RoomEditAction> = new Set<RoomEditAction>([
  "rename",
  "price",
  "batchKind",
  "ticketPrice",
  "changeVariety",
  "sell",
]);

/** A theater's screens, the first from its own fields: none off a cinema,
 *  and a second only where it runs two (#1950). */
function cinemaScreens(u: UnitDetail): ScreenDetail[] {
  if (u.kind !== "cinema") return [];
  const first: ScreenDetail = { filmPolicy: u.filmPolicy, filmDays: u.filmDays ?? 0, filmTier: u.filmTier ?? "new" };
  return u.screen2 ? [first, u.screen2] : [first];
}

/** Modern's real-world calendar pays lease rent each month, not each quarter (#2255). */
function leaseLandsMonthly(calendar: CatalogCalendar): boolean {
  return calendar.leasePeriodDays !== calendar.quarterDays;
}

/** A quarterly or monthly rent as one collection pays it on the tower's
 *  calendar (#2107). Where the calendar scales the rent (Modern), the card
 *  leads with what lands each collection and names the rate the price
 *  controls set, so a $10,000 office reads "$333" on the canon calendar's
 *  3-day quarter and "$3,333" on the real-world calendar's 30-day month
 *  (#2255), rather than a figure it never pays. */
function rentLine(cadence: CatalogRentCadence, price: number, calendar: CatalogCalendar): string {
  const paid = rentPerCollection(cadence, price, calendar);
  if (paid === price) return `$${groupDigits(price)}`;
  const leaseUnit = leaseLandsMonthly(calendar) ? "month" : "quarter";
  const period =
    cadence === "quarterly"
      ? `${calendar.leasePeriodDays}-day ${leaseUnit}`
      : `${calendar.maintenancePeriodDays}-day month`;
  return `$${groupDigits(paid)} (the $${groupDigits(price)} rate scaled to a ${period})`;
}

/** What the unit editor card takes besides the unit, the catalog and the hour. */
export interface UnitEditorOptions {
  /** Runs a button's action (its `data-edit`), or the rung picker's
   *  (`rung`) when its choice changes. */
  act(action: string): void;
  /** The title bar's ✕. */
  close(): void;
  /** A phone's card, which folds in the problem lines (`diag`). */
  readonly mobile?: boolean;
  readonly diag?: readonly TemplateResult[];
  /** The calendar the tower chose (the view header's `modernCalendar`); left
   *  out, the mode's default calendar. */
  readonly calendar?: CalendarKind;
}

/** What the room charges and the control that changes it. A sold condo's
 *  price is what it fetched (scaled by its household) and is locked: the
 *  ladder shows its picker off, the band shows no control. */
function roomPrice(u: UnitDetail, catalog: Catalog, calendar: CalendarKind | undefined): RoomPrice | null {
  const rcfg = catalogFacility(catalog, u.kind).rent;
  if (!rcfg) return null;
  let label = "Quarterly rent";
  if (u.kind === "condo") label = "Sale price";
  else if (isHotelKind(u.kind)) label = "Room rate";
  else if (rcfg.cadence === "maintenancePeriod" || leaseLandsMonthly(catalogCalendar(catalog, calendar)))
    label = "Monthly rent";
  let value = "No Rate";
  if (!u.noRate && u.kind === "condo") value = `$${groupDigits(catalogHouseholdPrice(catalog, u.price, u.residents))}`;
  else if (!u.noRate && isHotelKind(u.kind)) value = `$${groupDigits(u.price)}/night`;
  else if (!u.noRate) value = rentLine(rcfg.cadence, u.price, catalogCalendar(catalog, calendar));
  const locked = u.kind === "condo" && u.everOccupied;
  const shape = priceOptionsFor(catalog, u.kind);
  if (shape?.shape === "ladder") {
    let ariaLabel = "Rent level";
    if (u.kind === "condo") ariaLabel = "Sale price level";
    else if (isHotelKind(u.kind)) ariaLabel = "Room rate level";
    const current = u.noRate ? "noRate" : rungFor(shape.rungs, u.price).level;
    return { label, value, control: { shape: "ladder", rungs: shape.rungs, current, ariaLabel, locked } };
  }
  if (locked) return { label, value, control: null };
  return { label, value, control: { shape: "band", noun: u.kind === "condo" ? "price" : "rent" } };
}

/** A theater's rows and buttons: a film on each screen, the films to book on
 *  an open theater, the film each screen books again where the mode rebooks,
 *  and the ticket price where it has one. A Modern theater runs two screens,
 *  each named. */
function roomCinema(u: UnitDetail, catalog: Catalog): RoomCinema | null {
  if (u.kind !== "cinema") return null;
  const { films } = catalog.economy;
  const filmLabel = (tier: string | null) => films.find((film) => film.key === tier)?.label ?? "—";
  const screens = cinemaScreens(u);
  const named = screens.length > 1;
  const facts: { label: string; value: string | number; field: string }[] = [];
  if (isOperational(u)) {
    if (named) {
      screens.forEach((screen, i) => {
        const days = screen.filmDays === 1 ? "1 day" : `${screen.filmDays} days`;
        facts.push({
          label: `Screen ${i + 1}`,
          value: `${filmLabel(screen.filmTier)}, ${days}`,
          field: i === 0 ? "showing" : `showing${i + 1}`,
        });
      });
    } else {
      facts.push({ label: "Now showing", value: filmLabel(u.filmTier), field: "showing" });
      facts.push({ label: "Days showing", value: u.filmDays ?? 0, field: "filmDays" });
    }
  }
  const ticket = catalogTicketPrice(catalog, u.ticketPrice);
  return {
    facts,
    screens: screens.map((screen, i) => {
      const rebook = catalogFilmRebook(catalog, screen.filmPolicy);
      const what = named ? `Screen ${i + 1} auto-rebook` : "Auto-rebook";
      return {
        heading: named ? `Book a film on screen ${i + 1}` : null,
        films: isOperational(u)
          ? films.map((film) => ({
              action: filmEditAction(film.key, i),
              label: `${film.label} ($${groupDigits(film.price)})`,
            }))
          : [],
        rebook: rebook
          ? {
              action: filmPolicyEditAction(i),
              label: `${what}: ${rebook.film === null ? "Off" : filmLabel(rebook.film)} ▸`,
            }
          : null,
      };
    }),
    ticket: ticket ? { action: "ticketPrice", label: `Ticket price: ${ticket.label} ▸` } : null,
  };
}

/** The unit editor card. */
export function unitEditorTemplate(
  u: UnitDetail,
  catalog: Catalog,
  hour: number,
  opts: UnitEditorOptions,
): TemplateResult {
  return roomEditorTemplate(u, catalog, {
    offers: ROOM_OFFERS,
    hour,
    price: roomPrice(u, catalog, opts.calendar),
    cinema: roomCinema(u, catalog),
    resale: catalogFacility(catalog, u.kind).resaleRefund,
    accessLine: hasAccessDiagnostic(catalog, u),
    mobile: opts.mobile,
    diag: opts.diag,
    act: (action) => opts.act(action),
    close: () => opts.close(),
  });
}
