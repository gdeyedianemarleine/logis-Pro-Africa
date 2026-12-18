# Changelog

All notable changes to LOGIS PRO AFRICA V3.0 will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.0.0] - 2026-12-18

### Added
- CI/CD pipeline automatisé pour les releases GitHub
  - Workflow `auto-release.yml` déclenché par tags git (`v*`)
  - Build automatisé Windows (portable ZIP) et Android (APK/AAB)
  - Publication automatique des releases avec SHA256 checksums
  - Notification clients mise à jour via `updater-service.mjs`

### Changed
- Correction du nom du dépôt GitHub dans `updater-service.mjs` (immovia → logis-Pro-Africa)
- Correction du nom du package dans `package.json` (immovia-ci → logis-pro-africa)

## [0.4.0] - 2025-XX-XX

### Added
- Scanner & OCR Terminal smartphone Android/iOS
- Extraction CNI/Passeport avec OCR open source
- Configuration OCR personnalisable
- Mode bureau et mode mobile

## [0.3.0] - 2025-XX-XX

### Added
- Interface de gestion web (`public/gestion.js`)
- Gestion des rôles SaaS granulaire
- Support multi-langue (FR/EN)

## [0.2.0] - 2025-XX-XX

### Added
- Version initiale avec fonctionnalités de base
- Build cross-platform (Windows, Android)

---

[Unreleased]: https://github.com/gdeyedianemarleine/logis-Pro-Africa/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/gdeyedianemarleine/logis-Pro-Africa/releases/tag/v3.0.0