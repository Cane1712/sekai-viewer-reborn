// Icons the pages under `/` render beyond ../mdi.ts; mdi-routes.test.ts keeps it complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import accountBoxMultiple from "@iconify-icons/mdi/account-box-multiple";
import humanHandsup from "@iconify-icons/mdi/human-handsup";
import messageText from "@iconify-icons/mdi/message-text";
import chevronRight from "@iconify-icons/mdi/chevron-right";

const icons: Record<string, IconifyIcon> = {
  "mdi:account-box-multiple": accountBoxMultiple,
  "mdi:human-handsup": humanHandsup,
  "mdi:message-text": messageText,
  "mdi:chevron-right": chevronRight
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
