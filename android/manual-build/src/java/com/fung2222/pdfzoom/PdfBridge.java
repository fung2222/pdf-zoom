package com.fung2222.pdfzoom;

import android.content.Context;
import android.net.Uri;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;

/**
 * Pure-Java port of PdfBridge.kt for the manual (no-Gradle) APK build.
 *
 * The web layer never touches a bitmap: the PDF is streamed into a temp file,
 * rendered by Android's own PDFium (PdfRenderer), and each tile comes back as
 * a JPEG so the existing canvas tiling code in js/app.js works unchanged.
 */
public class PdfBridge {

    private final Context appContext;

    private FileOutputStream sink;
    private File staging;
    private ParcelFileDescriptor descriptor;
    private PdfRenderer renderer;
    // LRU page handles: the oldest is closed, never the one being rendered.
    private final java.util.LinkedHashMap<Integer, PdfRenderer.Page> openPages =
            new java.util.LinkedHashMap<Integer, PdfRenderer.Page>(4, 0.75f, true) {
            };
    private Bitmap scratch;
    private final ByteArrayOutputStream jpegOut = new ByteArrayOutputStream(256 * 1024);

    public PdfBridge(Context context) {
        appContext = context.getApplicationContext();
    }

    private synchronized Bitmap reusableBitmap(int w, int h) {
        if (scratch != null && scratch.getWidth() == w && scratch.getHeight() == h && !scratch.isRecycled()) {
            return scratch;
        }
        try {
            if (scratch != null) scratch.recycle();
        } catch (Throwable ignored) {
        }
        Bitmap fresh = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        scratch = fresh;
        return fresh;
    }

    @JavascriptInterface
    public synchronized boolean beginDocument(int sizeBytes) {
        closeQuietly();
        try {
            staging = File.createTempFile("pdfzoom-", ".pdf", appContext.getCacheDir());
            sink = new FileOutputStream(staging);
            return sizeBytes >= 0;
        } catch (Exception err) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean appendChunk(String base64) {
        FileOutputStream out = sink;
        if (out == null) return false;
        try {
            out.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (Exception err) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean endDocument() {
        File file = staging;
        if (file == null) return false;
        try {
            if (sink != null) sink.close();
        } catch (Exception ignored) {
        }
        sink = null;
        try {
            ParcelFileDescriptor pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
            descriptor = pfd;
            renderer = new PdfRenderer(pfd);
            return true;
        } catch (Exception err) {
            closeQuietly();
            return false;
        }
    }

    // ---- files handed over by WhatsApp / Files ("open with") ----

    private File incoming;
    private String incomingName = "";

    /**
     * Copies the handed-over PDF into cache. Deliberately NOT synchronized: the
     * copy can take seconds and the same lock guards renderTile.
     * A fresh file every time: reusing one name meant the second share
     * deleted the file it had just written.
     */
    public boolean stageIncoming(Uri uri, android.content.ContentResolver resolver) {
        File file;
        try {
            file = File.createTempFile("incoming-", ".pdf", appContext.getCacheDir());
        } catch (Exception err) {
            return false;
        }
        try {
            java.io.InputStream input = resolver.openInputStream(uri);
            if (input == null) {
                file.delete();
                return false;
            }
            try {
                FileOutputStream out = new FileOutputStream(file);
                try {
                    byte[] buf = new byte[256 * 1024];
                    int n;
                    while ((n = input.read(buf)) >= 0) out.write(buf, 0, n);
                } finally {
                    out.close();
                }
            } finally {
                input.close();
            }
        } catch (Exception err) {
            file.delete();
            return false;
        }
        String name = queryName(resolver, uri);
        if (name == null) name = "document.pdf";
        synchronized (this) {
            File previous = incoming;
            incoming = file;
            incomingName = name;
            if (previous != null && !previous.equals(file)) previous.delete();
        }
        return true;
    }

    private static String queryName(android.content.ContentResolver resolver, Uri uri) {
        try {
            android.database.Cursor cursor = resolver.query(uri, null, null, null, null);
            if (cursor == null) return uri.getLastPathSegment();
            try {
                int idx = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (idx >= 0 && cursor.moveToFirst()) return cursor.getString(idx);
                return null;
            } finally {
                cursor.close();
            }
        } catch (Exception err) {
            return uri.getLastPathSegment();
        }
    }

    /** The staged file, streamed straight to the WebView (no base64 hop). */
    public synchronized File incomingFile() {
        File f = incoming;
        return (f != null && f.exists()) ? f : null;
    }

    @JavascriptInterface
    public synchronized String pendingName() {
        return incomingName;
    }

    @JavascriptInterface
    public synchronized int pendingSize() {
        File f = incoming;
        return f != null ? (int) f.length() : 0;
    }

    /** Returns a base64 slice of the handed-over file, so JS can pull it in pieces. */
    @JavascriptInterface
    public synchronized String pendingChunk(int offset, int length) {
        File file = incoming;
        if (file == null) return "";
        try {
            RandomAccessFile raf = new RandomAccessFile(file, "r");
            try {
                raf.seek((long) offset);
                int take = (int) Math.min((long) length, file.length() - (long) offset);
                if (take <= 0) return "";
                byte[] buf = new byte[take];
                raf.readFully(buf);
                return Base64.encodeToString(buf, Base64.NO_WRAP);
            } finally {
                raf.close();
            }
        } catch (Exception err) {
            return "";
        }
    }

    @JavascriptInterface
    public synchronized void clearPending() {
        try {
            if (incoming != null) incoming.delete();
        } catch (Exception ignored) {
        }
        incoming = null;
        incomingName = "";
    }

    @JavascriptInterface
    public synchronized int pageCount() {
        return renderer != null ? renderer.getPageCount() : 0;
    }

    @JavascriptInterface
    public synchronized String pageSize(int index) {
        PdfRenderer.Page page = page(index);
        if (page == null) return "{\"width\":0,\"height\":0}";
        return "{\"width\":" + page.getWidth() + ",\"height\":" + page.getHeight() + "}";
    }

    /**
     * Rasterise one rectangle of a page. x/y are page points, scale is
     * pixels per point; the result is a base64 JPEG of exactly w x h pixels.
     * The page asks for canvas.width/height; a bogus value would allocate a
     * giant bitmap and kill the process.
     */
    @JavascriptInterface
    public synchronized String renderTile(int index, float x, float y, float scale, int w, int h) {
        if (w <= 0 || h <= 0 || (long) w * (long) h > 4_000_000L) return "";
        PdfRenderer.Page page = page(index);
        if (page == null) return "";
        try {
            Bitmap bitmap = reusableBitmap(w, h);
            Canvas canvas = new Canvas(bitmap);
            canvas.drawColor(Color.WHITE);
            Matrix matrix = new Matrix();
            matrix.setScale(scale, scale);
            matrix.postTranslate(-x * scale, -y * scale);
            page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            jpegOut.reset();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 80, jpegOut);
            return Base64.encodeToString(jpegOut.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable err) {
            if (err instanceof OutOfMemoryError) {
                try {
                    if (scratch != null) scratch.recycle();
                } catch (Throwable ignored) {
                }
                scratch = null;
            }
            return "";
        }
    }

    @JavascriptInterface
    public synchronized void closeDocument() {
        closeQuietly();
    }

    private PdfRenderer.Page page(int index) {
        PdfRenderer r = renderer;
        if (r == null) return null;
        PdfRenderer.Page cached = openPages.get(index);
        if (cached != null) return cached;
        try {
            PdfRenderer.Page page = r.openPage(index);
            openPages.put(index, page);
            while (openPages.size() > 4) {
                Integer victim = null;
                for (Integer key : openPages.keySet()) {
                    if (key != index) {
                        victim = key;
                        break;
                    }
                }
                if (victim == null) break;
                PdfRenderer.Page old = openPages.remove(victim);
                if (old != null) old.close();
            }
            return page;
        } catch (Exception err) {
            return null;
        }
    }

    private void closeQuietly() {
        for (PdfRenderer.Page page : openPages.values()) {
            try {
                page.close();
            } catch (Exception ignored) {
            }
        }
        openPages.clear();
        try {
            if (scratch != null) scratch.recycle();
        } catch (Throwable ignored) {
        }
        scratch = null;
        try {
            if (renderer != null) renderer.close();
        } catch (Exception ignored) {
        }
        renderer = null;
        try {
            if (descriptor != null) descriptor.close();
        } catch (Exception ignored) {
        }
        descriptor = null;
        try {
            if (sink != null) sink.close();
        } catch (Exception ignored) {
        }
        sink = null;
        try {
            if (staging != null) staging.delete();
        } catch (Exception ignored) {
        }
        staging = null;
    }
}
