export const MINIMUM_SCALE = 0.25;
export const MAXIMUM_SCALE = 4;

export function clampScale(scale) {
  const finiteScale = Number.isFinite(scale) ? scale : 1;
  return Math.min(MAXIMUM_SCALE, Math.max(MINIMUM_SCALE, finiteScale));
}

export function panFromDrag(
  startPointer,
  currentPointer,
  startScroll,
) {
  return {
    left: Math.max(
      0,
      startScroll.left - (currentPointer.x - startPointer.x),
    ),
    top: Math.max(
      0,
      startScroll.top - (currentPointer.y - startPointer.y),
    ),
  };
}

export function viewportCenterRatios(viewport) {
  return {
    horizontal:
      (viewport.scrollLeft + viewport.clientWidth / 2) /
      Math.max(1, viewport.scrollWidth),
    vertical:
      (viewport.scrollTop + viewport.clientHeight / 2) /
      Math.max(1, viewport.scrollHeight),
  };
}

export function scrollForCenterRatios(viewport, ratios) {
  return {
    left: Math.max(
      0,
      ratios.horizontal * viewport.scrollWidth - viewport.clientWidth / 2,
    ),
    top: Math.max(
      0,
      ratios.vertical * viewport.scrollHeight - viewport.clientHeight / 2,
    ),
  };
}

export function pagesAreLeftToRight(offsets) {
  return offsets.every(
    (offset, index) => index === 0 || offset > offsets[index - 1],
  );
}

export function pagesAreTopToBottom(offsets) {
  return offsets.every(
    (offset, index) => index === 0 || offset > offsets[index - 1],
  );
}
