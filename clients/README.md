# Personal Workspace apps

All clients open the same self-hosted Personal Workspace web app. Each client stores a workspace address and keeps its own sign-in session. Pages, databases and sharing permissions live on the server. Sign in with separate accounts on each device and share the pages you want to edit together.

On the Mac running the workspace, the Mac client defaults to `http://127.0.0.1:4120`. For use from another computer or phone, enter the HTTPS address of the same workspace server. A loopback address refers to the device running the client. The clients ship without a workspace database, credentials, or private pages.

## Downloads and build

- **Mac** — `macos/build.sh OUTPUT_DIRECTORY` builds an ad-hoc signed DMG with Apple silicon (macOS 12+) and Intel (macOS 14+) binaries. It is intended for direct local installation.
- **Windows** — The Windows client workflow builds a per-user x64 Inno Setup installer and verifies it on a Windows runner. Microsoft Edge WebView2 and .NET Framework 4.8 are required.
- **Linux** — `python3 linux/build.py OUTPUT_DIRECTORY` builds a Debian/Ubuntu package and a portable archive. The portable app requires Python 3, PyGObject, GTK 3 and WebKitGTK 4.1. The Linux client workflow exercises the installed package.
- **Android** — `android/build.sh OUTPUT_DIRECTORY` builds an APK for Android 8 and later using SDK and build tools 36 and Java 21. Set `ANDROID_KEYSTORE` and `ANDROID_KEYSTORE_PASSWORD_FILE` to use your own private signing key with alias `personal-workspace`. Keep the same key for future APK updates. CI generates a separate short-lived test key.

Use **Open in Browser** for flows requiring an external identity provider, such as Google Calendar authorization, or for Android file downloads. Browser and app sign-in sessions are separate.

## Local PIN and Touch ID on macOS

Quick sign-in is opt-in. Set `WORKSPACE_LOCAL_SIGN_IN=true` on the server and set
`PUBLIC_APP_URL` to the exact loopback address used by the client, such as
`http://127.0.0.1:4120`. Bind the server directly to loopback. The quick sign-in
routes reject forwarded requests and requests from other origins.

- To set a four-digit PIN, sign in with your password and open **Settings → Local
  sign-in**. The login page then offers **Use four-digit PIN**. After five failed
  PIN attempts, sign in with your password to set the PIN again.
- On a Mac with enrolled Touch ID, choose **Touch ID → Enable Touch ID** in the
  desktop toolbar. Confirm your workspace username and password. On subsequent
  visits, choose **Touch ID → Sign in with Touch ID**.
- The app stores the Touch ID credential in the Mac's data protection Keychain.
  It is valid for 30 days. Changing the password also invalidates the local PIN
  and Touch ID credential. Use **Settings → Local sign-in** to remove or revoke
  them at any time.

Touch ID requires a build that can access the data protection Keychain. Supply
a suitable Apple signing identity to the macOS build with
`WORKSPACE_MACOS_SIGN_IDENTITY` and its app-identifier entitlement file through
`WORKSPACE_MACOS_ENTITLEMENTS`. If the signature also requires a provisioning
profile, pass it with `WORKSPACE_MACOS_PROVISIONING_PROFILE`. The PIN and regular password work in unsigned
builds. Touch ID support in this change applies to the macOS app.
