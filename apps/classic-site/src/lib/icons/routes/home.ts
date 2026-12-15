// Icons the pages under `/` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import patreon from "@iconify-icons/mdi/patreon";
import twitter from "@iconify-icons/mdi/twitter";
import github from "@iconify-icons/mdi/github";
import arrowDown from "@iconify-icons/mdi/arrow-down";
import translate from "@iconify-icons/mdi/translate";
import openInNew from "@iconify-icons/mdi/open-in-new";
import discord from "@iconify-icons/mdi/discord";
import pin from "@iconify-icons/mdi/pin";
import messageText from "@iconify-icons/mdi/message-text";

const icons: Record<string, IconifyIcon> = {
  "mdi:patreon": patreon,
  "mdi:twitter": twitter,
  "mdi:github": github,
  "mdi:arrow-down": arrowDown,
  "mdi:translate": translate,
  "mdi:open-in-new": openInNew,
  "mdi:discord": discord,
  "mdi:pin": pin,
  "mdi:message-text": messageText
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
