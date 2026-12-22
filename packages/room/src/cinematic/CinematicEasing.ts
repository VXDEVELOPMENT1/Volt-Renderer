export type CinematicEasing = (ratio: number) => number;

const linear: CinematicEasing = ratio => ratio;
const easeIn: CinematicEasing = ratio => ratio * ratio * ratio;
const easeOut: CinematicEasing = ratio => ((ratio - 1) * (ratio - 1) * (ratio - 1)) + 1;
const easeInOut: CinematicEasing = ratio => (ratio < 0.5) ? (easeIn(ratio * 2) / 2) : ((easeOut(ratio * 2 - 1) / 2) + 0.5);

/** Move camera easing ids: 0 and 1 linear, 2 ease in, 3 ease out, 4 ease in and out. */
export const getCinematicEasing = (id: number): CinematicEasing => [ linear, linear, easeIn, easeOut, easeInOut ][id] ?? linear;
