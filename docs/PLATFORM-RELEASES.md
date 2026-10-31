# Platform Builds and Updates

## Web and installed PWA

Deploy the Vite `dist/` assets and the Express server together. The service worker checks for a new web build, and the application displays a reload action when the active worker changes. HTTPS is required for service workers outside localhost.

Build with `npm run platform:web`.

## Android

Build a local debug APK with `npm run platform:android:debug`. For production, open the generated Android project with `npm run platform:android`, increment `versionCode` and `versionName` in `android/app/build.gradle`, configure release signing outside source control, and publish the signed bundle/APK through Google Play. Installed native Android builds receive production releases through Play Store; the in-app PWA reload action does not replace a native binary.

## iOS and iPadOS

Run `npm run platform:ios:sync`, then open the Xcode project with `npm run platform:ios`. Build and sign on macOS with Xcode and a valid Apple Developer provisioning profile, then distribute through TestFlight or the App Store. iPhone and iPad orientations are declared in `ios/App/App/Info.plist`. Native releases are installed through Apple's distribution channel.

## Desktop

Build unsigned native desktop packages with `npm run platform:windows` on Windows or `npm run platform:macos` on macOS. For desktop development, keep the local API server running with `npm run dev`, then start the desktop client with `npm run tauri:dev`. The isolated Vite client uses port 5173 and the local API at port 3000; production desktop packages use the endpoint in `.env.native`.

The `Native desktop builds` workflow builds Windows and macOS artifacts on pull requests and pushes to `main` or `master`. Artifacts are unsigned and are not published automatically. Production distribution still requires Windows code signing or Apple Developer signing/notarization and a deliberate release process.

The desktop origins `https://tauri.localhost` and `tauri://localhost` are added to the server CORS configuration alongside the approved Capacitor origins. Deploy that server change before using the desktop client against production. CORS is an origin control, not a substitute for the VPN/LAN allowlist, HTTPS, firewall rules, or device verification described above.

## Firestore replication

SQLite remains the local application database. Startup replication defaults to the core collections listed in `.env.example`; set `FIRESTORE_STARTUP_SYNC_TABLES` to a comma-separated subset or extension for a deployment. Server-side collection listeners are disabled by default. When enabled with `FIRESTORE_REALTIME_SYNC=true`, listeners subscribe only to the explicitly configured `FIRESTORE_STARTUP_SYNC_TABLES`; an unset or empty table list starts no listeners. Review this list carefully because incoming Firestore changes are applied to the matching local SQLite tables, and monitor the quota dashboard.
 
Empty cloud collections are not bulk-populated from local seed data by default. Set `FIRESTORE_SEED_EMPTY_COLLECTIONS=true` only during a planned initial migration after verifying billing/quota and backups.

## Release checks

Run `npm run lint`, `npm run build`, and the target platform build before publishing. The repository does not include production signing credentials, Google Play/App Store accounts, production host configuration, or deployment secrets; those must be supplied by the release owner.
