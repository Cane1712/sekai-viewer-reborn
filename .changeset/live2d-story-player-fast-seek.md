---
"@platform/live2d-story-player": patch
"@apps/media-lab-site": patch
"@apps/classic-site": patch
"@apps/sekai-viewer-neo": patch
---

Jumping to a line replays the story silently without playing out character motions, fades and delays, so the stage reaches the chosen line in about a second instead of minutes; a silent replay no longer waits a frame for each motion either, so skipping a whole chapter takes a fraction of a second. Sekai Viewer Neo's stage also keeps playing when a background picture is missing from the asset host. Characters now move at the speed the scenario asks for: the move speed values had Normal and Slow swapped against the game's. On a line without voice whose lip sync is set to follow the text (as the game's humming lines are), the speaker's mouth now moves as the text types.
