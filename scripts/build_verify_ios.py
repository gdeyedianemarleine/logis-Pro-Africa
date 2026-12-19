"""Validate Apple distribution metadata before archive and after IPA export."""
import datetime
import os
import pathlib
import plistlib
import sys

BUNDLE = "com.logisproafrica.app"


def validate_profile(profile):
    entitlements = profile.get("Entitlements", {})
    prefixes = profile.get("ApplicationIdentifierPrefix", [])
    if not prefixes or entitlements.get("application-identifier") != prefixes[0] + "." + BUNDLE:
        raise ValueError("Le profil ne correspond pas à l’application.")
    team = profile.get("TeamIdentifier", [])
    if not team or team[0] != entitlements.get("com.apple.developer.team-identifier"):
        raise ValueError("Équipe Apple incohérente.")
    if (profile.get("ProvisionedDevices") or profile.get("ProvisionsAllDevices")
            or entitlements.get("get-task-allow") is not False
            or "iOS" not in profile.get("Platform", [])):
        raise ValueError("Un profil de distribution iOS App Store est requis.")
    if profile["ExpirationDate"] <= datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None):
        raise ValueError("Profil de distribution expiré.")


def validate_app(info, version, number):
    if (info.get("CFBundleIdentifier") != BUNDLE or info.get("CFBundleShortVersionString") != version
            or info.get("CFBundleVersion") != number or info.get("DTPlatformName") != "iphoneos"):
        raise ValueError("Identifiant, version, numéro ou plateforme de l’IPA incohérents.")


if __name__ == "__main__":
    validate_profile(plistlib.loads(pathlib.Path(sys.argv[1]).read_bytes()))
    if len(sys.argv) > 2:
        validate_app(plistlib.loads(pathlib.Path(sys.argv[2]).read_bytes()), os.environ["VERSION"], os.environ["BUILD_NUMBER"])
