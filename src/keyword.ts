export const labels = ["Error", "Warning", "OK", "Info", "Debug", "IP address & MAC"];
const patterns = [
  /\b(?:err(?:or)?s?|failed|failure|fatal|exception|critical|panic|permission denied|connection refused)\b/gi,
  /\bwarn(?:ing)?\b/gi,
  /\b(?:ok|success(?:ful(?:ly)?)?|connected|passed)\b/gi,
  /\b(?:info|log|started)\b/gi,
  /\b(?:debug|trace)\b/gi,
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b|\b(?:[a-f\d]{2}[:-]){5}[a-f\d]{2}\b/gi,
];

export function matches(text: string) {
  return patterns.flatMap((pattern, kind) =>
    Array.from(text.matchAll(pattern), m => ({ start: m.index, length: m[0].length, kind })),
  ).sort((a,b) => a.start - b.start);
}
