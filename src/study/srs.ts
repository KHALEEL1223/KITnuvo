// When to show a card again (SM-2 with short first steps, like Anki's classic scheduler).
export type Rate = 1 | 2 | 3 | 4; // again, hard, good, easy
export type Memory = { state: "new" | "learn" | "review"; /** Next time, in milliseconds. */ due: number; /** Gap in days. */ gap: number; ease: number; step: number; reps: number; slips: number };
export const DAY = 864e5, MIN = 6e4;
export const fresh = (): Memory => ({ state: "new", due: 0, gap: 0, ease: 2.5, step: 0, reps: 0, slips: 0 });
/** Days start at 4 in the morning, so a late night still counts as the same day. */
export const dayStart = (t = Date.now()) => {
  const d = new Date(t - 4 * 36e5);
  d.setHours(4, 0, 0, 0);
  return d.getTime();
};
export const dayKey = (t = Date.now()) => {
  const d = new Date(t - 4 * 36e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const STEPS = [1, 10];
const inDays = (n: number, now: number) => {
  const d = new Date(dayStart(now));
  d.setDate(d.getDate() + n);
  return d.getTime();
};
/** `exam`: nothing is put off until after it. `wobble`: spreads cards that were learnt together. */
export function rate(m: Memory, r: Rate, now = Date.now(), exam?: number, wobble = Math.random()): Memory {
  const n: Memory = { ...m, reps: m.reps + 1 };
  const days = (d: number): Memory => {
    let g = Math.max(1, Math.min(365, Math.round(d)));
    if (g > 4) g += Math.round((wobble - 0.5) * g * 0.1);
    if (exam && exam > now) g = Math.min(g, Math.max(1, Math.floor((exam - dayStart(now)) / DAY) - 1));
    return { ...n, state: "review", gap: g, step: 0, due: inDays(g, now) };
  };
  if (m.state !== "review") {
    if (r === 1) return { ...n, state: "learn", step: 0, due: now + STEPS[0] * MIN };
    if (r === 4) return days(Math.max(4, m.gap));
    const step = r === 2 ? m.step : m.step + 1;
    if (step >= STEPS.length) return days(Math.max(1, m.gap));
    return { ...n, state: "learn", step, due: now + (r === 2 ? 6 : STEPS[step]) * MIN };
  }
  const late = Math.max(0, (now - m.due) / DAY);
  if (r === 1) return { ...n, state: "learn", step: 1, slips: m.slips + 1, ease: Math.max(1.3, m.ease - 0.2), gap: Math.max(1, Math.round(m.gap * 0.25)), due: now + STEPS[1] * MIN };
  if (r === 2) ((n.ease = Math.max(1.3, m.ease - 0.15)), Object.assign(n, days(Math.max(m.gap + 1, m.gap * 1.2))));
  else if (r === 3) Object.assign(n, days(Math.max(m.gap + 1, (m.gap + late / 2) * m.ease)));
  else ((n.ease = Math.min(3, m.ease + 0.15)), Object.assign(n, days(Math.max(m.gap + 2, (m.gap + late) * m.ease * 1.3))));
  return { ...n, ease: r === 2 ? Math.max(1.3, m.ease - 0.15) : r === 4 ? Math.min(3, m.ease + 0.15) : m.ease };
}
export const wait = (ms: number) => {
  const m = ms / MIN;
  if (m < 1.5) return "1 min";
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 60 * 20) return `${Math.round(m / 60)} h`;
  const d = Math.max(1, Math.round(ms / DAY));
  return d < 31 ? `${d} day${d > 1 ? "s" : ""}` : d < 365 ? `${Math.round(d / 30.4)} mo` : `${(d / 365).toFixed(1)} y`;
};
