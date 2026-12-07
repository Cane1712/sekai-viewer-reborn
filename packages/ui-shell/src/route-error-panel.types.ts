export type RouteErrorPanelLink = {
  href: string;
  label: string;
};

export type RouteErrorPanelRetry = RouteErrorPanelLink & {
  /** Retry with a full document reload instead of client-side navigation. */
  reload?: boolean;
};

export type RouteErrorPanelProps = {
  /** Picks the "not found" icon instead of the generic error icon. */
  notFound: boolean;
  /** Short line above the title: the status code, or a generic label. */
  kicker: string;
  /** Optional site name shown before the kicker, such as "Sekai Tools". */
  siteLabel?: string;
  /** Rendered as the page `h1`. */
  title: string;
  description: string;
  /** Muted line under the description that suggests what to do next. */
  nextStep?: string;
  home: RouteErrorPanelLink;
  /** Omit to hide the retry action. */
  retry?: RouteErrorPanelRetry;
  /** Inline hint under the actions, for unexpected errors. */
  hint?: string;
  /** Support link shown with the hint when the site has a support page. */
  support?: RouteErrorPanelLink;
  /** The requested path; rendered as text only. Leave out the query string. */
  path: string;
  /** Id of the heading that names the panel. */
  titleId?: string;
  /** Classes for the outer layout wrapper. */
  class?: string;
  /** Extra classes for the panel, such as an app's surface class. */
  panelClass?: string;
};
