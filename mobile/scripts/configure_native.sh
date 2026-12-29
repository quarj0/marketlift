#!/usr/bin/env bash
set -euo pipefail

# Run from mobile/
cd "$(dirname "$0")/.."
flutter create . --platforms=android,ios --org br.com.marketlift --project-name marketlift_mobile

python3 - <<'PY'
from pathlib import Path
import plistlib
import xml.etree.ElementTree as ET

# Flutter's AGP 9 compatibility defaults to legacy KGP. package_info_plus 9.x
# can skip KGP entirely under AGP 9, leaving PackageInfoPlugin uncompiled.
# Target that plugin only: don't change its cached pub package or patch the
# generated Java registrant. The hook is idempotent across flutter create runs.
root_gradle = Path('android/build.gradle.kts')
if root_gradle.exists():
    marker = '// Marketlift: AGP9 legacy-KGP compatibility for package_info_plus'
    source = root_gradle.read_text()
    if marker not in source:
        root_gradle.write_text(source + '''\n\n''' + marker + '''\nsubprojects {\n    if (name == "package_info_plus") {\n        pluginManager.withPlugin("com.android.library") {\n            if (providers.gradleProperty("android.builtInKotlin").orNull != "true" &&\n                !pluginManager.hasPlugin("org.jetbrains.kotlin.android") &&\n                !pluginManager.hasPlugin("kotlin-android")) {\n                pluginManager.apply("org.jetbrains.kotlin.android")\n            }\n        }\n    }\n}\n''')


# Route Android artifacts to Google; Kotlin and other artifacts use Maven Central.
for gradle_path in ('android/build.gradle.kts', 'android/settings.gradle.kts'):
    gradle_file = Path(gradle_path)
    gradle_source = gradle_file.read_text()
    gradle_source = gradle_source.replace('        mavenCentral()\n        google()', '        google()\n        mavenCentral()')
    gradle_source = gradle_source.replace('google()', 'google {\n            content {\n                includeGroupByRegex("com[.]android.*")\n                includeGroupByRegex("androidx[.].*")\n                includeGroupByRegex("com[.]google[.]android.*")\n                includeGroupByRegex("com[.]google[.]firebase.*")\n            }\n        }')
    gradle_file.write_text(gradle_source)

app_gradle = Path('android/app/build.gradle.kts')
source = app_gradle.read_text()
marker = '// Marketlift release signing (never fall back to the debug key).'
if marker not in source:
    source = 'import java.util.Properties\nimport java.io.FileInputStream\n\n' + source
    source = source.replace('android {', '''
// Marketlift release signing (never fall back to the debug key).
val signingProperties = Properties()
val signingFile = rootProject.file("key.properties")
if (signingFile.exists()) FileInputStream(signingFile).use { signingProperties.load(it) }
val releaseRequested = gradle.startParameter.taskNames.any { it.contains("release", ignoreCase = true) }
if (releaseRequested) {
    require(signingFile.exists()) { "Release signing missing. Configure android/key.properties; see docs/PLAY_STORE.md." }
    listOf("storeFile", "storePassword", "keyAlias", "keyPassword").forEach {
        require(!signingProperties.getProperty(it).isNullOrBlank()) { "Missing signing property: $it" }
    }
}
android {
    signingConfigs {
        // Optional local development identity for Google Android OAuth testing.
        getByName("debug") {
            val developmentKey = rootProject.file("debug.keystore")
            if (developmentKey.exists()) {
                storeFile = developmentKey
                storePassword = "android"
                keyAlias = "androiddebugkey"
                keyPassword = "android"
            }
        }
        create("release") {
            if (signingFile.exists()) {
                storeFile = file(signingProperties.getProperty("storeFile"))
                storePassword = signingProperties.getProperty("storePassword")
                keyAlias = signingProperties.getProperty("keyAlias")
                keyPassword = signingProperties.getProperty("keyPassword")
            }
        }
    }
''')
    source = source.replace('signingConfig = signingConfigs.getByName("debug")', 'signingConfig = signingConfigs.getByName("release")')
    app_gradle.write_text(source)

manifest = Path('android/app/src/main/AndroidManifest.xml')
if not manifest.exists():
    raise SystemExit('Flutter Android runner was not generated')
ET.register_namespace('android', 'http://schemas.android.com/apk/res/android')
tree = ET.parse(manifest)
root = tree.getroot()
a_name = '{http://schemas.android.com/apk/res/android}name'
# INTERNET is required for the API and image requests.
# COARSE/FINE location is used only after a user explicitly taps "Near me".
for permission in (
    'android.permission.INTERNET',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
):
    if not any(p.get(a_name) == permission for p in root.findall('uses-permission')):
        root.insert(0, ET.Element('uses-permission', {a_name: permission}))
app = root.find('application')
if app is not None:
    app.set('{http://schemas.android.com/apk/res/android}label', 'Marketlift')
    app.set('{http://schemas.android.com/apk/res/android}usesCleartextTraffic', 'false')
    app.set('{http://schemas.android.com/apk/res/android}allowBackup', 'false')
    app.set('{http://schemas.android.com/apk/res/android}fullBackupContent', 'false')
tree.write(manifest, encoding='utf-8', xml_declaration=True)
assert all(
    sum(node.get(a_name) == required for node in root.findall('uses-permission')) == 1
    for required in (
        'android.permission.INTERNET',
        'android.permission.ACCESS_COARSE_LOCATION',
        'android.permission.ACCESS_FINE_LOCATION',
        )
), 'Android manifest permissions are missing or duplicated'

plist = Path('ios/Runner/Info.plist')
if not plist.exists():
    raise SystemExit('Flutter iOS runner was not generated')
with plist.open('rb') as fh:
    values = plistlib.load(fh)
values['CFBundleDisplayName'] = 'Marketlift'
values['NSPhotoLibraryUsageDescription'] = (
    'Allow Marketlift to select photos of items you choose to list for sale.'
)
values['NSCameraUsageDescription'] = (
    'Allow Marketlift to take photos of items you choose to list for sale.'
)
values['NSLocationWhenInUseUsageDescription'] = (
    'Marketlift uses your location only when you choose Nearby to find listings.'
)
with plist.open('wb') as fh:
    plistlib.dump(values, fh)
PY

rm -f test/widget_test.dart
flutter pub get
dart run flutter_launcher_icons
python3 - <<'PY'
from pathlib import Path
res = Path('android/app/src/main/res')
colors = res / 'values/colors.xml'
text = colors.read_text() if colors.exists() else ''
if 'splash_background' not in text:
    colors.write_text('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#02122F</color>
    <color name="splash_background">#02122F</color>
</resources>
''')
else:
    colors.write_text(text.replace('#10203D', '#02122F'))
launch = '''<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_background" />
    <item android:width="120dp" android:height="120dp" android:gravity="center">
        <bitmap android:gravity="fill" android:src="@drawable/splash_logo" />
    </item>
</layer-list>
'''
for path in ('drawable/launch_background.xml', 'drawable-v21/launch_background.xml'):
    target = res / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(launch)
logo = Path('assets/brand/mark.png')
if logo.exists():
    dest = res / 'drawable-nodpi/splash_logo.png'
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(logo.read_bytes())
PY
printf 'Configured Android permissions:\n'
grep -o 'android.permission.[A-Z_]*' android/app/src/main/AndroidManifest.xml | sort -u
echo "Native Android/iOS platforms configured with permissions and brand icons."
