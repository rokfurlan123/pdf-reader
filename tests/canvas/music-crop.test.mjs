import assert from "node:assert/strict";
import test from "node:test";

import {
  detectMusicCrop,
  normalizeMusicCrop,
  scaleMusicCrop,
} from "../../src/PdfReader/wwwroot/music-crop.mjs";

function whiteRaster(width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  pixels.fill(255);
  return pixels;
}

function fillInk(pixels, width, left, top, right, bottom) {
  fillColor(pixels, width, left, top, right, bottom, 0);
}

function fillColor(
  pixels,
  width,
  left,
  top,
  right,
  bottom,
  value,
) {
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * width + x) * 4;
      pixels[offset] = value;
      pixels[offset + 1] = value;
      pixels[offset + 2] = value;
      pixels[offset + 3] = 255;
    }
  }
}

test("music crop removes page borders and a large internal blank band", () => {
  const pixels = whiteRaster(100, 120);
  fillInk(pixels, 100, 20, 10, 80, 35);
  fillInk(pixels, 100, 20, 85, 80, 110);

  const crop = detectMusicCrop(pixels, 100, 120);
  assert.equal(crop.bands.length, 2);
  assert.ok(crop.left < 20);
  assert.ok(crop.right > 80);
  assert.ok(crop.compactWidth < 100);
  assert.ok(crop.compactHeight < 120);
  assert.ok(crop.compactWidth <= 64);
  assert.ok(crop.compactHeight <= 56);
  assert.equal(crop.trimmed, true);
});

test("music crop keeps nearby ink rows in one musical system", () => {
  const pixels = whiteRaster(100, 100);
  fillInk(pixels, 100, 10, 20, 90, 35);
  fillInk(pixels, 100, 10, 40, 90, 55);

  const crop = detectMusicCrop(pixels, 100, 100);
  assert.equal(crop.bands.length, 1);
});

test("blank pages remain readable instead of collapsing to zero", () => {
  const crop = detectMusicCrop(whiteRaster(80, 120), 80, 120);
  assert.equal(crop.trimmed, false);
  assert.equal(crop.compactWidth, 80);
  assert.equal(crop.compactHeight, 120);
});

test("normalized crop plans scale to a new render resolution", () => {
  const pixels = whiteRaster(100, 100);
  fillInk(pixels, 100, 20, 20, 80, 80);
  const detected = detectMusicCrop(pixels, 100, 100);
  const normalized = normalizeMusicCrop(detected, 100, 100);
  const scaled = scaleMusicCrop(normalized, 200, 300);

  assert.equal(scaled.left, detected.left * 2);
  assert.equal(scaled.right, detected.right * 2);
  assert.equal(scaled.bands[0].top, detected.bands[0].top * 3);
  assert.equal(
    scaled.bands[0].ultraTop,
    detected.bands[0].ultraTop * 3,
  );
  assert.ok(
    Math.abs(
      scaled.bands[0].bottom - detected.bands[0].bottom * 3,
    ) <= 1,
  );
});

test("per-system bounds remove horizontal waste in an ultra ribbon", () => {
  const pixels = whiteRaster(120, 140);
  fillInk(pixels, 120, 10, 10, 55, 45);
  fillInk(pixels, 120, 65, 95, 110, 130);

  const crop = detectMusicCrop(pixels, 120, 140);
  const untrimmedRibbonWidth = crop.compactWidth * crop.bands.length;

  assert.equal(crop.bands.length, 2);
  assert.ok(crop.bands[0].right < crop.bands[1].right);
  assert.ok(crop.bands[0].left < crop.bands[1].left);
  assert.ok(crop.ultraWidth < untrimmedRibbonWidth);
  assert.ok(crop.ultraHeight < crop.compactHeight);
});

test("ultra analysis ignores pale watermark ink between systems", () => {
  const pixels = whiteRaster(120, 140);
  fillInk(pixels, 120, 10, 10, 110, 45);
  fillInk(pixels, 120, 10, 95, 110, 130);
  fillColor(pixels, 120, 50, 40, 70, 100, 180);

  const musicCrop = detectMusicCrop(pixels, 120, 140);
  const ultraCrop = detectMusicCrop(pixels, 120, 140, 160);

  assert.equal(musicCrop.bands.length, 1);
  assert.equal(ultraCrop.bands.length, 2);
  assert.ok(ultraCrop.ultraHeight < musicCrop.compactHeight);
});

test("ultra analysis ignores a sparse dark bridge between systems", () => {
  const pixels = whiteRaster(120, 140);
  fillInk(pixels, 120, 10, 10, 110, 45);
  fillInk(pixels, 120, 10, 95, 110, 130);
  fillInk(pixels, 120, 60, 40, 61, 100);

  const ultraCrop = detectMusicCrop(pixels, 120, 140, 160);

  assert.equal(ultraCrop.bands.length, 2);
});
