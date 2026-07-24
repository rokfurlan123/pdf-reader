import * as pdfjsLib from "./vendor/pdfjs/build/pdf.mjs";
import {
  clampScale,
  pagesAreLeftToRight,
  pagesAreTopToBottom,
  panFromDrag,
  scrollForCenterRatios,
  viewportCenterRatios,
} from "./canvas-model.mjs";
import {
  detectMusicCrop,
  normalizeMusicCrop,
  scaleMusicCrop,
} from "./music-crop.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "./vendor/pdfjs/build/pdf.worker.mjs";

const viewport = document.querySelector("#viewport");
const surface = document.querySelector("#surface");
const MAXIMUM_RETAINED_RASTERS = 12;
const MAXIMUM_OUTPUT_SCALE = 2;
const MUSIC_ANALYSIS_SCALE = 0.6;
const ULTRA_INK_THRESHOLD = 160;

let pdfDocument = null;
let scale = 1;
let perspective = "horizontal";
let pages = [];
let observer = null;
let renderGeneration = 0;
let musicPreparationId = 0;
let activeRenderCount = 0;
let firstPageReported = false;
let drag = null;
const renderQueue = [];
const renderedLru = [];

function postMessage(type, details = {}) {
  if (window.chrome?.webview) {
    window.chrome.webview.postMessage({ type, ...details });
  }
}

function touchRendered(record) {
  const existing = renderedLru.indexOf(record);
  if (existing >= 0) {
    renderedLru.splice(existing, 1);
  }
  renderedLru.push(record);
}

function releaseRaster(record) {
  if (record.renderTask) {
    record.renderTask.cancel();
    record.renderTask = null;
  }
  record.renderedScale = 0;
  record.renderedPerspective = null;
  record.canvas.width = 1;
  record.canvas.height = 1;
}

function pruneRasters() {
  while (renderedLru.length > MAXIMUM_RETAINED_RASTERS) {
    const candidateIndex = renderedLru.findIndex(
      (record) => !record.visible && !record.renderTask,
    );
    if (candidateIndex < 0) {
      return;
    }
    const [candidate] = renderedLru.splice(candidateIndex, 1);
    releaseRaster(candidate);
  }
}

function layoutRecord(record) {
  const pageViewport = record.page.getViewport({ scale });
  const cropPlan =
    perspective === "ultra" ? record.ultraCrop : record.musicCrop;
  if (isCompactedPerspective(perspective) && cropPlan) {
    const crop = scaleMusicCrop(
      cropPlan,
      Math.ceil(pageViewport.width),
      Math.ceil(pageViewport.height),
    );
    record.element.style.width =
      `${perspective === "ultra" ? crop.ultraWidth : crop.compactWidth}px`;
    record.element.style.height =
      `${perspective === "ultra" ? crop.ultraHeight : crop.compactHeight}px`;
  } else {
    record.element.style.width = `${Math.ceil(pageViewport.width)}px`;
    record.element.style.height = `${Math.ceil(pageViewport.height)}px`;
  }
}

function renderPerspective() {
  return isCompactedPerspective(perspective)
    ? perspective
    : "standard";
}

function isCompactedPerspective(candidate) {
  return candidate === "music" || candidate === "ultra";
}

function queueRender(record) {
  if (
    record.queued ||
    record.renderTask ||
    (record.renderedScale === scale &&
      record.renderedPerspective === renderPerspective())
  ) {
    return;
  }
  record.queued = true;
  renderQueue.push({ record, generation: renderGeneration });
  pumpRenderQueue();
}

function queueVisiblePages() {
  for (const record of pages) {
    if (record.visible) {
      queueRender(record);
    }
  }
}

function pumpRenderQueue() {
  while (activeRenderCount < 2 && renderQueue.length > 0) {
    const job = renderQueue.shift();
    job.record.queued = false;
    if (
      job.generation !== renderGeneration ||
      !job.record.visible ||
      (job.record.renderedScale === scale &&
        job.record.renderedPerspective === renderPerspective())
    ) {
      continue;
    }
    void renderPage(job.record, job.generation);
  }
}

async function renderPage(record, generation) {
  activeRenderCount += 1;
  const renderScale = scale;
  const targetPerspective = renderPerspective();
  try {
    const pageViewport = record.page.getViewport({ scale: renderScale });
    const outputScale = Math.min(
      window.devicePixelRatio || 1,
      MAXIMUM_OUTPUT_SCALE,
    );
    const renderCanvas =
      targetPerspective === "standard"
        ? record.canvas
        : document.createElement("canvas");
    renderCanvas.width = Math.max(
      1,
      Math.floor(pageViewport.width * outputScale),
    );
    renderCanvas.height = Math.max(
      1,
      Math.floor(pageViewport.height * outputScale),
    );

    const context = renderCanvas.getContext("2d", { alpha: false });
    const transform =
      outputScale === 1
        ? null
        : [outputScale, 0, 0, outputScale, 0, 0];
    record.renderTask = record.page.render({
      canvasContext: context,
      transform,
      viewport: pageViewport,
    });
    await record.renderTask.promise;
    record.renderTask = null;

    if (
      generation !== renderGeneration ||
      renderScale !== scale ||
      targetPerspective !== renderPerspective()
    ) {
      releaseRaster(record);
      return;
    }

    if (targetPerspective !== "standard") {
      const cropProperty =
        targetPerspective === "ultra" ? "ultraCrop" : "musicCrop";
      if (!record[cropProperty]) {
        const raster = context.getImageData(
          0,
          0,
          renderCanvas.width,
          renderCanvas.height,
        );
        const detected = detectMusicCrop(
          raster.data,
          renderCanvas.width,
          renderCanvas.height,
          targetPerspective === "ultra"
            ? ULTRA_INK_THRESHOLD
            : undefined,
        );
        record[cropProperty] = normalizeMusicCrop(
          detected,
          renderCanvas.width,
          renderCanvas.height,
        );
      }
      const crop = scaleMusicCrop(
        record[cropProperty],
        renderCanvas.width,
        renderCanvas.height,
      );
      record.canvas.width = Math.max(
        1,
        targetPerspective === "ultra"
          ? crop.ultraWidth
          : crop.compactWidth,
      );
      record.canvas.height = Math.max(
        1,
        targetPerspective === "ultra"
          ? crop.ultraHeight
          : crop.compactHeight,
      );
      const compactContext = record.canvas.getContext("2d", { alpha: false });
      compactContext.fillStyle = "#fff";
      compactContext.fillRect(
        0,
        0,
        record.canvas.width,
        record.canvas.height,
      );
      let destinationX = 0;
      let destinationY = 0;
      for (const band of crop.bands) {
        const sourceTop =
          targetPerspective === "ultra" ? band.ultraTop : band.top;
        const bandHeight =
          targetPerspective === "ultra"
            ? band.ultraBottom - band.ultraTop
            : band.bottom - band.top;
        const sourceLeft =
          targetPerspective === "ultra" ? band.left : crop.left;
        const bandWidth =
          targetPerspective === "ultra"
            ? band.right - band.left
            : crop.compactWidth;
        compactContext.drawImage(
          renderCanvas,
          sourceLeft,
          sourceTop,
          bandWidth,
          bandHeight,
          destinationX,
          targetPerspective === "ultra" ? 0 : destinationY,
          bandWidth,
          bandHeight,
        );
        if (targetPerspective === "ultra") {
          destinationX += bandWidth;
        } else {
          destinationY += bandHeight;
        }
      }
      layoutRecord(record);
    }

    record.renderedScale = renderScale;
    record.renderedPerspective = targetPerspective;
    touchRendered(record);
    pruneRasters();

    if (!firstPageReported) {
      firstPageReported = true;
      postMessage("document-loaded", { pages: pages.length });
    }
  } catch (error) {
    record.renderTask = null;
    if (error?.name !== "RenderingCancelledException") {
      postMessage("error", {
        message: `Page ${record.index + 1} could not render: ${error}`,
      });
    }
  } finally {
    activeRenderCount -= 1;
    pumpRenderQueue();
  }
}

function createObserver() {
  observer?.disconnect();
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const record = entry.target.pageRecord;
        record.visible = entry.isIntersecting;
        if (record.visible) {
          queueRender(record);
        }
      }
      pruneRasters();
    },
    {
      root: viewport,
      rootMargin: "800px 600px",
    },
  );

  for (const record of pages) {
    observer.observe(record.element);
  }
}

async function loadDocument(documentUrl) {
  postMessage("document-loading");
  const loadingTask = pdfjsLib.getDocument({
    url: documentUrl,
    cMapUrl: "./vendor/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "./vendor/pdfjs/standard_fonts/",
    wasmUrl: "./vendor/pdfjs/wasm/",
  });
  pdfDocument = await loadingTask.promise;
  surface.replaceChildren();
  pages = [];

  for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber);
    const element = document.createElement("article");
    element.className = "page";
    element.setAttribute("aria-label", `Page ${pageNumber}`);

    const canvas = document.createElement("canvas");
    const label = document.createElement("span");
    label.className = "page-number";
    label.textContent = `${pageNumber}`;
    element.append(canvas, label);
    surface.append(element);

    const record = {
      index: pageNumber - 1,
      page,
      element,
      canvas,
      visible: false,
      queued: false,
      renderTask: null,
      renderedScale: 0,
      renderedPerspective: null,
      musicCrop: null,
      ultraCrop: null,
    };
    element.pageRecord = record;
    pages.push(record);
    layoutRecord(record);
  }

  createObserver();
  postMessage("document-ready", { pages: pages.length });
}

function setZoom(nextScale) {
  const clamped = clampScale(Number(nextScale));
  if (Math.abs(clamped - scale) < 0.0001) {
    return scale;
  }

  const center = viewportCenterRatios(viewport);
  scale = clamped;
  renderGeneration += 1;
  renderQueue.length = 0;
  renderedLru.length = 0;

  for (const record of pages) {
    record.queued = false;
    releaseRaster(record);
    layoutRecord(record);
  }

  requestAnimationFrame(() => {
    const scroll = scrollForCenterRatios(viewport, center);
    viewport.scrollTo(scroll.left, scroll.top);
    queueVisiblePages();
  });
  return scale;
}

function closestPageToViewportCenter() {
  if (pages.length === 0) {
    return null;
  }

  const viewportRect = viewport.getBoundingClientRect();
  const centerX = viewportRect.left + viewport.clientWidth / 2;
  const centerY = viewportRect.top + viewport.clientHeight / 2;
  let closest = pages[0];
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const record of pages) {
    const rect = record.element.getBoundingClientRect();
    const horizontalDistance = rect.left + rect.width / 2 - centerX;
    const verticalDistance = rect.top + rect.height / 2 - centerY;
    const distance =
      horizontalDistance * horizontalDistance +
      verticalDistance * verticalDistance;
    if (distance < closestDistance) {
      closest = record;
      closestDistance = distance;
    }
  }
  return closest;
}

function centerPage(record) {
  viewport.scrollTo({
    left:
      record.element.offsetLeft +
      record.element.offsetWidth / 2 -
      viewport.clientWidth / 2,
    top:
      record.element.offsetTop +
      record.element.offsetHeight / 2 -
      viewport.clientHeight / 2,
    behavior: "auto",
  });
}

async function analyzeMusicPage(record) {
  if (record.musicCrop && record.ultraCrop) {
    return;
  }

  const pageViewport = record.page.getViewport({
    scale: MUSIC_ANALYSIS_SCALE,
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(pageViewport.width));
  canvas.height = Math.max(1, Math.ceil(pageViewport.height));
  const context = canvas.getContext("2d", { alpha: false });
  await record.page.render({
    canvasContext: context,
    viewport: pageViewport,
  }).promise;
  const raster = context.getImageData(0, 0, canvas.width, canvas.height);
  if (!record.musicCrop) {
    record.musicCrop = normalizeMusicCrop(
      detectMusicCrop(raster.data, canvas.width, canvas.height),
      canvas.width,
      canvas.height,
    );
  }
  if (!record.ultraCrop) {
    record.ultraCrop = normalizeMusicCrop(
      detectMusicCrop(
        raster.data,
        canvas.width,
        canvas.height,
        ULTRA_INK_THRESHOLD,
      ),
      canvas.width,
      canvas.height,
    );
  }
}

async function prepareMusicPerspective(anchor, preparationId) {
  try {
    postMessage("music-analyzing", { pages: pages.length });
    let nextPage = 0;
    const analyzeNext = async () => {
      while (nextPage < pages.length) {
        const record = pages[nextPage];
        nextPage += 1;
        await analyzeMusicPage(record);
      }
    };
    await Promise.all([analyzeNext(), analyzeNext()]);

    if (
      preparationId !== musicPreparationId ||
      !isCompactedPerspective(perspective)
    ) {
      return;
    }

    for (const record of pages) {
      releaseRaster(record);
      layoutRecord(record);
    }
    requestAnimationFrame(() => {
      if (anchor) {
        centerPage(anchor);
      } else {
        viewport.scrollTo(0, 0);
      }
      createObserver();
      postMessage("music-ready", {
        pages: pages.length,
        perspective,
      });
    });
  } catch (error) {
    postMessage("error", {
      message: `Music whitespace analysis failed: ${error}`,
    });
  }
}

function setPerspective(nextPerspective) {
  const normalized = ["horizontal", "vertical", "music", "ultra"].includes(
    nextPerspective,
  )
    ? nextPerspective
    : "horizontal";
  if (normalized === perspective) {
    return perspective;
  }

  const anchor = closestPageToViewportCenter();
  const previousPerspective = perspective;
  const enteringMusic =
    !isCompactedPerspective(previousPerspective) &&
    isCompactedPerspective(normalized);
  const leavingMusic =
    isCompactedPerspective(previousPerspective) &&
    !isCompactedPerspective(normalized);
  const changesRasterKind =
    renderPerspective() !==
    (isCompactedPerspective(normalized) ? normalized : "standard");
  perspective = normalized;
  surface.dataset.perspective = perspective;
  viewport.dataset.perspective = perspective;
  if (changesRasterKind) {
    renderGeneration += 1;
    renderQueue.length = 0;
    renderedLru.length = 0;
    for (const record of pages) {
      record.queued = false;
      if (record.renderTask) {
        record.renderTask.cancel();
        record.renderTask = null;
      }
      if (!enteringMusic) {
        releaseRaster(record);
        layoutRecord(record);
      }
    }
  }
  if (enteringMusic) {
    observer?.disconnect();
    const preparationId = ++musicPreparationId;
    void prepareMusicPerspective(anchor, preparationId);
    return perspective;
  }
  if (leavingMusic) {
    musicPreparationId += 1;
  }
  requestAnimationFrame(() => {
    if (anchor) {
      centerPage(anchor);
    } else {
      viewport.scrollTo(0, 0);
    }
    createObserver();
  });
  return perspective;
}

function panBy(horizontal, vertical) {
  viewport.scrollBy({
    left: Number(horizontal) || 0,
    top: Number(vertical) || 0,
    behavior: "auto",
  });
}

function getState() {
  const horizontalOffsets = pages.map(
    (record) => record.element.offsetLeft,
  );
  const verticalOffsets = pages.map((record) => record.element.offsetTop);
  const scalePlan = (record, plan) => {
    const pageViewport = record.page.getViewport({ scale });
    return scaleMusicCrop(
      plan,
      Math.ceil(pageViewport.width),
      Math.ceil(pageViewport.height),
    );
  };
  const ultraLayouts = pages
    .filter((record) => record.ultraCrop)
    .map((record) => scalePlan(record, record.ultraCrop));
  const firstPageViewport =
    pages[0]?.page.getViewport({ scale }) ?? { height: 0 };
  const surfaceStyle = window.getComputedStyle(surface);
  const viewportStyle = window.getComputedStyle(viewport);
  return {
    pageCount: pages.length,
    perspective,
    pagesLeftToRight: pagesAreLeftToRight(horizontalOffsets),
    pagesTopToBottom: pagesAreTopToBottom(verticalOffsets),
    firstPageLeft: horizontalOffsets[0] ?? 0,
    firstPageTop: verticalOffsets[0] ?? 0,
    scale,
    renderedPages: pages.filter(
      (record) =>
        record.renderedScale === scale &&
        record.renderedPerspective === renderPerspective(),
    ).length,
    musicCompactedPages: pages.filter(
      (record) =>
        record.renderedPerspective === "music" &&
        record.musicCrop?.trimmed,
    ).length,
    ultraCompactedPages: pages.filter(
      (record) =>
        record.renderedPerspective === "ultra" &&
        record.ultraCrop?.trimmed,
    ).length,
    musicPlannedPages: pages.filter(
      (record) => record.musicCrop?.trimmed,
    ).length,
    musicAnalyzedPages: pages.filter(
      (record) => record.musicCrop && record.ultraCrop,
    ).length,
    musicSystemCount: pages.reduce(
      (total, record) =>
        total + (record.musicCrop?.bands.length ?? 0),
      0,
    ),
    ultraSystemCount: pages.reduce(
      (total, record) =>
        total + (record.ultraCrop?.bands.length ?? 0),
      0,
    ),
    ultraReducedHeightPages: pages.filter(
      (record) => {
        if (!record.musicCrop || !record.ultraCrop) {
          return false;
        }
        const musicCrop = scalePlan(record, record.musicCrop);
        const ultraCrop = scalePlan(record, record.ultraCrop);
        return ultraCrop.ultraHeight < musicCrop.compactHeight;
      },
    ).length,
    untrimmedRibbonWidth: ultraLayouts.reduce(
      (total, crop) =>
        total + crop.compactWidth * crop.bands.length,
      0,
    ),
    ultraRibbonWidth: ultraLayouts.reduce(
      (total, crop) => total + crop.ultraWidth,
      0,
    ),
    firstPageMusicBands: pages[0]?.musicCrop?.bands.length ?? 0,
    firstPageUltraBands: pages[0]?.ultraCrop?.bands.length ?? 0,
    firstPageOriginalHeight: firstPageViewport.height,
    firstPageDisplayedHeight: pages[0]?.element.offsetHeight ?? 0,
    surfaceGap: Number.parseFloat(surfaceStyle.gap) || 0,
    surfacePaddingLeft:
      Number.parseFloat(surfaceStyle.paddingLeft) || 0,
    viewportBackgroundColor: viewportStyle.backgroundColor,
    scrollLeft: viewport.scrollLeft,
    scrollTop: viewport.scrollTop,
    scrollWidth: viewport.scrollWidth,
    scrollHeight: viewport.scrollHeight,
    clientWidth: viewport.clientWidth,
    clientHeight: viewport.clientHeight,
  };
}

viewport.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !event.isPrimary) {
    return;
  }
  drag = {
    pointerId: event.pointerId,
    pointer: { x: event.clientX, y: event.clientY },
    scroll: { left: viewport.scrollLeft, top: viewport.scrollTop },
  };
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add("dragging");
  event.preventDefault();
});

viewport.addEventListener("pointermove", (event) => {
  if (!drag || event.pointerId !== drag.pointerId) {
    return;
  }
  const next = panFromDrag(
    drag.pointer,
    { x: event.clientX, y: event.clientY },
    drag.scroll,
  );
  viewport.scrollTo(next.left, next.top);
  event.preventDefault();
});

function endDrag(event) {
  if (!drag || event.pointerId !== drag.pointerId) {
    return;
  }
  if (viewport.hasPointerCapture(event.pointerId)) {
    viewport.releasePointerCapture(event.pointerId);
  }
  drag = null;
  viewport.classList.remove("dragging");
}

viewport.addEventListener("pointerup", endDrag);
viewport.addEventListener("pointercancel", endDrag);

window.pdfReader = {
  getState,
  panBy,
  setPerspective,
  setZoom,
};

const documentUrl = new URLSearchParams(window.location.search).get("file");
if (documentUrl) {
  try {
    await loadDocument(documentUrl);
  } catch (error) {
    postMessage("error", { message: `The PDF could not be loaded: ${error}` });
  }
}
postMessage("viewer-ready");
