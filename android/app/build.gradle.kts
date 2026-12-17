import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.fung2222.pdfzoom"
    compileSdk = 34
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.fung2222.pdfzoom"
        minSdk = 24
        targetSdk = 34
        versionCode = 13
        versionName = "1.6.5"
    }

    signingConfigs {
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        create("release") {
            // Upload key lives outside the repo; see android/keystore.properties (gitignored)
            val ksFile = rootProject.file("keystore.properties")
            if (ksFile.exists()) {
                val ks = Properties()
                ksFile.inputStream().use { ks.load(it) }
                storeFile = file(ks.getProperty("storeFile"))
                storePassword = ks.getProperty("storePassword")
                keyAlias = ks.getProperty("keyAlias")
                keyPassword = ks.getProperty("keyPassword")
            }
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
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
    implementation("androidx.activity:activity-ktx:1.9.2")
}

// The web app lives at the repository root; the shell serves it from assets so
// the app works offline and does not depend on GitHub Pages.
val webRoot = rootProject.projectDir.parentFile
val syncWebAssets by tasks.registering(Copy::class) {
    from(webRoot) {
        include(
            "index.html",
            "privacy.html",
            "manifest.webmanifest",
            "sw.js",
            "css/**",
            "js/**",
            "icons/**",
            "vendor/pdfium/**",
        )
        // wasm PDFium stays in the APK, but only for the text layer behind
        // the find bar; all rendering is native.
        includeEmptyDirs = false
    }

    into(layout.projectDirectory.dir("src/main/assets/web"))
}

tasks.named("preBuild") { dependsOn(syncWebAssets) }
