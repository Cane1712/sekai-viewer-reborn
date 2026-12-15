// Icons the pages under `/about` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import github from "@iconify-icons/mdi/github";

const icons: Record<string, IconifyIcon> = {
  "mdi:github": github
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
