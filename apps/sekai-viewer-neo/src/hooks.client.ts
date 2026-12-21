import type { HandleClientError } from "@sveltejs/kit/hooks";

// SvelteKit checks for a newer build before showing an error only on client navigations; a
// page the edge kept from the previous build fails while it hydrates and would show the error
// page. The inline script in app.html reloads it once instead.
export const handleError: HandleClientError = ({ error }) => {
  window.neoReloadForNewBuild?.(error);
};
