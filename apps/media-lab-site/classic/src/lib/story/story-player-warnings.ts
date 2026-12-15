/**
 * Warnings kept out of the visitor's snackbars. A scenario often gives a motion to a character
 * who is not on stage; the player skips it correctly and has already logged it to the console.
 */
export const isConsoleOnlyStoryWarning = (reason: string): boolean =>
  reason.endsWith("model is not loaded; motion skipped.");
