const DEFAULT_INK_THRESHOLD = 245;

function mergeExpandedBands(bands) {
  const merged = [];
  for (const band of bands) {
    const previous = merged.at(-1);
    if (previous && band.top <= previous.bottom) {
      previous.bottom = Math.max(previous.bottom, band.bottom);
    } else {
      merged.push({ ...band });
    }
  }
  return merged;
}

export function detectMusicCrop(
  pixels,
  width,
  height,
  inkThreshold = DEFAULT_INK_THRESHOLD,
) {
  if (
    width <= 0 ||
    height <= 0 ||
    pixels.length < width * height * 4
  ) {
    throw new Error("Music crop received an invalid raster.");
  }

  const inkRows = new Uint8Array(height);
  const inkColumns = new Uint8Array(width);
  let inkCount = 0;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const offset = rowStart + x * 4;
      const isInk =
        pixels[offset + 3] > 16 &&
        (pixels[offset] < inkThreshold ||
          pixels[offset + 1] < inkThreshold ||
          pixels[offset + 2] < inkThreshold);
      if (isInk) {
        inkRows[y] = 1;
        inkColumns[x] = 1;
        inkCount += 1;
      }
    }
  }

  if (inkCount === 0) {
    return {
      left: 0,
      right: width,
      bands: [{ top: 0, bottom: height }],
      compactWidth: width,
      compactHeight: height,
      trimmed: false,
    };
  }

  let firstColumn = 0;
  while (!inkColumns[firstColumn]) {
    firstColumn += 1;
  }
  let lastColumn = width - 1;
  while (!inkColumns[lastColumn]) {
    lastColumn -= 1;
  }

  const rawBands = [];
  let bandStart = -1;
  let previousInkRow = -1;
  const splitBlankRows = Math.max(24, Math.round(height * 0.025));

  for (let y = 0; y < height; y += 1) {
    if (!inkRows[y]) {
      continue;
    }
    if (bandStart < 0) {
      bandStart = y;
    } else if (y - previousInkRow - 1 > splitBlankRows) {
      rawBands.push({ top: bandStart, bottom: previousInkRow + 1 });
      bandStart = y;
    }
    previousInkRow = y;
  }
  rawBands.push({ top: bandStart, bottom: previousInkRow + 1 });

  const horizontalPadding = Math.max(4, Math.round(width * 0.012));
  const verticalPadding = Math.max(4, Math.round(height * 0.007));
  const left = Math.max(0, firstColumn - horizontalPadding);
  const right = Math.min(width, lastColumn + 1 + horizontalPadding);
  const bands = mergeExpandedBands(
    rawBands.map((band) => ({
      top: Math.max(0, band.top - verticalPadding),
      bottom: Math.min(height, band.bottom + verticalPadding),
    })),
  );
  const compactHeight = bands.reduce(
    (total, band) => total + band.bottom - band.top,
    0,
  );

  return {
    left,
    right,
    bands,
    compactWidth: right - left,
    compactHeight,
    trimmed: right - left < width || compactHeight < height,
  };
}

export function normalizeMusicCrop(plan, width, height) {
  return {
    left: plan.left / width,
    right: plan.right / width,
    bands: plan.bands.map((band) => ({
      top: band.top / height,
      bottom: band.bottom / height,
    })),
    trimmed: plan.trimmed,
  };
}

export function scaleMusicCrop(plan, width, height) {
  const left = Math.max(0, Math.floor(plan.left * width));
  const right = Math.min(width, Math.ceil(plan.right * width));
  const bands = plan.bands.map((band) => ({
    top: Math.max(0, Math.floor(band.top * height)),
    bottom: Math.min(height, Math.ceil(band.bottom * height)),
  }));
  return {
    left,
    right,
    bands,
    compactWidth: right - left,
    compactHeight: bands.reduce(
      (total, band) => total + band.bottom - band.top,
      0,
    ),
    trimmed: plan.trimmed,
  };
}
