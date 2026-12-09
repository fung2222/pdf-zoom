package com.fung2222.pdfzoom

import android.content.Context
import android.net.Uri
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.webkit.JavascriptInterface
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream

/**
 * The web layer never touches a bitmap: the PDF is streamed into a temp file,
 * rendered by Android's own PDFium (PdfRenderer), and each tile comes back as a
 * JPEG so the existing canvas tiling code in js/app.js works unchanged.
 */
class PdfBridge(context: Context) {

    private val appContext = context.applicationContext

    private var sink: FileOutputStream? = null
    private var staging: File? = null
    private var descriptor: ParcelFileDescriptor? = null
    private var renderer: PdfRenderer? = null
    // LRU page handles: the oldest is closed, never the one being rendered.
    private val openPages = object : LinkedHashMap<Int, PdfRenderer.Page>(4, 0.75f, true) {}
    private var scratch: Bitmap? = null
    private val jpegOut = ByteArrayOutputStream(256 * 1024)

    private fun reusableBitmap(w: Int, h: Int): Bitmap {
        val current = scratch
        if (current != null && current.width == w && current.height == h && !current.isRecycled) return current
        try { current?.recycle() } catch (_: Throwable) {}
        val fresh = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        scratch = fresh
        return fresh
    }

    @JavascriptInterface
    @Synchronized
    fun beginDocument(sizeBytes: Int): Boolean {
        closeQuietly()
        return try {
            staging = File.createTempFile("pdfzoom-", ".pdf", appContext.cacheDir)
            sink = FileOutputStream(staging)
            sizeBytes >= 0
        } catch (err: Exception) {
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun appendChunk(base64: String): Boolean {
        val out = sink ?: return false
        return try {
            out.write(Base64.decode(base64, Base64.DEFAULT))
            true
        } catch (err: Exception) {
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun endDocument(): Boolean {
        val file = staging ?: return false
        try { sink?.close() } catch (_: Exception) {}
        sink = null
        return try {
            val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
            descriptor = pfd
            renderer = PdfRenderer(pfd)
            true
        } catch (err: Exception) {
            closeQuietly()
            false
        }
    }

    // ---- files handed over by WhatsApp / Files ("open with") ----

    private var incoming: File? = null
    private var incomingName: String = ""

    /**
     * Copies the handed-over PDF into cache. Deliberately NOT @Synchronized: the
     * copy can take seconds and the same lock guards renderTile.
     */
    fun stageIncoming(uri: Uri, resolver: android.content.ContentResolver): Boolean {
        // A fresh file every time: reusing one name meant the second share
        // deleted the file it had just written.
        val file = try {
            File.createTempFile("incoming-", ".pdf", appContext.cacheDir)
        } catch (err: Exception) {
            return false
        }
        try {
            val input = resolver.openInputStream(uri) ?: run { file.delete(); return false }
            input.use { source ->
                file.outputStream().use { out -> source.copyTo(out, 256 * 1024) }
            }
        } catch (err: Exception) {
            file.delete()
            return false
        }
        val name = queryName(resolver, uri) ?: "document.pdf"
        synchronized(this) {
            val previous = incoming
            incoming = file
            incomingName = name
            previous?.takeIf { it != file }?.delete()
        }
        return true
    }

    private fun queryName(resolver: android.content.ContentResolver, uri: Uri): String? {
        return try {
            resolver.query(uri, null, null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) cursor.getString(idx) else null
            }
        } catch (err: Exception) {
            uri.lastPathSegment
        }
    }

    /** The staged file, streamed straight to the WebView (no base64 hop). */
    @Synchronized
    fun incomingFile(): File? = incoming?.takeIf { it.exists() }

    @JavascriptInterface
    @Synchronized
    fun pendingName(): String = incomingName

    @JavascriptInterface
    @Synchronized
    fun pendingSize(): Int = incoming?.length()?.toInt() ?: 0

    /** Returns a base64 slice of the handed-over file, so JS can pull it in pieces. */
    @JavascriptInterface
    @Synchronized
    fun pendingChunk(offset: Int, length: Int): String {
        val file = incoming ?: return ""
        return try {
            java.io.RandomAccessFile(file, "r").use { raf ->
                raf.seek(offset.toLong())
                val take = minOf(length, (file.length() - offset).toInt())
                if (take <= 0) return ""
                val buf = ByteArray(take)
                raf.readFully(buf)
                Base64.encodeToString(buf, Base64.NO_WRAP)
            }
        } catch (err: Exception) {
            ""
        }
    }

    @JavascriptInterface
    @Synchronized
    fun clearPending() {
        try { incoming?.delete() } catch (_: Exception) {}
        incoming = null
        incomingName = ""
    }

    @JavascriptInterface
    @Synchronized
    fun pageCount(): Int = renderer?.pageCount ?: 0

    @JavascriptInterface
    @Synchronized
    fun pageSize(index: Int): String {
        val page = page(index) ?: return "{\"width\":0,\"height\":0}"
        return "{\"width\":${page.width},\"height\":${page.height}}"
    }

    /**
     * Rasterise one rectangle of a page. `x`/`y` are page points, `scale` is
     * pixels per point; the result is a base64 JPEG of exactly w×h pixels.
     */
    @JavascriptInterface
    @Synchronized
    fun renderTile(index: Int, x: Float, y: Float, scale: Float, w: Int, h: Int): String {
        // The page asks for canvas.width/height; a bogus value would allocate a
        // giant bitmap and kill the process.
        if (w <= 0 || h <= 0 || w.toLong() * h.toLong() > 4_000_000L) return ""
        val page = page(index) ?: return ""
        return try {
            val bitmap = reusableBitmap(w, h)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            val matrix = Matrix()
            matrix.setScale(scale, scale)
            matrix.postTranslate(-x * scale, -y * scale)
            page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            jpegOut.reset()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 80, jpegOut)
            Base64.encodeToString(jpegOut.toByteArray(), Base64.NO_WRAP)
        } catch (err: Throwable) {
            if (err is OutOfMemoryError) {
                try { scratch?.recycle() } catch (_: Throwable) {}
                scratch = null
            }
            ""
        }
    }

    @JavascriptInterface
    @Synchronized
    fun closeDocument() {
        closeQuietly()
    }

    private fun page(index: Int): PdfRenderer.Page? {
        val renderer = renderer ?: return null
        openPages[index]?.let { return it }
        return try {
            val page = renderer.openPage(index)
            openPages[index] = page
            while (openPages.size > 4) {
                val victim = openPages.keys.firstOrNull { it != index } ?: break
                openPages.remove(victim)?.close()
            }
            page
        } catch (err: Exception) {
            null
        }
    }

    private fun closeQuietly() {
        for (page in openPages.values) {
            try { page.close() } catch (_: Exception) {}
        }
        openPages.clear()
        try { scratch?.recycle() } catch (_: Throwable) {}
        scratch = null
        try { renderer?.close() } catch (_: Exception) {}
        renderer = null
        try { descriptor?.close() } catch (_: Exception) {}
        descriptor = null
        try { sink?.close() } catch (_: Exception) {}
        sink = null
        try { staging?.delete() } catch (_: Exception) {}
        staging = null
    }
}
