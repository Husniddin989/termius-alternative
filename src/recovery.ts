// Pause the retry budget while hidden or offline. Authentication failures,
// unknown errors and normal shell exits require an explicit user action.
const delays = [1500, 3000, 6000, 12000, 24000];

export function networkFailure(reason: unknown): boolean {
  return /^(connection lost|broken pipe|connection reset by peer|network is unreachable|connection timed out|connection refused|no route to host|network is down|failed to lookup address information)(?:$|:| \()/i.test(String(reason));
}

export function retryDelay(attempt: number, visible: boolean, online: boolean) {
  return visible && online ? delays[attempt] ?? null : null;
}
