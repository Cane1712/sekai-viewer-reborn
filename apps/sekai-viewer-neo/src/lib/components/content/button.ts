import type { ClassValue } from "svelte/elements";

// The action button's look (DESIGN.md › Shape), for `Button.svelte` and for the few links that
// must stay another component (`LayerLink`) yet look like a button.

export type ButtonVariant = "primary" | "secondary";
/** sm: 40 px, tight (toolbars); md: 40 px; lg: 44 px (a sheet's or a page's main action). */
export type ButtonSize = "sm" | "md" | "lg";

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-10 px-3",
  md: "min-h-10 px-4",
  lg: "min-h-11 px-5"
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand text-brand-fg disabled:opacity-50",
  secondary:
    "bg-surf text-fg ring-1 ring-line2 ring-inset hover:text-hi disabled:text-muted aria-disabled:text-muted"
};

export const buttonClass = (
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md"
): ClassValue => [
  "chamfer press relative inline-flex shrink-0 items-center justify-center gap-1.5 overflow-hidden text-sm font-bold",
  sizes[size],
  variants[variant]
];
