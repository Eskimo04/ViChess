/**
 * Rewrites links that open the app. The Lichess sign-in redirect
 * (vichess://oauth/lichess?code=...) is consumed by the auth session, so the
 * router must not navigate to it.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    if (/^(?:[a-z][\w+.-]*:\/\/)?\/?oauth(?:[/?#]|$)/i.test(path)) return initial ? '/' : null;
    return path;
  } catch {
    return '/';
  }
}
