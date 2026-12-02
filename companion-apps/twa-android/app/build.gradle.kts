// SPDX-License-Identifier: Apache-2.0
plugins {
    id("com.android.application")
}

android {
    namespace = "app.pocketgull.twa"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.pocketgull.twa"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "1.42.1"
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("POCKETGULL_TWA_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("POCKETGULL_TWA_STORE_PASS") ?: ""
                keyAlias = System.getenv("POCKETGULL_TWA_KEY_ALIAS") ?: "pocketgull-twa"
                keyPassword = System.getenv("POCKETGULL_TWA_KEY_PASS") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (!System.getenv("POCKETGULL_TWA_KEYSTORE_PATH").isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
    implementation("androidx.browser:browser:1.9.0")
}
