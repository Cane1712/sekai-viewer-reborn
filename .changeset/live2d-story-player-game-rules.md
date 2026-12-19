---
"@platform/live2d-story-player": minor
"@apps/media-lab-site": patch
"@apps/classic-site": patch
"@apps/sekai-viewer-neo": patch
---

The story stage now follows the game client's own timings and rules:

- **Characters**: the game's side positions (including the off-screen and below-screen sides), move speeds, 0.1 s appear and hide fades, hide delays, depth locks (talkers, movers and appearing characters come to the front), character shakes, and the smaller scale when three characters share the stage.
- **Talk**: 0.06 s per character, the window fades open over 0.2 s before its text and only closes where the scenario asks, talk motions start with the text or the voice time, and the mouth follows the voice (or, on lines set to follow the text, the game's mouth pattern).
- **Flow**: Auto waits as the game does (2.0 s after the text, or the voice and the stage's motions and 0.5 s more); a choice with fewer than two answers no longer stops playback; a motion no longer holds up its snippet; skip mode (fast-forward) and skip-to-end are available to hosts.
- **Effects and sound**: the game's fades, colour filters, blur, camera moves, dolly zoom, side fades, full-screen text, ambient colours, background cross-fades, BGM fades and delayed sound effects. Effects no longer hide the talk window, and leaving a story fades music out over 1.0 s.
