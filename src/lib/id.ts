/** Short unique-enough id for local records (time + randomness). */
export const randomId = (): string => {
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${random}`;
};
