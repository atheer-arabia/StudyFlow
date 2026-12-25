# MASAR Security Hardening

## Scope and invariants

This work hardens MASAR without removing existing features, requiring student accounts, changing Android application identity, touching signing keys, or making offline study features depend on a network connection.

## Baseline review (2026-12-25)

Reviewed the current `main` tree, including `api/chat.ts`, `api/tts.ts`, `server.ts`, `vercel.json`, `.env.example`, `package.json`, and the Android manifest.

### Existing controls observed

- Provider API keys are read from server environment variables; the example environment file contains empty placeholders.
- The chat endpoint applies a bounded request-body reader (64 KiB), message and attachment limits, input sanitization, and a daily usage limit.
- Production rate limiting is designed to fail closed when shared Redis is unavailable.
- Browser origins are checked against configured and explicit allowlists.
- The Vercel configuration already sets HSTS, MIME sniffing, frame, referrer, permissions, and cross-origin resource policies.
- The TTS endpoint explicitly returns a disabled response and does not invoke a paid provider.

### Items requiring verification or hardening

1. **Chat API abuse resistance:** verify the trusted proxy/IP extraction implementation and ensure the rate-limit identity cannot be selected by an untrusted request header. Add abuse tests for missing, malformed, and spoofed forwarding headers.
2. **Origin and native-client model:** Origin checks are not authentication. Document the public endpoint threat model and test browser CORS behavior separately from native Android requests. Do not add a static secret to the APK; it can be extracted.
3. **Security headers:** evaluate a restrictive Content-Security-Policy against the actual app's scripts, styles, workers, fonts, and API endpoints before enabling it. Do not deploy a speculative policy that breaks the PWA.
4. **Dependency and supply-chain checks:** add automated dependency review and lockfile auditing; review GitHub Actions permissions and pin third-party actions to immutable commit SHAs where practical.
5. **Local data and backups:** inspect IndexedDB storage, backup import validation, file parsing, and export behavior. Treat imported backups and documents as untrusted input. Preserve local-first behavior.
6. **Android release security:** inspect manifest permissions, cleartext traffic, WebView settings, exported components, and release build configuration. Do not modify application ID or signing configuration as part of this work.
7. **Verification:** run typecheck, unit tests, production build, and focused negative tests for each security-sensitive change. Record results; do not describe an untested control as verified.

## Acceptance criteria

- No secrets committed or embedded in client bundles.
- No untrusted input can bypass request-size, schema, or rate-limit controls.
- No permissive CORS or CSP regression.
- Backup import rejects malformed or oversized data without corrupting existing student data.
- Offline study workflows remain usable.
- Android identity and signing configuration remain unchanged.
- All changes are reviewed in a pull request and are not merged without explicit owner approval.
