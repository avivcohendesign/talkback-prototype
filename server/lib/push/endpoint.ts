/** The push services of the browsers we support. Opera, Brave, Samsung Internet
 *  and Chrome use Google's. */
const HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];
const WINDOWS = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com$/;

/**
 * Is this the address of a real push service? The browser sends us the address
 * and the Worker later makes a request to it, so anything else is refused.
 */
export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    (HOSTS.includes(url.hostname) || WINDOWS.test(url.hostname))
  );
}
