#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Flutter's template generator rewrites pubspec.lock even with --no-pub.
# Restore the app's reviewed package manifest/lock before dependency resolution.
saved="$(mktemp -d)"
cp pubspec.yaml pubspec.lock "$saved/"
restore_packages() {
  cp "$saved/pubspec.yaml" "$saved/pubspec.lock" .
  rm -rf "$saved"
}
trap restore_packages EXIT
flutter create --platforms=android,ios --org br.com.marketlift --project-name marketlift_delivery --no-pub --empty .
restore_packages
trap - EXIT
# flutter create may create a starter test if no existing file of that name.
rm -f test/widget_test.dart
python3 - <<'PY'
from pathlib import Path
import plistlib

manifest = Path('android/app/src/main/AndroidManifest.xml')
text = manifest.read_text()
if 'android.permission.ACCESS_FINE_LOCATION' not in text:
    text = text.replace('<application', '''<uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
    <application android:allowBackup="false" android:usesCleartextTraffic="false"''', 1)
import re
text = re.sub(r'android:label="[^"]+"', 'android:label="Marketlift Delivery"', text, count=1)
manifest.write_text(text)

for app_gradle in Path('android/app').glob('build.gradle*'):
    value = app_gradle.read_text()
    value = value.replace('br.com.marketlift.marketlift_delivery', 'br.com.marketlift.delivery')
    # Template release build signs with debug key. Require store signing configuration
    # explicitly before publishing; this project verifies debug APKs only.
    value = re.sub(r'^\s*signingConfig\s*=?.*signingConfigs.*debug.*$', '', value, flags=re.M)
    app_gradle.write_text(value)
for file in Path('android/app/src/main').rglob('MainActivity.kt'):
    file.write_text(file.read_text().replace('br.com.marketlift.marketlift_delivery', 'br.com.marketlift.delivery'))

info = Path('ios/Runner/Info.plist')
with info.open('rb') as f:
    data = plistlib.load(f)
data['CFBundleDisplayName'] = 'Marketlift Delivery'
data['NSLocationWhenInUseUsageDescription'] = (
    'Share your location for an active assigned delivery, only while this app is open.'
    ' Compartilhe sua localização apenas durante uma entrega ativa e enquanto o app estiver aberto.'
)
for key in ('NSLocationAlwaysAndWhenInUseUsageDescription','NSLocationAlwaysUsageDescription','UIBackgroundModes'):
    data.pop(key,None)
with info.open('wb') as f:
    plistlib.dump(data,f,sort_keys=False)
proj = Path('ios/Runner.xcodeproj/project.pbxproj')
proj.write_text(proj.read_text().replace('br.com.marketlift.marketliftDelivery','br.com.marketlift.delivery')
                .replace('br.com.marketlift.marketlift_delivery','br.com.marketlift.delivery'))
# CocoaPods only: do not include the background-location permission.
podfile = Path('ios/Podfile')
if podfile.exists():
    value = podfile.read_text()
    if 'BYPASS_PERMISSION_LOCATION_ALWAYS' not in value:
        marker = 'flutter_additional_ios_build_settings(target)'
        value = value.replace(marker, marker + '''
    target.build_configurations.each do |config|
      config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] ||= ['$(inherited)']
      config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] << 'BYPASS_PERMISSION_LOCATION_ALWAYS=1'
    end''')
        podfile.write_text(value)
PY
