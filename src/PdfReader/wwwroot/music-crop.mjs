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
  const rowInkCounts = new Uint32Array(height);
  const rowFirstInk = new Int32Array(height);
  const rowLastInk = new Int32Array(height);
  rowFirstInk.fill(width);
  rowLastInk.fill(-1);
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
        rowInkCounts[y] += 1;
        rowFirstInk[y] = Math.min(rowFirstInk[y], x);
        rowLastInk[y] = Math.max(rowLastInk[y], x);
        inkCount += 1;
      }
    }
  }

  if (inkCount === 0) {
    return {
      left: 0,
      right: width,
      bands: [{
        top: 0,
        bottom: height,
        left: 0,
        right: width,
        ultraTop: 0,
        ultraBottom: height,
      }],
      compactWidth: width,
      compactHeight: height,
      ultraWidth: width,
      ultraHeight: height,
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
  const aggressiveAnalysis = inkThreshold < DEFAULT_INK_THRESHOLD;
  const splitBlankRows = aggressiveAnalysis
    ? Math.max(6, Math.round(height * 0.008))
    : Math.max(8, Math.round(height * 0.01));
  const minimumBandInk =
    aggressiveAnalysis
      ? Math.max(3, Math.round(width * 0.015))
      : 1;
  let bandRows = inkRows;
  if (minimumBandInk > 1) {
    const strongRows = new Uint8Array(height);
    let strongRowCount = 0;
    for (let y = 0; y < height; y += 1) {
      if (rowInkCounts[y] >= minimumBandInk) {
        strongRows[y] = 1;
        strongRowCount += 1;
      }
    }
    if (strongRowCount > 0) {
      bandRows = strongRows;
    }
  }

  for (let y = 0; y < height; y += 1) {
    if (!bandRows[y]) {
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

  const horizontalPadding = Math.max(1, Math.round(width * 0.003));
  const verticalPadding = Math.max(1, Math.round(height * 0.0025));
  const left = Math.max(0, firstColumn - horizontalPadding);
  const right = Math.min(width, lastColumn + 1 + horizontalPadding);
  const expandedBands = mergeExpandedBands(
    rawBands.map((band) => ({
      top: Math.max(0, band.top - verticalPadding),
      bottom: Math.min(height, band.bottom + verticalPadding),
    })),
  );
  const bands = expandedBands.map((band) => {
    let bandFirstColumn = width;
    let bandLastColumn = -1;
    let bandFirstRow = height;
    let bandLastRow = -1;
    for (let y = band.top; y < band.bottom; y += 1) {
      if (inkRows[y]) {
        bandFirstRow = Math.min(bandFirstRow, y);
        bandLastRow = Math.max(bandLastRow, y);
      }
      bandFirstColumn = Math.min(bandFirstColumn, rowFirstInk[y]);
      bandLastColumn = Math.max(bandLastColumn, rowLastInk[y]);
    }
    return {
      ...band,
      left: bandFirstColumn,
      right: bandLastColumn + 1,
      ultraTop: bandFirstRow,
      ultraBottom: bandLastRow + 1,
    };
  });
  const compactHeight = bands.reduce(
    (total, band) => total + band.bottom - band.top,
    0,
  );
  const ultraWidth = bands.reduce(
    (total, band) => total + band.right - band.left,
    0,
  );
  const ultraHeight = Math.max(
    ...bands.map((band) => band.ultraBottom - band.ultraTop),
  );

  return {
    left,
    right,
    bands,
    compactWidth: right - left,
    compactHeight,
    ultraWidth,
    ultraHeight,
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
      left: band.left / width,
      right: band.right / width,
      ultraTop: band.ultraTop / height,
      ultraBottom: band.ultraBottom / height,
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
    left: Math.max(0, Math.floor(band.left * width)),
    right: Math.min(width, Math.ceil(band.right * width)),
    ultraTop: Math.max(0, Math.floor(band.ultraTop * height)),
    ultraBottom: Math.min(
      height,
      Math.ceil(band.ultraBottom * height),
    ),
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
    ultraWidth: bands.reduce(
      (total, band) => total + band.right - band.left,
      0,
    ),
    ultraHeight: Math.max(
      ...bands.map((band) => band.ultraBottom - band.ultraTop),
    ),
    trimmed: plan.trimmed,
  };
}
