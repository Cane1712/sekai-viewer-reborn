// Icons the pages under `/support` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import patreon from "@iconify-icons/mdi/patreon";
import coffee from "@iconify-icons/mdi/coffee";
import github from "@iconify-icons/mdi/github";
import translate from "@iconify-icons/mdi/translate";
import openInNew from "@iconify-icons/mdi/open-in-new";

const icons: Record<string, IconifyIcon> = {
  "mdi:patreon": patreon,
  "mdi:coffee": coffee,
  "mdi:github": github,
  "mdi:translate": translate,
  "mdi:open-in-new": openInNew
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
