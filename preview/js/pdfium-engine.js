import { init } from '../../vendor/pdfium/pdfium.js';

// PDFium (the engine inside Chrome's own PDF viewer) compiled to WebAssembly.
// We only use one trick: FPDF_RenderPageBitmapWithMatrix lets us rasterise an
// arbitrary rectangle of the page at an arbitrary scale, so a tile costs a few
// tens of milliseconds instead of re-replaying the whole page in JavaScript.

const FPDF_ANNOT = 0x01;
const FPDF_LCD_TEXT = 0x02;

let libPromise = null;

function wasmUrl() {
  return new URL('../../vendor/pdfium/pdfium.wasm', import.meta.url).href;
}

async function getLibrary() {
  if (!libPromise) {
    libPromise = (async () => {
      const res = await fetch(wasmUrl());
      if (!res.ok) throw new Error('PDFium 引擎載入失敗');
      const binary = await res.arrayBuffer();
      const pdfium = await init({ wasmBinary: binary });
      pdfium.FPDF_InitLibrary();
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
  }

  return {
    pageIndex: index,
    // pdf.js exposes the page box as [x0,y0,x1,y1]; several call sites read it.
    view: [0, 0, width, height],
    getViewport({ scale = 1 } = {}) {
      return { width: width * scale, height: height * scale, scale };
    },
    get widthPt() { return width; },
    get heightPt() { return height; },
    render({ canvasContext, viewport, transform }) {
      const scale = viewport && viewport.scale ? viewport.scale : 1;
      const x0 = transform ? -transform[4] / scale : 0;
      const y0 = transform ? -transform[5] / scale : 0;
      const canvas = canvasContext.canvas;
      const pw = Math.max(1, canvas.width | 0);
      const ph = Math.max(1, canvas.height | 0);
      const promise = new Promise((resolve) => {
        // Yield once so the caller can finish setting up before we block.
        setTimeout(() => {
          try { paint(canvasContext, pw, ph, x0, y0, scale); } catch (err) { console.warn('pdfium paint failed', err); }
          resolve();
        }, 0);
      });
      return { promise, cancel() {} };
    },
  };
}

// Start downloading/compiling the engine while the user is still choosing a
// file, so the first open does not pay for it.
export function warmup() {
  getLibrary().catch(() => {});
}

export async function openDocument(data) {
  const pdfium = await getLibrary();
  const raw = pdfium.pdfium;
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const ptr = raw.wasmExports.malloc(bytes.length);
  raw.HEAPU8.set(bytes, ptr);
  const docPtr = pdfium.FPDF_LoadMemDocument(ptr, bytes.length, 0);
  if (!docPtr) {
    raw.wasmExports.free(ptr);
    throw new Error('PDF 無法開啟（可能已加密或損壞）');
  }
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
        return Promise.resolve(page);
      } catch (err) {
        return Promise.reject(err);
      }
    },
    async destroy() {
      for (const page of pages.values()) {
        try { if (page.pagePtr) pdfium.FPDF_ClosePage(page.pagePtr); } catch {}
      }
      pages.clear();
      try { pdfium.FPDF_CloseDocument(docPtr); } catch {}
      try { raw.wasmExports.free(ptr); } catch {}
    },
  };
}
