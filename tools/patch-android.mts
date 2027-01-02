import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { androidDrawables } from './svg-ke-android.mts';

const root = join(
  process.cwd(),
  'src-tauri',
  'gen',
  'android',
  'app',
  'src',
  'main',
);
if (!existsSync(root)) {
  console.log(
    '⚠️  Android project belum ada (src-tauri/gen/android/app/src/main). Jalankan tauri android init dulu.',
  );
  process.exit(0);
}

const resDir = join(root, 'res');
const put = (file: string, content: string) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};

// ── Ikon dan layar pembuka, semuanya dari public/assets/logo.svg ───────────
const logo = join(process.cwd(), 'public', 'assets', 'logo.svg');
// Android 7 belum mengenal ikon adaptif, jadi tetap perlu PNG. Dibuat saat build, tidak disimpan di repo.
const iconOut = join(
  tmpdir(),
  'tetuko-icons-' + randomBytes(4).toString('hex'),
);
execFileSync('npx', ['tauri', 'icon', logo, '-o', iconOut], {
  stdio: 'inherit',
});
for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png']) {
    cpSync(
      join(iconOut, 'android', `mipmap-${density}`, name),
      join(resDir, `mipmap-${density}`, name),
    );
  }
}
cpSync(join(process.cwd(), 'android', 'res'), resDir, { recursive: true });
const svg = readFileSync(logo, 'utf8');
for (const [name, xml] of Object.entries(androidDrawables(svg)))
  put(join(resDir, 'drawable', `${name}.xml`), xml);
console.log('✅ ikon, splash, dan android/res disalin ke proyek Android');

// ── Manifest patch ─────────────────────────────────────────────────────────
const manifestPath = join(root, 'AndroidManifest.xml');
if (existsSync(manifestPath)) {
  let manifest = readFileSync(manifestPath, 'utf8');

  // Network security config & cleartext (hindari duplikat atribut)
  if (/android:networkSecurityConfig\s*=/.test(manifest)) {
    manifest = manifest.replace(
      /android:networkSecurityConfig="[^"]*"/,
      'android:networkSecurityConfig="@xml/network_security_config"',
    );
  } else {
    manifest = manifest.replace(
      /<application\b/,
      '<application android:networkSecurityConfig="@xml/network_security_config"',
    );
  }
  if (/android:usesCleartextTraffic\s*=/.test(manifest)) {
    manifest = manifest.replace(
      /android:usesCleartextTraffic="[^"]*"/,
      'android:usesCleartextTraffic="true"',
    );
  } else {
    manifest = manifest.replace(
      /<application\b/,
      '<application android:usesCleartextTraffic="true"',
    );
  }

  const permissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.CAMERA',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.READ_MEDIA_IMAGES',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'android.permission.REQUEST_INSTALL_PACKAGES',
    'android.permission.VIBRATE',
  ];
  for (const perm of permissions) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        /<application\b/,
        `<uses-permission android:name="${perm}" />\n    <application`,
      );
    }
  }

  // Feature kamera opsional (jangan blokir device tanpa kamera tertentu)
  if (!manifest.includes('android.hardware.camera')) {
    manifest = manifest.replace(
      /<application\b/,
      `<uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />\n    <application`,
    );
  }

  // Foreground service + boot receiver untuk menjaga scheduler automasi
  if (!manifest.includes('TetukoForegroundService')) {
    const serviceTag = `
        <service
            android:name="id.tetuko.app.TetukoForegroundService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Maintains user-enabled scheduled attendance automation while the app is in the background" />
        </service>

        <receiver
            android:name="id.tetuko.app.TetukoBootReceiver"
            android:enabled="true"
            android:exported="true"
            android:directBootAware="true">
            <intent-filter android:priority="999">
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
            </intent-filter>
        </receiver>
    </application>`;
    manifest = manifest.replace(/<\/application>/, serviceTag);
  }

  // FileProvider untuk membuka laporan via aplikasi eksternal (Chrome/PDF viewer)
  if (!manifest.includes('androidx.core.content.FileProvider')) {
    const providerTag = `
        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/tetuko_file_paths" />
        </provider>
    </application>`;
    manifest = manifest.replace(/<\/application>/, providerTag);
  }

  // Layar pembuka resmi Android 12+, dengan dukungan versi lama lewat core-splashscreen
  manifest = manifest.replace(
    /(<application\b[^>]*?)android:theme="[^"]*"/,
    '$1android:theme="@style/Theme.Tetuko"',
  );
  if (!manifest.includes('Theme.Tetuko.Splash')) {
    manifest = manifest.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:theme="@style/Theme.Tetuko.Splash"\n            android:windowSoftInputMode="adjustResize"',
    );
  }
  if (
    !manifest.includes('"@style/Theme.Tetuko"') ||
    !manifest.includes('Theme.Tetuko.Splash')
  ) {
    throw new Error('Tema TETUKO tidak bisa dipasang di AndroidManifest.xml.');
  }

  writeFileSync(manifestPath, manifest);
  console.log('✅ AndroidManifest.xml dipatch');
}

// ── Kode Kotlin: sumbernya di android/java ─────────────────────────────────
cpSync(join(process.cwd(), 'android', 'java'), join(root, 'java'), {
  recursive: true,
});
console.log('✅ android/java disalin ke proyek Android');

// ── ProGuard rules ─────────────────────────────────────────────────────────
const proguardPath = join(
  process.cwd(),
  'src-tauri',
  'gen',
  'android',
  'app',
  'proguard-rules.pro',
);
put(
  proguardPath,
  `# TETUKO Android ProGuard
-dontobfuscate
-optimizations !code/simplification/arithmetic,!field/*,!class/merging/*

# Tauri / Wry / Rust JNI
-keep class app.tauri.** { *; }
-keep class * extends app.tauri.plugin.Plugin { *; }
-keepclassmembers class * extends app.tauri.plugin.Plugin { *; }
-keep @app.tauri.annotation.* class * { *; }
-keepclassmembers class * { @app.tauri.annotation.* <methods>; }

# WebView JS interface
-keepattributes JavascriptInterface
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }

# TETUKO native classes
-keep class id.tetuko.app.** { *; }

# AndroidX / WorkManager / Kotlin
-keep class androidx.work.** { *; }
-keep class androidx.core.** { *; }
-keep class kotlin.** { *; }
-keep class kotlinx.** { *; }

# Keep native methods
-keepclasseswithmembernames class * { native <methods>; }

# Keep enums
-keepclassmembers enum * { public static **[] values(); public static ** valueOf(java.lang.String); }

# Keep parcelables/serializable
-keepclassmembers class * implements android.os.Parcelable { public static final ** CREATOR; }
-keepclassmembers class * implements java.io.Serializable { *; }

# OkHttp/Rustls/tls are in Rust side, but keep common attrs
-keepattributes Signature,InnerClasses,EnclosingMethod,*Annotation*
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
`,
);
console.log('✅ proguard-rules.pro ditulis');

// ── Patch build.gradle.kts for release signing + minify ─────────────────────
const gradlePath = join(
  process.cwd(),
  'src-tauri',
  'gen',
  'android',
  'app',
  'build.gradle.kts',
);
if (existsSync(gradlePath)) {
  let gradle = readFileSync(gradlePath, 'utf8');
  if (!gradle.includes('signingConfigs')) {
    const signingBlock = `
    signingConfigs {
        create("release") {
            storeFile = file(System.getenv("ANDROID_KEYSTORE_PATH") ?: "/tmp/tetuko-release.jks")
            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
            keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: ""
            keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ""
        }
    }
`;
    if (gradle.includes('buildTypes {')) {
      gradle = gradle.replace(
        'buildTypes {',
        signingBlock + '    buildTypes {',
      );
    } else {
      gradle = gradle.replace(/android\s*\{/, 'android {\n' + signingBlock);
    }
  }
  if (!gradle.includes('signingConfig = signingConfigs.getByName("release")')) {
    gradle = gradle.replace(
      /(getByName\("release"\)\s*\{)/,
      '$1\n            signingConfig = signingConfigs.getByName("release")',
    );
  }
  if (gradle.includes('isMinifyEnabled = false')) {
    gradle = gradle.replace(
      /isMinifyEnabled\s*=\s*false/g,
      'isMinifyEnabled = true',
    );
  }
  if (gradle.includes('isShrinkResources = false')) {
    gradle = gradle.replace(
      /isShrinkResources\s*=\s*false/g,
      'isShrinkResources = true',
    );
  }
  if (!gradle.includes('isMinifyEnabled = true')) {
    gradle = gradle.replace(
      /(getByName\("release"\)\s*\{[^\n]*\n)/,
      '$1            isMinifyEnabled = true\n            isShrinkResources = true\n            proguardFiles(\n                getDefaultProguardFile("proguard-android-optimize.txt"),\n                "proguard-rules.pro"\n            )\n',
    );
  }
  if (!gradle.includes('proguard-rules.pro')) {
    gradle = gradle.replace(
      /(getByName\("release"\)\s*\{)/,
      '$1\n            proguardFiles(\n                getDefaultProguardFile("proguard-android-optimize.txt"),\n                "proguard-rules.pro"\n            )',
    );
  }
  if (!gradle.includes('manifestPlaceholders["usesCleartextTraffic"]')) {
    gradle = gradle.replace(
      /(defaultConfig\s*\{)/,
      '$1\n        manifestPlaceholders["usesCleartextTraffic"] = "false"',
    );
  }
  if (!gradle.includes('core-splashscreen')) {
    gradle = gradle.replace(
      /\ndependencies \{/,
      '\ndependencies {\n    implementation("androidx.core:core-splashscreen:1.2.0")',
    );
  }
  if (!gradle.includes('core-splashscreen'))
    throw new Error('build.gradle.kts punya format yang tidak dikenal.');
  writeFileSync(gradlePath, gradle);
  console.log('✅ build.gradle.kts dipatch untuk signing release + minify');
}

console.log('✅ Patch Android native TETUKO selesai');
