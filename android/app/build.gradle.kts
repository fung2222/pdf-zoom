plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.fung2222.pdfzoom"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.fung2222.pdfzoom"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}

// The web app lives at the repository root; the shell serves it from assets so
// the app works offline and does not depend on GitHub Pages.
val webRoot = rootProject.projectDir.parentFile
val syncWebAssets by tasks.registering(Copy::class) {
    from(webRoot) {
        include(
            "index.html",
            "manifest.webmanifest",
            "sw.js",
            "css/**",
            "js/**",
            "icons/**",
        )
        // the native shell renders through PdfRenderer, so the 4.6MB wasm build
        // and the pdf.js leftovers are not needed inside the APK
        exclude("js/pdfium-engine.js", "js/render-engine.js.map")
        includeEmptyDirs = false
    }
    from(webRoot) {
        include("js/render-engine.js")
    }
    into(layout.projectDirectory.dir("src/main/assets/web"))
}

tasks.named("preBuild") { dependsOn(syncWebAssets) }
