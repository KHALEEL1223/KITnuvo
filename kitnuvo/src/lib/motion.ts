// Motion tokens (150–250 ms) shared across the app.
export const ease = [0.22, 1, 0.36, 1] as const;
export const dur = { fast: 0.15, base: 0.2, slow: 0.25 };
export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: dur.base, ease },
};
export const stagger = (i: number) => ({ ...fadeUp, transition: { duration: dur.slow, ease, delay: Math.min(i, 12) * 0.03 } });
