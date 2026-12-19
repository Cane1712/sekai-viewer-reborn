---
"@apps/sekai-viewer-neo": minor
"@platform/i18n-source": patch
"@platform/ui-shell": patch
---

Add Sekai Viewer Neo (`@apps/sekai-viewer-neo`), the single-site redesign, as a new app with its own design contract (`apps/sekai-viewer-neo/DESIGN.md`). This first version is the shell: the five entries (Now, Find, Characters, Library, Me) with a bottom dock on phones and a header and side navigation on desktops, layers that stack over the page and close with Back, Esc or a downward drag, direction-aware page transitions, keyboard shortcuts, game-style motion (a launch animation, a page-change wipe, tap hits, falling notes), and settings for server, language, color mode, a theme color from any of the 26 characters or a custom color, the accent, and animation levels with per-effect switches and a speed. The pages themselves are not built yet. `@platform/i18n-source` gains Neo's English source strings, and `@platform/ui-shell` exports its character colors on their own (`@platform/ui-shell/character-colors`) for Neo's theme colors.
