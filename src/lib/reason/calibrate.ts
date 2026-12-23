import type { FeatureVector } from "@/lib/kg/types";

export type Calibrator = {
  weights: number[];
  bias: number;
  threshold: number;
  featureNames: string[];
};

export const FEATURE_NAMES = [
  "pathScore",
  "typeMatch",
  "cueHit",
  "coverage",
  "margin",
  "hopNorm",
  "linked",
  "constraintFit",
  "relationSupport",
  "mentionFit",
  "schemaOk",
] as const;

export function vectorize(features: FeatureVector): number[] {
  return FEATURE_NAMES.map((name) => features[name]);
}

export function predict(calibrator: Calibrator, features: FeatureVector): number {
  const values = vectorize(features);
  let logit = calibrator.bias;
  for (let i = 0; i < values.length; i += 1) logit += (calibrator.weights[i] ?? 0) * values[i];
  return 1 / (1 + Math.exp(-logit));
}

export function trainCalibrator(
  samples: { features: FeatureVector; label: number }[],
  epochs = 500,
  lr = 0.35,
): Calibrator {
  const weights = new Array(FEATURE_NAMES.length).fill(0);
  let bias = 0;
  for (let epoch = 0; epoch < epochs; epoch += 1) {
    for (const sample of samples) {
      const values = vectorize(sample.features);
      let logit = bias;
      for (let i = 0; i < values.length; i += 1) logit += weights[i] * values[i];
      const prob = 1 / (1 + Math.exp(-logit));
      const error = prob - sample.label;
      for (let i = 0; i < values.length; i += 1) weights[i] -= lr * (error * values[i] + 0.01 * weights[i]);
      bias -= lr * error;
    }
  }
  const calibrator: Calibrator = {
    weights,
    bias,
    threshold: 0.5,
    featureNames: [...FEATURE_NAMES],
  };
  calibrator.threshold = pickThreshold(calibrator, samples);
  return calibrator;
}

function pickThreshold(calibrator: Calibrator, samples: { features: FeatureVector; label: number }[]): number {
  let bestThreshold = 0.5;
  let bestScore = -1;
  for (let step = 30; step <= 80; step += 1) {
    const threshold = step / 100;
    let correct = 0;
    for (const sample of samples) {
      const accept = predict(calibrator, sample.features) >= threshold ? 1 : 0;
      if (accept === sample.label) correct += 1;
    }
    const score = correct / Math.max(1, samples.length);
    if (score > bestScore) {
      bestScore = score;
      bestThreshold = threshold;
    }
  }
  return bestThreshold;
}
