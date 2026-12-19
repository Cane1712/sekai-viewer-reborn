// The donation links of `/support`, from PUBLIC_PATREON_URL and PUBLIC_KOFI_URL. Only a plain
// https link to the provider's own site is shown; anything else is left out.

const approved = (value: string | undefined, hosts: readonly string[]): string | null => {
  const candidate = value?.trim();
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    const plain = !url.username && !url.password && !url.port;
    return url.protocol === "https:" && plain && hosts.includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
};

export const patreonUrl = (value: string | undefined): string | null =>
  approved(value, ["patreon.com", "www.patreon.com"]);

export const kofiUrl = (value: string | undefined): string | null =>
  approved(value, ["ko-fi.com", "www.ko-fi.com"]);
