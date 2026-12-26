# Platform Builds and Updates

## Web and installed PWA

Deploy the Vite `dist/` assets and the Express server together. The service worker checks for a new web build, and the application displays a reload action when the active worker changes. HTTPS is required for service workers outside localhost.

Build with `npm run platform:web`.

## Android

Create a local `.env.mobile` file with `VITE_API_BASE_URL=https://<public-api-origin>` before building. Mobile builds require a public HTTPS API origin and intentionally do not reuse `.env.native`, whose loopback URL is for the desktop backend. Build a local debug APK with `npm run platform:android:debug`. For production, open the generated Android project with `npm run platform:android` and increment `versionCode` and `versionName` in `android/app/build.gradle`. Release signing reads `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` from the build environment; keep the keystore and passwords outside source control and use CI secret storage for automated builds. On the current Mac, set `ANDROID_KEYSTORE_PATH` to `~/.android/anh-duong-law-release.p12`, set `ANDROID_KEY_ALIAS=anh-duong-law-release`, load `ANDROID_KEYSTORE_PASSWORD` with `security find-generic-password -a "$USER" -s com.anhduonglaw.android-release -w`, and set `ANDROID_KEY_PASSWORD` to the same value. The new release key's password is held in the login Keychain under service `com.anhduonglaw.android-release`. Back up the keystore securely because losing it prevents updates signed with this key. Release APK/AAB tasks fail if only some signing variables are set; with none set, Gradle produces unsigned artifacts that cannot be published to Google Play. Set `ANDROID_PLAY_STORE_URL` to the app's public Play Store listing on the API server so installed clients can check for releases and open the correct listing. Play Store's own device/account policy controls installation; the app cannot force a silent store update.

Enable the native client release check only after confirming release notes/download links are public by setting `APP_UPDATES_PUBLIC=true` on the API server.

The ERP notification center is an in-app feature and receives updates through the application API/socket connection. Native background push notifications are not configured; they require Firebase/APNs credentials and a push-delivery service.

## iOS and iPadOS

Use the same `.env.mobile` API configuration, run `npm run platform:ios:sync`, then open the Xcode project with `npm run platform:ios`. Build and sign on macOS with Xcode and a valid Apple Developer provisioning profile, then distribute through TestFlight or the App Store. Set `IOS_APP_STORE_URL` to the listing URL on the API server. iPhone and iPad orientations are declared in `ios/App/App/Info.plist`. Native releases must be installed through Apple's distribution channel; iOS does not permit an app to silently install its own binary update.

## Desktop

Build unsigned native desktop packages with `npm run platform:windows` on Windows or `npm run platform:macos` on macOS. For desktop development, keep the local API server running with `npm run dev`, then start the desktop client with `npm run tauri:dev`. The isolated Vite client uses port 5173 and proxies to the local API at port 3000; production desktop packages use the endpoint in `.env.native`. Set `VITE_API_BASE_URL` there to the HTTPS origin of the deployed application API (no path), or define the same GitHub Actions variable for CI builds. Native packaging fails if the value is missing or malformed, rather than producing an installer that points at the Tauri webview.

The `Native desktop builds` workflow builds Windows and macOS artifacts on pull requests and pushes to `main` or `master`. Artifacts are unsigned and are not published automatically. The application checks for a newer release and links to its release page, but automatic macOS installation is not enabled until the updater signing key, signed update artifacts, and publication endpoint are configured. Production distribution still requires Windows code signing or Apple Developer signing/notarization and a deliberate release process.

The web/PWA and native app versions are embedded from `package.json` at build time. Keep Android `versionName`/`versionCode`, iOS `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION`, and `src-tauri/tauri.conf.json` aligned with that version before publishing. Release notes should start with a short summary; the release history displays that first change as its concise description and links downloads to the explicitly tagged release.

The desktop origins `https://tauri.localhost` and `tauri://localhost` are added to the server CORS configuration alongside the approved Capacitor origins. Deploy that server change before using the desktop client against production. CORS is an origin control, not a substitute for the VPN/LAN allowlist, HTTPS, firewall rules, or device verification described above.

On first launch, the desktop client checks its license with the API configured in `.env.native`. Before distributing a desktop build, deploy the backend containing `/api/licensing/status`, `/api/licensing/activate`, and `/api/licensing/trial` to the same API/database used by CMS to create keys; verify the status endpoint does not return 404. A local-only or not-yet-deployed licensing API cannot activate installed clients. Users can activate a license key or, without a key, start a 30-day trial once per device. The trial option remains available if the initial status check fails, but registration still requires a connection to the licensing API. Administrators and directors manage keys in **CMS → Hệ thống → Bản quyền ứng dụng**; a key can have 1–100 device activations and an optional expiry date. The full key is shown only once when created, and revoked keys stop authorizing desktop API requests. **Mail Center** is available in ERP; the corresponding CMS menu entry has been removed.

## Firestore replication

SQLite remains the local application database. Startup replication defaults to the core collections listed in `.env.example`; set `FIRESTORE_STARTUP_SYNC_TABLES` to a comma-separated subset or extension for a deployment. Server-side collection listeners are disabled by default. When enabled with `FIRESTORE_REALTIME_SYNC=true`, listeners subscribe only to the explicitly configured `FIRESTORE_STARTUP_SYNC_TABLES`; an unset or empty table list starts no listeners. Review this list carefully because incoming Firestore changes are applied to the matching local SQLite tables, and monitor the quota dashboard.
 
Empty cloud collections are not bulk-populated from local seed data by default. Set `FIRESTORE_SEED_EMPTY_COLLECTIONS=true` only during a planned initial migration after verifying billing/quota and backups.

## Release checks

Run `npm run lint`, `npm run build`, and the target platform build before publishing. The repository does not include production signing credentials, Google Play/App Store accounts, production host configuration, or deployment secrets; those must be supplied by the release owner.
