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
    implementation("androidx.activity:activity-ktx:1.9.2")

    // Google AdMob (banner) + the consent SDK Play requires for EEA users
    implementation("com.google.android.gms:play-services-ads:23.3.0")
    implementation("com.google.android.ump:user-messaging-platform:3.0.0")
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
            "vendor/pdfium/**",
        )
        // wasm PDFium stays in the APK, but only for the text layer behind
        // the find bar; all rendering is native.
        includeEmptyDirs = false
    }

    into(layout.projectDirectory.dir("src/main/assets/web"))
}

tasks.named("preBuild") { dependsOn(syncWebAssets) }
