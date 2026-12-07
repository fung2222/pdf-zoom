// Two rendering back-ends behind one interface:
//   • PWA   → PDFium compiled to WebAssembly (loaded lazily, 4.6MB)
//   • Play  → the native Android PDFium through a WebView bridge (`window.NativePdf`)
// The rest of the app only ever calls openDocument() / getViewport() / render().

const bridge = (typeof window !== 'undefined' && window.NativePdf) ? window.NativePdf : null;

export const usingNative = !!bridge;

// Live view of the wasm engine's counters. When the native bridge is in use the
// wasm module is never loaded, so these simply stay at zero.
export const engineStats = { libMs: 0, wasmBytes: 0, lastParseMs: 0, wasmHeapMb: 0 };

let pdfiumPromise = null;
function loadPdfium() {
  if (!pdfiumPromise) {
    pdfiumPromise = import('./pdfium-engine.js').then((mod) => {
      for (const key of Object.keys(engineStats)) {
        Object.defineProperty(engineStats, key, {
          get: () => mod.engineStats[key],
          enumerable: true,
          configurable: true,
        });
      }
      return mod;
    });
  }
  return pdfiumPromise;
}

export function warmup() {
  if (bridge) return;
  loadPdfium().then((mod) => mod.warmup()).catch(() => {});
}

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function decodeBase64(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Android's PdfRenderer can only draw. For text search we lazily load the wasm
// PDFium build (bundled in the APK) and read the text layer from a second copy of
// the same bytes; it is closed as soon as the find bar is dismissed.
let textDocPromise = null;
let textBytes = null;

async function textLayerFor(index) {
  if (!textBytes) return null;
  if (!textDocPromise) {
    textDocPromise = (async () => {
      const mod = await import('./pdfium-engine.js');
      return mod.openDocument(textBytes.slice(0));
    })();
  }
  const doc = await textDocPromise;
  const page = await doc.getPage(index + 1);
  return page.getText ? page.getText() : null;
}

export async function releaseTextEngine() {
  const pending = textDocPromise;
  textDocPromise = null;
  textBytes = null;
  if (!pending) return;
  try {
    const doc = await pending;
    if (doc && doc.destroy) await doc.destroy();
  } catch { /* ignore */ }
}

async function openNative(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  textBytes = bytes;
  const CHUNK = 512 * 1024;

  if (!bridge.beginDocument(bytes.length)) throw new Error('原生引擎未能建立文件');
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    const slice = bytes.subarray(offset, Math.min(bytes.length, offset + CHUNK));
    if (!bridge.appendChunk(toBase64(slice))) throw new Error('寫入 PDF 失敗');
  }
  if (!bridge.endDocument()) throw new Error('PDF 無法開啟（可能已加密或損壞）');

  const numPages = Number(bridge.pageCount());

  function makePage(index) {
    const size = JSON.parse(bridge.pageSize(index));
    const width = size.width;
    const height = size.height;
    return {
      pageIndex: index,
      view: [0, 0, width, height],
      getViewport({ scale = 1 } = {}) {
        return { width: width * scale, height: height * scale, scale };
      },
      // Text comes from wasm; drawing stays native.
      getText() {
        return textLayerFor(index);
      },
      render({ canvasContext, viewport, transform }) {
        const scale = viewport && viewport.scale ? viewport.scale : 1;
        const x0 = transform ? -transform[4] / scale : 0;
        const y0 = transform ? -transform[5] / scale : 0;
        const canvas = canvasContext.canvas;
        const pw = Math.max(1, canvas.width | 0);
        const ph = Math.max(1, canvas.height | 0);
        const promise = (async () => {
          try {
            const b64 = bridge.renderTile(index, x0, y0, scale, pw, ph);
            if (!b64) return;
            const blob = new Blob([decodeBase64(b64)], { type: 'image/jpeg' });
            const bmp = await createImageBitmap(blob);
            canvasContext.drawImage(bmp, 0, 0);
            if (bmp.close) bmp.close();
          } catch (err) {
            console.warn('native tile failed', err);
          }
        })();
        return { promise, cancel() {} };
      },
    };
  }

  return {
    numPages,
    getPage(n) {
      const index = Math.max(0, Math.min(numPages - 1, (n | 0) - 1));
      try {
        return Promise.resolve(makePage(index));
      } catch (err) {
        return Promise.reject(err);
      }
    },
    async destroy() {
      try { bridge.closeDocument(); } catch { /* ignore */ }
    },
  };
}

export async function openDocument(data) {
  if (bridge) return openNative(data);
  const mod = await loadPdfium();
  return mod.openDocument(data);
}
