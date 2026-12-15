// The home page banner: a character's birthday banner on that day, the anniversary banner from
// 30 September to 15 October, the default banner otherwise. Dates are read in Japan time.
import { withBase } from "#classic/paths.js";

const BIRTHDAY_BANNERS: Readonly<Record<string, string>> = {
  "12/6": "banner-shizuku",
  "12/27": "banner-rin-ren",
  "1/8": "banner-shiho",
  "1/27": "banner-mafuyu",
  "1/30": "banner-luka",
  "2/17": "banner-kaito",
  "4/14": "banner-minori",
  "7/20": "banner-nene",
  "7/26": "banner-an",
  "10/5": "banner-haruka"
};

/** Month and day in Japan time, formatted "M/D". */
export const japanMonthDay = (now: number): string => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric"
  }).formatToParts(new Date(now));
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  return `${month}/${day}`;
};

/** Path of the banner image to show at `now`; the default banner while the time is not known. */
export const getHomeBanner = (now: number | null): string => {
  if (now === null) return withBase("/images/banner-new.webp");
  const monthDay = japanMonthDay(now);
  const birthday = BIRTHDAY_BANNERS[monthDay];
  if (birthday) return withBase(`/images/${birthday}.webp`);
  const [month, day] = monthDay.split("/");
  if (monthDay === "9/30" || (month === "10" && Number(day) < 16)) {
    return withBase("/images/banner-anni.webp");
  }
  return withBase("/images/banner-new.webp");
};
