# CSP Audit Findings Report

## Overview
Date: 2026-12-18
Status: `'unsafe-inline'` allowed but not best practice

## CSP Header Analysis
**File**: `server.mjs:695`
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; ...
```

### Issues
- ✅ No `'unsafe-eval'`
- ✅ `default-src 'self'`
- ✅ `object-src 'none'`
- ✅ `frame-ancestors 'none'`
- ❌ `'unsafe-inline'` in script-src and style-src

## Inline Event Handler Count
**Total occurrences**: 169 across 19 files

| File | Count |
|------|-------|
| dashboard.js | 20 |
| logis-modules.js | 23 |
| logis-patrimoine.js | 27 |
| app.js | 19 |
| platform.js | 15 |
| logis-scanner.js | 12 |
| logis-crm.js | 13 |
| accounting.js | 17 |
| login.js | 11 |
| visits.js | 5 |
| proprietaires.js | 5 |
| deposits.js | 1 |
| finance.js | 1 |
| field.js | 2 |
| conformite.js | 2 |
| logis-updater.js | 3 |
| logis-portals.js | 3 |
| logis-offline.js | 3 |
| admin.js | 9 |

## Migration Strategy

### Approach: Event Delegation + DOM API Events

1. **Remove `'unsafe-inline'` from CSP header** in `server.mjs`
2. **Implement event delegation** on container elements
3. **Replace inline handlers** with `addEventListener` on parent

### Critical Files for Migration
1. `public/app.js` - Core router and navigation
2. `public/login.js` - Authentication flow
3. `public/logis-scanner.js` - Scanner modal
4. `public/platform.js` - SaaS platform admin

### Key Patterns Found
1. `onclick="go('route')"` - Navigation handlers
2. `onclick="closeModal()"` - Modal close
3. `onclick="help()"` - Help modal
4. `onclick="setScannerTab('capture')"` - Tab switching
5. `onclick="openIdScannerModal()"` - Scanner modal
6. Dynamic handlers with parameters: `onclick="showReceipt(${id})"`, `onclick="prefillClientFromScan(${id})"`

## Security Risk
The current `'unsafe-inline'` allows any inline script to execute, which is a significant XSS vector if the application doesn't properly escape user input in template literals.

## Recommendation
1. Audit all template literals for proper escaping (already using `esc()` function)
2. Implement event delegation system
3. Remove `'unsafe-inline'` from CSP
4. Add non-trivial nonce to CSP for any remaining inline scripts