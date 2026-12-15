// Icons the pages under `/gacha` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";

const icons: Record<string, IconifyIcon> = {};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
