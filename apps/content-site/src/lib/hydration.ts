/**
 * Whether the app is still hydrating the server-rendered document. The root layout turns it on
 * while its first render runs in the browser and off once mounted, so a component can tell
 * markup the server already painted from markup it creates during a client navigation.
 */
export const hydration = { active: false };
