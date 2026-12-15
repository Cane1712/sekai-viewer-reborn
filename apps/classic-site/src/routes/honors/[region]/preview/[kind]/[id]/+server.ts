// Reborn's title preview dialog fetches this through `resolve()` with Reborn's route id, so the
// route sits outside the `(classic)` group: its id must equal Reborn's.
export { GET } from "#content/routes/honors/[region]/preview/[kind]/[id]/+server.js";
