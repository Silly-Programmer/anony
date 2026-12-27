/** Pause for a new strike, given how many are already active. */
export const pauseHours = (active: number, hours: number[]) => hours[Math.min(active, hours.length - 1)]!;
