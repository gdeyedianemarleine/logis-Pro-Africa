#!/usr/bin/env bash
# For ephemeral macOS runners only. Never change a developer's keychain list.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
: "${IOS_P12_BASE64:?}" "${IOS_P12_PASSWORD:?}" "${IOS_PROFILE_BASE64:?}" "${LOGIS_API_BASE:?}" "${VERSION:?}" "${BUILD_NUMBER:?}"
umask 077
repo=$(pwd)
project="$repo/mobile/ios/App/App.xcodeproj/project.pbxproj"
work=$(mktemp -d "$RUNNER_TEMP/logis.XXXXXX")
keychain="$work/ios.keychain-db"
password=$(openssl rand -hex 24)
cleanup() {
  security delete-keychain "$keychain" >/dev/null 2>&1 || true
  if [[ -f "$work/project" ]]; then cp "$work/project" "$project"; fi
  if [[ -n "${installed_profile:-}" ]]; then rm -f "$installed_profile"; fi
  rm -rf "$work"
}
trap cleanup EXIT
printf %s "$IOS_P12_BASE64" | base64 -D > "$work/sign.p12"
printf %s "$IOS_PROFILE_BASE64" | base64 -D > "$work/profile.mobileprovision"
security cms -D -i "$work/profile.mobileprovision" > "$work/profile.plist"
python3 scripts/build_verify_ios.py "$work/profile.plist"
team=$(/usr/libexec/PlistBuddy -c 'Print :TeamIdentifier:0' "$work/profile.plist")
uuid=$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$work/profile.plist")
[[ "$team" =~ ^[A-Z0-9]+$ && "$uuid" =~ ^[A-Fa-f0-9-]+$ ]]
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
if (( $(xcodebuild -version | awk '/^Xcode /{print int($2)}') < 16 )); then
  profiles="$HOME/Library/MobileDevice/Provisioning Profiles"
fi
mkdir -p "$profiles"
test ! -e "$profiles/$uuid.mobileprovision"
installed_profile="$profiles/$uuid.mobileprovision"
cp "$work/profile.mobileprovision" "$installed_profile"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$work/sign.p12" -k "$keychain" -P "$IOS_P12_PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" >/dev/null
security list-keychains -d user -s "$keychain"
unset IOS_P12_BASE64 IOS_P12_PASSWORD IOS_PROFILE_BASE64
security find-identity -v -p codesigning "$keychain" > "$work/identities.txt"
python3 scripts/build_verify_ios.py "$work/profile.plist" --identities "$work/identities.txt"
cp "$project" "$work/project"
cd mobile/ios/App
# Apply signing only to App, never to the Pods targets.
sed -i '' "s/ProvisioningStyle = Automatic;/ProvisioningStyle = Manual;/; s/CODE_SIGN_STYLE = Automatic;/CODE_SIGN_STYLE = Manual; DEVELOPMENT_TEAM = $team; CODE_SIGN_IDENTITY = \"Apple Distribution\"; PROVISIONING_PROFILE_SPECIFIER = \"$uuid\";/" App.xcodeproj/project.pbxproj
xcodebuild -workspace App.xcworkspace -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$work/App.xcarchive" \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" archive
cat > "$work/ExportOptions.plist" <<PLIST
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>teamID</key><string>$team</string>
<key>signingStyle</key><string>manual</string>
<key>provisioningProfiles</key><dict><key>com.logisproafrica.app</key><string>$uuid</string></dict>
<key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$work/App.xcarchive" \
  -exportOptionsPlist "$work/ExportOptions.plist" -exportPath "$RUNNER_TEMP/export"

# Validate the exported package itself before any upload to TestFlight.
ipas=("$RUNNER_TEMP"/export/*.ipa)
[[ ${#ipas[@]} == 1 && -s "${ipas[0]}" ]]
ditto -x -k "${ipas[0]}" "$work/unpacked"
apps=("$work"/unpacked/Payload/*.app)
[[ ${#apps[@]} == 1 && -d "${apps[0]}" ]]
app=${apps[0]}
codesign --verify --deep --strict "$app"
security cms -D -i "$app/embedded.mobileprovision" > "$work/embedded.plist"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$work/embedded.plist")" == "$uuid" ]]
python3 "$repo/scripts/build_verify_ios.py" "$work/embedded.plist" "$app/Info.plist"
node "$repo/scripts/build_verify_assets.mjs" "$app/public" --mobile
(cd "$RUNNER_TEMP/export" && shasum -a 256 *.ipa > SHA256SUMS.txt)
