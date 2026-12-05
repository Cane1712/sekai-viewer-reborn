---
"@platform/ui-shell": minor
"@apps/content-site": minor
"@apps/tools-site": minor
"@apps/media-lab-site": minor
"@apps/account-site": patch
---

On screens 1280px and wider, the sidebar rail can collapse to a narrow column of icons, so the page content gets the freed width. A button at the top of the rail collapses and expands it. In the collapsed rail, each destination keeps its name for screen readers and shows it beside the icon on hover or keyboard focus, section titles become thin dividers, and the current page stays highlighted. Each site remembers the choice in its own cookie (`content_site_sidebar_collapsed`, `tools_site_sidebar_collapsed`, `media_lab_site_sidebar_collapsed`), which the server reads so the page loads at the saved width. Below 1280px the navigation drawer is unchanged and always shows full labels. The content-site guided tour shows the full rail while it is open.

`@platform/ui-shell` adds the `sidebarCollapsed`, `sidebarCollapsedCookieName`, `forceSidebarExpanded`, `collapseSidebarLabel`, and `expandSidebarLabel` props to `ViewerShell`, and `readSidebarCollapsedCookie` and `buildSidebarCollapsedCookie` (also exported from `@platform/ui-shell/sidebar-rail`). `@apps/account-site` is rebuilt against the new `@platform/ui-shell`; its pages do not change.
