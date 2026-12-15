// Reborn's CharacterMissionGrid fetches this through `resolve()` with Reborn's route id, so the
// route sits outside the `(classic)` group: its id must equal Reborn's.
export { GET } from "#content/routes/missions/[region]/parameter-groups/[id]/levels/+server.js";
