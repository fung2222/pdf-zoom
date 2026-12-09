import { init } from '../../vendor/pdfium/pdfium.js';

// PDFium (the engine inside Chrome's own PDF viewer) compiled to WebAssembly.
// We only use one trick: FPDF_RenderPageBitmapWithMatrix lets us rasterise an
// arbitrary rectangle of the page at an arbitrary scale, so a tile costs a few
// tens of milliseconds instead of re-replaying the whole page in JavaScript.

const FPDF_ANNOT = 0x01;
const FPDF_LCD_TEXT = 0x02;

let libPromise = null;

// Rough stage timings, surfaced in the on-device diagnostics panel.
export const engineStats = { libMs: 0, wasmBytes: 0, lastParseMs: 0, wasmHeapMb: 0 };

function wasmUrl() {
  return new URL('../../vendor/pdfium/pdfium.wasm', import.meta.url).href;
}

async function getLibrary() {
  if (!libPromise) {
    libPromise = (async () => {
      const res = await fetch(wasmUrl());
      if (!res.ok) throw new Error('PDFium 引擎載入失敗');
      const t0 = performance.now();
      const binary = await res.arrayBuffer();
      engineStats.wasmBytes = binary.byteLength;
      const pdfium = await init({ wasmBinary: binary });
      pdfium.FPDF_InitLibrary();
      engineStats.libMs = Math.round(performance.now() - t0);
      return pdfium;
    })().catch((err) => {
      libPromise = null;
      throw err;
    });
  }
  return libPromise;
}

function makePage(pdfium, raw, docPtr, index) {
  const pagePtr = pdfium.FPDF_LoadPage(docPtr, index);
  if (!pagePtr) throw new Error('無法讀取頁面');
  const width = pdfium.FPDF_GetPageWidthF(pagePtr);
  const height = pdfium.FPDF_GetPageHeightF(pagePtr);

  const matPtr = raw.wasmExports.malloc(24);
  const clipPtr = raw.wasmExports.malloc(16);

  // Scratch bitmap reused between tiles of the same size.
  let bitmap = { w: 0, h: 0, ptr: 0 };

  function ensureBitmap(w, h) {
    if (bitmap.w === w && bitmap.h === h && bitmap.ptr) return bitmap.ptr;
    if (bitmap.ptr) pdfium.FPDFBitmap_Destroy(bitmap.ptr);
    bitmap = { w, h, ptr: pdfium.FPDFBitmap_Create(w, h, 0) };
    return bitmap.ptr;
  }

  function paint(ctx, pw, ph, x0, y0, scale) {
    const bmp = ensureBitmap(pw, ph);
    if (!bmp) return;
    pdfium.FPDFBitmap_FillRect(bmp, 0, 0, pw, ph, 0xffffffff);

    const mat = new Float32Array(raw.HEAPU8.buffer, matPtr, 6);
    mat[0] = scale; mat[1] = 0; mat[2] = 0; mat[3] = scale;
    mat[4] = -x0 * scale; mat[5] = -y0 * scale;
    const clip = new Float32Array(raw.HEAPU8.buffer, clipPtr, 4);
    clip[0] = 0; clip[1] = 0; clip[2] = pw; clip[3] = ph;

    pdfium.FPDF_RenderPageBitmapWithMatrix(bmp, pagePtr, matPtr, clipPtr, FPDF_ANNOT | FPDF_LCD_TEXT);

    const buf = pdfium.FPDFBitmap_GetBuffer(bmp);
    const stride = pdfium.FPDFBitmap_GetStride(bmp);
    const image = ctx.createImageData(pw, ph);
    const src = new Uint32Array(raw.HEAPU8.buffer, buf, pw * ph);
    const dst = new Uint32Array(image.data.buffer);
    const rowWords = stride >> 2;
    for (let y = 0; y < ph; y++) {
      const sOff = y * rowWords;
      const dOff = y * pw;
      for (let x = 0; x < pw; x++) {
        const v = src[sOff + x];
        // PDFium gives BGRA bytes; ImageData wants RGBA.
        dst[dOff + x] = (v & 0xff00ff00) | ((v & 0xff) << 16) | ((v >> 16) & 0xff);
      }
    }
    ctx.putImageData(image, 0, 0);
    engineStats.wasmHeapMb = +(raw.HEAPU8.length / 1048576).toFixed(1);
  }

  let disposed = false;
  let textCache = null;

  const page = {
    pagePtr,
    pageIndex: index,
    // pdf.js exposes the page box as [x0,y0,x1,y1]; several call sites read it.
    view: [0, 0, width, height],
    getViewport({ scale = 1 } = {}) {
      return { width: width * scale, height: height * scale, scale };
    },
    isDisposed: () => disposed,
    get widthPt() { return width; },
    get heightPt() { return height; },
    render({ canvasContext, viewport, transform }) {
      if (disposed) return { promise: Promise.resolve(), cancel() {} };
      const scale = viewport && viewport.scale ? viewport.scale : 1;
      const x0 = transform ? -transform[4] / scale : 0;
      const y0 = transform ? -transform[5] / scale : 0;
      const canvas = canvasContext.canvas;
      const pw = Math.max(1, canvas.width | 0);
      const ph = Math.max(1, canvas.height | 0);
      const promise = new Promise((resolve) => {
        // Yield once so the caller can finish setting up before we block.
        setTimeout(() => {
          if (disposed) { resolve(); return; }   // page was closed while queued
          try { paint(canvasContext, pw, ph, x0, y0, scale); } catch (err) { console.warn('pdfium paint failed', err); }
          resolve();
        }, 0);
      });
      return { promise, cancel() {} };
    },
    // Text layer for the in-document search: PDFium returns one UTF-16 code
    // unit per character plus a box in page points, which is all the highlighter
    // needs. Cached because re-extracting a 150k-operator sheet is not free.
    getText() {
      if (textCache) return textCache;
      if (disposed) return { text: '', boxes: [] };
      const tp = pdfium.FPDFText_LoadPage(pagePtr);
      if (!tp) {
        textCache = { text: '', boxes: [] };
        return textCache;
      }
      let out = { text: '', boxes: [] };
      try {
        const count = pdfium.FPDFText_CountChars(tp);
        if (count > 0) {
          const ptr = raw.wasmExports.malloc((count + 1) * 2);
          const got = pdfium.FPDFText_GetText(tp, 0, count, ptr);
          const units = new Uint16Array(count);
          for (let i = 0; i < count; i++) units[i] = raw.HEAPU16[(ptr >> 1) + i];
          let text = '';
          const step = 8192;
          for (let i = 0; i < count; i += step) {
            text += String.fromCharCode.apply(null, units.subarray(i, Math.min(count, i + step)));
          }
          raw.wasmExports.free(ptr);
          const boxPtr = raw.wasmExports.malloc(32);
          const boxes = new Float64Array(count * 4);
          for (let i = 0; i < count; i++) {
            const ok = pdfium.FPDFText_GetCharBox(tp, i, boxPtr, boxPtr + 8, boxPtr + 16, boxPtr + 24);
            if (!ok) continue;
            const dv = new DataView(raw.HEAPU8.buffer, boxPtr, 32);
            const left = dv.getFloat64(0, true);
            const right = dv.getFloat64(8, true);
            const bottom = dv.getFloat64(16, true);
            const top = dv.getFloat64(24, true);
            boxes[i * 4] = left;
            boxes[i * 4 + 1] = height - top;
            boxes[i * 4 + 2] = right;
            boxes[i * 4 + 3] = height - bottom;
          }
          raw.wasmExports.free(boxPtr);
          out = { text, boxes, count: got };
        }
      } catch (err) {
        console.warn('text extract failed', err);
      }
      try { pdfium.FPDFText_ClosePage(tp); } catch {}
      textCache = out;
      return textCache;
    },
    // Everything allocated for this page: scratch bitmap, the matrix/clip
    // buffers, and the PDFium page handle itself.
    dispose() {
      if (disposed) return;
      disposed = true;
      textCache = null;
      try { if (bitmap.ptr) pdfium.FPDFBitmap_Destroy(bitmap.ptr); } catch {}
      bitmap = { w: 0, h: 0, ptr: 0 };
      try { raw.wasmExports.free(matPtr); } catch {}
      try { raw.wasmExports.free(clipPtr); } catch {}
      try { pdfium.FPDF_ClosePage(pagePtr); } catch {}
    },
  };
  return page;
}

// Start downloading/compiling the engine while the user is still choosing a
// file, so the first open does not pay for it.
export function warmup() {
  getLibrary().catch(() => {});
}

export async function openDocument(data) {
  const pdfium = await getLibrary();
  const parseStart = performance.now();
  const raw = pdfium.pdfium;
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const ptr = raw.wasmExports.malloc(bytes.length);
  raw.HEAPU8.set(bytes, ptr);
  const docPtr = pdfium.FPDF_LoadMemDocument(ptr, bytes.length, 0);
  if (!docPtr) {
    raw.wasmExports.free(ptr);
    throw new Error('PDF 無法開啟（可能已加密或損壞）');
  }
  engineStats.lastParseMs = Math.round(performance.now() - parseStart);
  const numPages = pdfium.FPDF_GetPageCount(docPtr);
  const pages = new Map();

  return {
    numPages,
    getPage(n) {
      const index = Math.max(0, Math.min(numPages - 1, (n | 0) - 1));
      if (pages.has(index)) return Promise.resolve(pages.get(index));
      try {
        const page = makePage(pdfium, raw, docPtr, index);
        pages.set(index, page);
        // Keep a few pages warm for page turning, but do not hold every page of
        // a 200-page drawing open with its bitmap.
        while (pages.size > 4) {
          const oldest = pages.keys().next().value;
          const stale = pages.get(oldest);
          pages.delete(oldest);
          if (stale && stale.dispose) stale.dispose();
        }
        return Promise.resolve(page);
      } catch (err) {
        return Promise.reject(err);
      }
    },
    async destroy() {
      for (const page of pages.values()) {
        try { if (page.dispose) page.dispose(); } catch {}
      }
      pages.clear();
      try { pdfium.FPDF_CloseDocument(docPtr); } catch {}
      try { raw.wasmExports.free(ptr); } catch {}
    },
  };
}
