// The kit's drawer has no entry for the tools site's own home page; this build lists it first in
// the Tools section.
import type { ClassicNavItem, ClassicNavSection } from "@platform/ui-classic";

export type ToolsHomeOptions = {
  /** The current pathname, base path removed. */
  readonly pathname: string;
  readonly toolsBase: string;
  readonly label: string;
};

export const addToolsHome = (
  nav: readonly ClassicNavSection[],
  options: ToolsHomeOptions
): ClassicNavSection[] =>
  nav.map((section) => {
    if (section.id !== "tools") return section;
    const home: ClassicNavItem = {
      id: "toolsHome",
      label: options.label,
      icon: "mdi:home-variant-outline",
      href: `${options.toolsBase}/`,
      app: "tools",
      active: options.pathname === "/",
      disabled: false
    };
    return { ...section, items: [home, ...section.items] };
  });
