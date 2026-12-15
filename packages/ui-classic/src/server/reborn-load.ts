// Runs a Reborn `load` or endpoint handler for a classic route. The classic route sits at the
// same path inside the `(classic)` group, so its event has the same params and URL; only the
// route id differs, and Reborn code that reads it sees Reborn's id.
import { toRebornRouteId } from "../paths";

type ClassicRouteEvent = { readonly route: { readonly id: string | null } };

const passThrough = <Event extends object>(
  target: Event,
  property: string | symbol,
  receiver: unknown
): unknown => {
  const value: unknown = Reflect.get(target, property, receiver);
  return typeof value === "function" ? value.bind(target) : value;
};

/**
 * The classic event as Reborn code expects it: the same object, so `params`, `url`, `cookies`,
 * `locals`, `request`, `fetch`, `setHeaders`, `parent`, `depends` and the dependency tracking of
 * `url` and `params` are the classic event's own, with `route.id` read as the Reborn route's id.
 * `parent()` returns the classic layouts' data, not Reborn's.
 */
export const toRebornEvent = <Event extends ClassicRouteEvent>(event: Event): Event =>
  new Proxy(event, {
    get(target, property, receiver) {
      if (property === "route") return { id: toRebornRouteId(target.route.id) };
      return passThrough(target, property, receiver);
    }
  });

/**
 * Calls Reborn's `load` with `toRebornEvent(event)` and returns what it returns. The data type is
 * the caller's assertion, not checked against the load: a load declared as `PageServerLoad` has
 * only the generic output shape as its type outside Reborn's project, so the caller names
 * Reborn's generated `PageServerData`:
 *
 * ```ts
 * import { load as rebornLoad } from "#reborn-routes/card/[region]/[id]/+page.server.js";
 * import type { PageServerData as RebornData } from "#reborn-types/card/[region]/[id]/$types.js";
 * const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
 * ```
 *
 * The event is not checked against the load's either. The classic route must have the same
 * params, and a load that calls `parent()` gets the classic layouts' data; a mismatch shows only
 * when the load runs.
 */
export const callRebornLoad = async <Data>(
  load: (event: never) => unknown,
  event: ClassicRouteEvent
): Promise<Data> =>
  (await (load as unknown as (event: unknown) => unknown)(toRebornEvent(event))) as Data;

/**
 * A classic endpoint that runs Reborn's handler with `toRebornEvent(event)`, so Reborn's code that
 * reads `event.route.id` (its cache policies, for one) sees Reborn's route:
 *
 * ```ts
 * import { GET as rebornGET } from "#reborn-routes/missions/[region]/data/+server.js";
 * import type { RequestHandler } from "./$types";
 * export const GET: RequestHandler = rebornHandler(rebornGET);
 * ```
 *
 * The returned handler accepts an event that has everything Reborn's event type has apart from
 * the route. With the classic route's `RequestHandler` annotation, as above, a route parameter
 * named differently in the two routes fails the classic type check; without it nothing is checked.
 */
export const rebornHandler =
  <RebornEvent extends ClassicRouteEvent, Result>(handler: (event: RebornEvent) => Result) =>
  <Event extends ClassicRouteEvent & Omit<RebornEvent, "route">>(event: Event): Result =>
    // The proxy has the classic event's fields and Reborn's route id, which is what the
    // constraint on `Event` and the replaced `route` give the handler.
    handler(toRebornEvent(event) as unknown as RebornEvent);

const noCookies = { get: (): undefined => undefined, getAll: (): [] => [] };

/**
 * The event with no cookies, for a Reborn load that falls back to a saved setting (a cookie).
 * Classic pages are the same for every visitor, so the browser applies the setting. `cookies`
 * reads nothing and `request` is a copy without the `cookie` header. `fetch` is the event's own
 * and still sends the visitor's cookies with a request to this site, so a load that reads the
 * visitor's state through its own endpoints is not made visitor-neutral by this. Meant for page
 * loads: copying `request` hands its body to the copy.
 */
export const withoutCookies = <Event extends { readonly request: Request }>(
  event: Event
): Event => {
  let request: Request | undefined;
  return new Proxy(event, {
    get(target, property, receiver) {
      if (property === "cookies") return noCookies;
      if (property === "request") {
        if (request === undefined) {
          const headers = new Headers(target.request.headers);
          headers.delete("cookie");
          request = new Request(target.request, { headers });
        }
        return request;
      }
      return passThrough(target, property, receiver);
    }
  });
};
