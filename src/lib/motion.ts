import type { Transition, Variants } from 'framer-motion';

/**
 * One motion vocabulary for the whole app. Micro-interactions sit in the
 * 150–300ms band, entrances ease out, exits are quicker than entrances, and
 * every variant degrades to a plain cross-fade when the OS asks for less motion.
 */

export const spring: Transition = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 };
export const springSoft: Transition = { type: 'spring', stiffness: 260, damping: 30 };
export const easeOut: Transition = { duration: 0.22, ease: [0.22, 1, 0.36, 1] };
export const easeIn: Transition = { duration: 0.15, ease: [0.4, 0, 1, 1] };

/** Whole-screen route change. */
export const screenVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: easeOut },
  exit: { opacity: 0, y: -6, transition: easeIn },
};

/** Parent of a list — children arrive in a short wave rather than all at once. */
export const listVariants: Variants = {
  initial: {},
  animate: { transition: { staggerChildren: 0.035, delayChildren: 0.02 } },
};

export const itemVariants: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] } },
};

export const sheetVariants: Variants = {
  initial: { y: 32, opacity: 0.4 },
  animate: { y: 0, opacity: 1, transition: spring },
  exit: { y: 40, opacity: 0, transition: easeIn },
};

export const backdropVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.18 } },
  exit: { opacity: 0, transition: { duration: 0.14 } },
};

/** Press feedback that changes only opacity/scale, never layout bounds. */
export const tap = { scale: 0.97 };
export const tapSoft = { scale: 0.985 };

/** Strips movement from any variant set when the user prefers reduced motion. */
export function reduce(variants: Variants, reduced: boolean | null): Variants {
  if (!reduced) return variants;
  const flat: Variants = {};
  for (const [key, value] of Object.entries(variants)) {
    const v = value as Record<string, unknown>;
    flat[key] = {
      opacity: typeof v.opacity === 'number' ? v.opacity : 1,
      transition: { duration: 0.12 },
    };
  }
  return flat;
}
