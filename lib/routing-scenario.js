export function estimateRoutingScenario({ baseline, source, destination, share }) {
  if (!source?.requests || !destination?.requests || source.id === destination.id ||
      !Number.isFinite(share) || share < 0 || share > 100) return null;
  const shifted = Math.round(source.requests * share / 100);
  const sourceRate = source.costCents / 100 / source.requests;
  const destinationRate = destination.costCents / 100 / destination.requests;
  const savings = shifted * (sourceRate - destinationRate);
  return { shifted, sourceRate, destinationRate, savings, projected: baseline - savings };
}
