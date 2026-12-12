export type SegmentedControlOption<T extends string> = {
  readonly value: T;
  readonly label: string;
  /** Iconify icon shown before the label. */
  readonly icon?: string;
  /** Makes the option a link to this address. */
  readonly href?: string;
};
