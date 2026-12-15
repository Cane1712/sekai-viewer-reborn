// Icons the pages under `/story-reader` render beyond ../mdi.ts: the `/storyreader` ones and these;
// mdi-routes.test.ts keeps them complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import arrowDown from "@iconify-icons/mdi/arrow-down";
import bookOpenVariantOutline from "@iconify-icons/mdi/book-open-variant-outline";
import funnel from "@iconify-icons/mdi/funnel";
import mapMarkerOutline from "@iconify-icons/mdi/map-marker-outline";
import storyreaderIcons from "./storyreader.js";

const ownIcons: Record<string, IconifyIcon> = {
  "mdi:book-open-variant-outline": bookOpenVariantOutline,
  "mdi:arrow-down": arrowDown,
  "mdi:funnel": funnel,
  "mdi:map-marker-outline": mapMarkerOutline
};

for (const [name, data] of Object.entries(ownIcons)) addIcon(name, data);

const icons: Record<string, IconifyIcon> = { ...storyreaderIcons, ...ownIcons };

export default icons;
