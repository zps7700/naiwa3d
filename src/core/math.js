const clamp = (i, e, t) => Math.min(t, Math.max(e, i));

const lerp = (i, e, t) => i + (e - i) * t;

const saturate = (i) => Math.min(1, Math.max(0, i));

const smoothstep = (i, e, t) => {
  const n = saturate((t - i) / (e - i));
  return n * n * (3 - 2 * n);
};

const damp = (i, e, t, n) => e + (i - e) * Math.exp(-t * n);

export { clamp, lerp, saturate, damp, smoothstep };
