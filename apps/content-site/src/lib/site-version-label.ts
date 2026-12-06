const VERSION_PLACEHOLDER = "{version}";

/**
 * Fills the `{version}` placeholder of a translated label. A translation that dropped the
 * placeholder still shows the version, appended after the label.
 */
export const formatSiteVersionLabel = (template: string, version: string): string =>
  template.includes(VERSION_PLACEHOLDER)
    ? template.replaceAll(VERSION_PLACEHOLDER, version)
    : `${template.trimEnd()} ${version}`;
