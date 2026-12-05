// Rupiah denomination hues (100k, 50k, 20k, 10k, 5k), assigned to accounts by list order.
export const DENOM_HUES = ["#c8463f", "#3f6fb5", "#3e9a6a", "#8a5bb8", "#9b6b3a"];
export const denomHue = (i: number) => DENOM_HUES[Math.max(0, i) % DENOM_HUES.length];
