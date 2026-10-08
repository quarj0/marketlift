#!/usr/bin/env bash
set -euo pipefail

# Run from mobile/
cd "$(dirname "$0")/.."
flutter create . --platforms=android,ios --org br.com.marketlift --project-name marketlift_mobile

python3 - <<'PY'
from pathlib import Path
import plistlib
import xml.etree.ElementTree as ET

manifest = Path('android/app/src/main/AndroidManifest.xml')
if not manifest.exists():
    raise SystemExit('Flutter Android runner was not generated')
ET.register_namespace('android', 'http://schemas.android.com/apk/res/android')
tree = ET.parse(manifest)
root = tree.getroot()
a_name = '{http://schemas.android.com/apk/res/android}name'
# Location is only requested after a user explicitly taps Nearby.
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
tree.write(manifest, encoding='utf-8', xml_declaration=True)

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
echo "Native Android/iOS platforms configured with permissions and brand icons."
