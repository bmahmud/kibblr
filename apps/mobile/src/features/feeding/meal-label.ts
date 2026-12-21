const NAMES: Record<number, string[]> = {
  1: ['Dinner'],
  2: ['Breakfast', 'Dinner'],
  3: ['Breakfast', 'Lunch', 'Dinner'],
  4: ['Breakfast', 'Lunch', 'Dinner', 'Late snack'],
};

/** "Breakfast", "Dinner", … for meal `meal` (1-based) of `perDay`. */
export function mealName(meal: number, perDay: number): string {
  return NAMES[perDay]?.[meal - 1] ?? `Meal ${String(meal)}`;
}

/** "Today", "Tomorrow", then the weekday ("Wednesday"). */
export function dayName(day: number, now: Date = new Date()): string {
  if (day === 0) return 'Today';
  if (day === 1) return 'Tomorrow';
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
  return date.toLocaleDateString(undefined, { weekday: 'long' });
}
