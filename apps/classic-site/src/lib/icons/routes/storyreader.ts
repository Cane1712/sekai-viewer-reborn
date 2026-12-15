// Icons the pages under `/storyreader` and `/storyreader-live2d` render beyond ../mdi.ts, and the
// base of `/story-reader`'s; mdi-routes.test.ts keeps them complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import accountIcon from "@iconify-icons/mdi/account";
import arrowLeft from "@iconify-icons/mdi/arrow-left";
import arrowRight from "@iconify-icons/mdi/arrow-right";
import closeIcon from "@iconify-icons/mdi/close";
import cloudDownload from "@iconify-icons/mdi/cloud-download";
import downloadIcon from "@iconify-icons/mdi/download";
import eyeOffOutline from "@iconify-icons/mdi/eye-off-outline";
import eyeOutline from "@iconify-icons/mdi/eye-outline";
import filterIcon from "@iconify-icons/mdi/filter";
import filterOutline from "@iconify-icons/mdi/filter-outline";
import imageBrokenVariant from "@iconify-icons/mdi/image-broken-variant";
import imageSearchOutline from "@iconify-icons/mdi/image-search-outline";
import openInNew from "@iconify-icons/mdi/open-in-new";
import pauseIcon from "@iconify-icons/mdi/pause";
import phoneRotateLandscape from "@iconify-icons/mdi/phone-rotate-landscape";
import playIcon from "@iconify-icons/mdi/play";
import playlistMusic from "@iconify-icons/mdi/playlist-music";
import reloadIcon from "@iconify-icons/mdi/reload";
import repeatIcon from "@iconify-icons/mdi/repeat";
import rotateLeft from "@iconify-icons/mdi/rotate-left";
import skipBackward from "@iconify-icons/mdi/skip-backward";
import skipNext from "@iconify-icons/mdi/skip-next";
import skipPrevious from "@iconify-icons/mdi/skip-previous";
import sortVariant from "@iconify-icons/mdi/sort-variant";
import stopIcon from "@iconify-icons/mdi/stop";
import textBoxOutline from "@iconify-icons/mdi/text-box-outline";
import volumeHigh from "@iconify-icons/mdi/volume-high";
import volumeLow from "@iconify-icons/mdi/volume-low";
import alertOutline from "@iconify-icons/mdi/alert-outline";
import alertCircleOutline from "@iconify-icons/mdi/alert-circle-outline";
import chevronRight from "@iconify-icons/mdi/chevron-right";

const icons: Record<string, IconifyIcon> = {
  "mdi:account": accountIcon,
  "mdi:arrow-left": arrowLeft,
  "mdi:arrow-right": arrowRight,
  "mdi:close": closeIcon,
  "mdi:cloud-download": cloudDownload,
  "mdi:download": downloadIcon,
  "mdi:eye-off-outline": eyeOffOutline,
  "mdi:eye-outline": eyeOutline,
  "mdi:filter": filterIcon,
  "mdi:filter-outline": filterOutline,
  "mdi:image-broken-variant": imageBrokenVariant,
  "mdi:image-search-outline": imageSearchOutline,
  "mdi:open-in-new": openInNew,
  "mdi:pause": pauseIcon,
  "mdi:phone-rotate-landscape": phoneRotateLandscape,
  "mdi:play": playIcon,
  "mdi:playlist-music": playlistMusic,
  "mdi:reload": reloadIcon,
  "mdi:repeat": repeatIcon,
  "mdi:rotate-left": rotateLeft,
  "mdi:skip-backward": skipBackward,
  "mdi:skip-next": skipNext,
  "mdi:skip-previous": skipPrevious,
  "mdi:sort-variant": sortVariant,
  "mdi:stop": stopIcon,
  "mdi:text-box-outline": textBoxOutline,
  "mdi:volume-high": volumeHigh,
  "mdi:volume-low": volumeLow,
  "mdi:alert-outline": alertOutline,
  "mdi:alert-circle-outline": alertCircleOutline,
  "mdi:chevron-right": chevronRight
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
