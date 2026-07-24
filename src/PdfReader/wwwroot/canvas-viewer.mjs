import * as pdfjsLib from "./vendor/pdfjs/build/pdf.mjs";
import {
  clampScale,
  pagesAreLeftToRight,
  pagesAreTopToBottom,
  panFromDrag,
  scrollForCenterRatios,
  viewportCenterRatios,
} from "./canvas-model.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "./vendor/pdfjs/build/pdf.worker.mjs";

const viewport = document.querySelector("#viewport");
const surface = document.querySelector("#surface");
const MAXIMUM_RETAINED_RASTERS = 12;
const MAXIMUM_OUTPUT_SCALE = 2;

let pdfDocument = null;
let scale = 1;
let perspective = "horizontal";
let pages = [];
let observer = null;
let renderGeneration = 0;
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
  record.element.style.width = `${Math.ceil(pageViewport.width)}px`;
  record.element.style.height = `${Math.ceil(pageViewport.height)}px`;
}

function queueRender(record) {
  if (
    record.queued ||
    record.renderTask ||
    record.renderedScale === scale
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
      job.record.renderedScale === scale
    ) {
      continue;
    }
    void renderPage(job.record, job.generation);
  }
}

async function renderPage(record, generation) {
  activeRenderCount += 1;
  const renderScale = scale;
  try {
    const pageViewport = record.page.getViewport({ scale: renderScale });
    const outputScale = Math.min(
      window.devicePixelRatio || 1,
      MAXIMUM_OUTPUT_SCALE,
    );
    record.canvas.width = Math.max(
      1,
      Math.floor(pageViewport.width * outputScale),
    );
    record.canvas.height = Math.max(
      1,
      Math.floor(pageViewport.height * outputScale),
    );

    const context = record.canvas.getContext("2d", { alpha: false });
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

    if (generation !== renderGeneration || renderScale !== scale) {
      releaseRaster(record);
      return;
    }

    record.renderedScale = renderScale;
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

function setPerspective(nextPerspective) {
  const normalized =
    nextPerspective === "vertical" ? "vertical" : "horizontal";
  if (normalized === perspective) {
    return perspective;
  }

  const anchor = closestPageToViewportCenter();
  perspective = normalized;
  surface.dataset.perspective = perspective;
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
  return {
    pageCount: pages.length,
    perspective,
    pagesLeftToRight: pagesAreLeftToRight(horizontalOffsets),
    pagesTopToBottom: pagesAreTopToBottom(verticalOffsets),
    firstPageLeft: horizontalOffsets[0] ?? 0,
    firstPageTop: verticalOffsets[0] ?? 0,
    scale,
    renderedPages: pages.filter((record) => record.renderedScale === scale)
      .length,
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
