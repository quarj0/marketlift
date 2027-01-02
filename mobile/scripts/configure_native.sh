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


manifest = Path('android/app/src/main/AndroidManifest.xml')
if not manifest.exists():
    raise SystemExit('Flutter Android runner was not generated')
ET.register_namespace('android', 'http://schemas.android.com/apk/res/android')
tree = ET.parse(manifest)
root = tree.getroot()
a_name = '{http://schemas.android.com/apk/res/android}name'
# INTERNET is required for the API and image requests.
# COARSE/FINE location is used only after a user explicitly taps "Near me".
# POST_NOTIFICATIONS is Android 13+ permission groundwork; the app must still
# request it at runtime when native notifications are implemented. It does NOT
# by itself provide FCM/APNs, register a push token or deliver notifications.
for permission in (
    'android.permission.INTERNET',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
):
    if not any(p.get(a_name) == permission for p in root.findall('uses-permission')):
        root.insert(0, ET.Element('uses-permission', {a_name: permission}))
app = root.find('application')
if app is not None:
    app.set('{http://schemas.android.com/apk/res/android}label', 'Marketlift')
    app.set('{http://schemas.android.com/apk/res/android}usesCleartextTraffic', 'false')
# Custom-scheme callback for Google sign-in: marketlift://auth/google
activity = app.find('activity') if app is not None else None
if activity is not None:
    android_ns = '{http://schemas.android.com/apk/res/android}'
    already = any(
        d.get(android_ns + 'scheme') == 'marketlift'
        for f in activity.findall('intent-filter')
        for d in f.findall('data')
    )
    if not already:
        link_filter = ET.SubElement(activity, 'intent-filter')
        ET.SubElement(link_filter, 'action', {a_name: 'android.intent.action.VIEW'})
        ET.SubElement(link_filter, 'category', {a_name: 'android.intent.category.DEFAULT'})
        ET.SubElement(link_filter, 'category', {a_name: 'android.intent.category.BROWSABLE'})
        ET.SubElement(link_filter, 'data', {
            android_ns + 'scheme': 'marketlift',
            android_ns + 'host': 'auth',
            android_ns + 'pathPrefix': '/google',
        })
tree.write(manifest, encoding='utf-8', xml_declaration=True)
assert all(
    sum(node.get(a_name) == required for node in root.findall('uses-permission')) == 1
    for required in (
        'android.permission.INTERNET',
        'android.permission.ACCESS_COARSE_LOCATION',
        'android.permission.ACCESS_FINE_LOCATION',
        'android.permission.POST_NOTIFICATIONS',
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
url_types = values.setdefault('CFBundleURLTypes', [])
if not any('marketlift' in t.get('CFBundleURLSchemes', []) for t in url_types):
    url_types.append({
        'CFBundleURLName': 'br.com.marketlift.auth',
        'CFBundleURLSchemes': ['marketlift'],
    })
with plist.open('wb') as fh:
    plistlib.dump(values, fh)
PY

rm -f test/widget_test.dart
flutter pub get
dart run flutter_launcher_icons
printf 'Configured Android permissions:\n'
grep -o 'android.permission.[A-Z_]*' android/app/src/main/AndroidManifest.xml | sort -u
echo "Native Android/iOS platforms configured with permissions and brand icons."
