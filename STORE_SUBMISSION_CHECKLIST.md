# CutFlow AI — Store Submission & Release Checklist

## 1. Security & Privacy (All Stores)
- **Local Server Auth**: Desktop/Web server binds `127.0.0.1` and enforces per-session `CUTFLOW_API_TOKEN` (`Authorization: Bearer`).
- **SSRF Protection**: Custom AI endpoints block loopback, private, and link-local IPs, disallow redirects, and never receive the server-side `GEMINI_API_KEY`.
- **AI Consent & Reporting**: Users must explicitly consent before sending prompts to external AI providers (`AgentPage`), can revoke consent at any time (`ThemeSettingsModal`), and can flag/report inappropriate AI outputs.
- **Support Contact**: `support@cutflow.ai`

---

## 2. Google Play (Target API 36 / Android 16)
- `android/variables.gradle` targets `compileSdkVersion = 36` and `targetSdkVersion = 36` (`minSdkVersion = 26`).
- `POST_NOTIFICATIONS` declared in `android/app/src/main/AndroidManifest.xml`.
- **Artifact**: Signed **AAB** (`android/app/build/outputs/bundle/release/app-release.aab`).
- **GitHub Actions Secrets required for signed release AAB**:
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- **Data Safety Form**:
  - Data collected: None collected by developer servers.
  - Data shared: Only user-entered prompts/project context sent to the user-configured AI provider (e.g., Google Gemini / OpenAI / Anthropic / OpenRouter) after explicit in-app AI consent.
  - Encryption in transit: Yes (HTTPS / TLS).
  - Account deletion: No account required; all local data can be deleted in-app or by uninstalling.

---

## 3. Cafe Bazaar (کافه‌بازار)
- **Artifact**: Signed **APK** or **AAB** (`versionCode` in `android/app/build.gradle` incremented per release).
- Ensure Persian (`fa`) screenshots, app title, and short/full description are uploaded.
- Offline-first behavior verified: works without internet; AI Agent gracefully notifies when offline or missing API key.
- No bundled Google Fonts CDN requests in `index.html`; uses local/system-safe typography fallback.

---

## 4. Apple App Store (iOS 26 / Xcode 26)
> **Note**: Building an `.ipa` requires macOS with Xcode 26+ (cannot be built on Windows or Ubuntu runners).
1. Run `npm run build` on macOS, then `npx cap add ios` (if `ios/` is not yet initialized as an Xcode project) and `npx cap sync ios`.
2. Copy/include `ios/App/App/PrivacyInfo.xcprivacy` in the Xcode `App` target.
3. Configure Signing & Capabilities (Bundle ID `com.cutflow.ai`, Team, Push/Local Notifications).
4. Set `UIRequiresFullScreen` / safe-area insets and verify on iPhone + iPad simulators in Xcode 26.
5. Archive (`Product > Archive`) and upload via Xcode Organizer / Transporter to App Store Connect.

---

## 5. Pre-Release Manual QA Matrix
- [ ] Cold start shows bilingual Onboarding (3 cards), Replay works from Settings.
- [ ] `?` Help Center opens from header and searches topics in both `fa` and `en`.
- [ ] Empty Schedule / Todo states show clear call-to-action + optional fictional sample loader.
- [ ] Creating/editing tasks with Jalali & Gregorian dates stores exact local `YYYY-MM-DD`.
- [ ] Task subtasks persist across reload in both Web/DB mode and Offline/Mobile mode.
- [ ] Deleting a task or project asks confirmation and offers Undo toast.
- [ ] AI Agent asks for confirmation before creating tasks/projects; questions never create records.
- [ ] Backup JSON export works (Web download & Android Share sheet) and invalid JSON import is rejected.
- [ ] `npm run lint`, `npm run build`, `npm run build:server`, and `npm test` all pass with 0 errors.
