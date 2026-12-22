/** Respect cancelled Keychain prompts, including errors saved by older builds. */
export function pauseForAccess(error?: string | null): boolean {
  return !!error && /keychain|cancel(?:l?ed)?|missing sync credentials|user denied|interaction is not allowed/i.test(error);
}
