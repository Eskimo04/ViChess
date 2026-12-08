export const clamp = (value: number, min: number, max: number): number => {
  if (value > max) return max;
  if (value < min) return min;
  return value;
};

export const getHarmonicMean = (array: number[]): number => {
  const sum = array.reduce((acc, curr) => acc + 1 / curr, 0);
  return array.length / sum;
};

export const getStandardDeviation = (array: number[]): number => {
  const n = array.length;
  const mean = array.reduce((a, b) => a + b) / n;
  return Math.sqrt(array.map((x) => Math.pow(x - mean, 2)).reduce((a, b) => a + b) / n);
};

export const getWeightedMean = (array: number[], weights: number[]): number => {
  if (array.length > weights.length) throw new Error('Weights array is too short');

  const weightedSum = array.reduce((acc, curr, index) => acc + curr * weights[index], 0);
  const weightSum = weights.slice(0, array.length).reduce((acc, curr) => acc + curr, 0);

  return weightedSum / weightSum;
};

export const getPaddedNumber = (value: number): string => `0${value}`.slice(-2);
