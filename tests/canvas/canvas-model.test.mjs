import assert from "node:assert/strict";
import test from "node:test";

import {
  MAXIMUM_SCALE,
  MINIMUM_SCALE,
  clampScale,
  pagesAreLeftToRight,
  pagesAreTopToBottom,
  panFromDrag,
  scrollForCenterRatios,
  viewportCenterRatios,
} from "../../src/PdfReader/wwwroot/canvas-model.mjs";

test("Canvas scale is finite and bounded", () => {
  assert.equal(clampScale(-10), MINIMUM_SCALE);
  assert.equal(clampScale(99), MAXIMUM_SCALE);
  assert.equal(clampScale(Number.NaN), 1);
  assert.equal(clampScale(1.5), 1.5);
});

test("grab dragging moves the Canvas opposite the pointer", () => {
  assert.deepEqual(
    panFromDrag(
      { x: 100, y: 100 },
      { x: 70, y: 40 },
      { left: 250, top: 400 },
    ),
    { left: 280, top: 460 },
  );
});

test("grab dragging never produces negative scroll positions", () => {
  assert.deepEqual(
    panFromDrag(
      { x: 10, y: 10 },
      { x: 1000, y: 1000 },
      { left: 5, top: 5 },
    ),
    { left: 0, top: 0 },
  );
});

test("zoom center ratios restore the same document position", () => {
  const before = {
    scrollLeft: 300,
    scrollTop: 900,
    scrollWidth: 1600,
    scrollHeight: 3200,
    clientWidth: 800,
    clientHeight: 600,
  };
  const ratios = viewportCenterRatios(before);
  const after = scrollForCenterRatios(
    {
      scrollWidth: 2400,
      scrollHeight: 4800,
      clientWidth: 800,
      clientHeight: 600,
    },
    ratios,
  );
  assert.deepEqual(after, { left: 650, top: 1500 });
});

test("page offsets must increase from page 1 toward the right", () => {
  assert.equal(pagesAreLeftToRight([40, 676, 1312, 1948]), true);
  assert.equal(pagesAreLeftToRight([40, 676, 500, 1948]), false);
});

test("vertical perspective offsets increase from page 1 downward", () => {
  assert.equal(pagesAreTopToBottom([32, 898, 1764, 2630]), true);
  assert.equal(pagesAreTopToBottom([32, 898, 700, 2630]), false);
});
