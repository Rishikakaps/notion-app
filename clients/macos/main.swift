import AppKit
import WebKit

final class WorkspaceApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var origin: URL?
    private var window: NSWindow!
    private let address = NSTextField()
    private let status = NSTextField(labelWithString: "")
    private let web = WKWebView()
    private let touchID = TouchIDSignIn()
    private var biometricTask: Task<Void, Never>?
    private let fallback = "http://127.0.0.1:4120"

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1150, height: 790),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Personal Workspace"
        window.minSize = NSSize(width: 500, height: 360)
        window.center()

        address.placeholderString = "Workspace address"
        address.setAccessibilityLabel("Workspace address")
        address.target = self
        address.action = #selector(connect)
        address.setContentHuggingPriority(.defaultLow, for: .horizontal)
        address.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        let touchIDMenu = NSMenu()
        for (title, action) in [("Sign in with Touch ID", #selector(signInWithTouchID)),
                                ("Enable Touch ID…", #selector(enableTouchID))] {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
            item.target = self
            touchIDMenu.addItem(item)
        }
        let touchIDSelector = NSPopUpButton()
        touchIDSelector.menu = touchIDMenu
        touchIDSelector.pullsDown = true
        let titleItem = NSMenuItem(title: "Touch ID", action: nil, keyEquivalent: "")
        touchIDMenu.insertItem(titleItem, at: 0)
        touchIDSelector.isHidden = !touchID.available
        let toolbar = NSStackView(views: [
            button("Back", #selector(goBack)),
            button("Reload", #selector(reload)),
            address,
            button("Connect", #selector(connect)),
            touchIDSelector,
            button("Open in Browser", #selector(openInBrowser))
        ])
        toolbar.spacing = 8
        toolbar.edgeInsets = NSEdgeInsets(top: 9, left: 12, bottom: 9, right: 12)
        status.textColor = .secondaryLabelColor
        status.lineBreakMode = .byTruncatingTail
        status.setAccessibilityLabel("Connection status")
        web.navigationDelegate = self
        web.uiDelegate = self

        let content = NSView()
        window.contentView = content
        for view in [toolbar, web, status] {
            content.addSubview(view)
            view.translatesAutoresizingMaskIntoConstraints = false
        }
        NSLayoutConstraint.activate([
            toolbar.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            toolbar.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            toolbar.topAnchor.constraint(equalTo: content.topAnchor),
            web.topAnchor.constraint(equalTo: toolbar.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: status.topAnchor, constant: -4),
            status.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 12),
            status.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -12),
            status.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -6)
        ])
        address.stringValue = UserDefaults.standard.string(forKey: "workspaceOrigin") ?? fallback
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        connect()
    }

    private func button(_ title: String, _ action: Selector) -> NSButton {
        NSButton(title: title, target: self, action: action)
    }

    private func baseURL(_ raw: String) -> URL? {
        guard var parts = URLComponents(string: raw.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = parts.scheme?.lowercased(),
              let host = parts.host?.lowercased(), !host.isEmpty,
              parts.user == nil, parts.password == nil,
              scheme == "https" || (scheme == "http" && ["localhost", "127.0.0.1", "[::1]", "::1"].contains(host))
        else { return nil }
        parts.scheme = scheme
        parts.host = host
        if parts.port == (scheme == "https" ? 443 : 80) { parts.port = nil }
        parts.path = ""
        parts.query = nil
        parts.fragment = nil
        return parts.url
    }

    private func sameWorkspace(_ url: URL) -> Bool {
        guard let origin, let target = baseURL(url.absoluteString) else { return false }
        return origin == target
    }

    @objc private func connect() {
        guard let target = baseURL(address.stringValue) else {
            status.stringValue = "Enter an HTTPS workspace address or a loopback address on this Mac."
            return
        }
        origin = target
        address.stringValue = target.absoluteString
        UserDefaults.standard.set(address.stringValue, forKey: "workspaceOrigin")
        status.stringValue = "Connecting…"
        web.load(URLRequest(url: target))
    }

    private func localBiometricOrigin() -> URL? {
        guard let origin, let host = origin.host,
              ["localhost", "127.0.0.1", "::1", "[::1]"].contains(host),
              biometricTask == nil else { return nil }
        return origin
    }

    @objc private func enableTouchID() {
        guard let origin = localBiometricOrigin() else {
            status.stringValue = "Touch ID is available for a local workspace on this Mac."
            return
        }
        let dialog = NSAlert()
        dialog.messageText = "Enable Touch ID for Personal Workspace"
        dialog.informativeText = "Confirm your local workspace account to link this Mac."
        dialog.addButton(withTitle: "Enable Touch ID")
        dialog.addButton(withTitle: "Cancel")
        let username = NSTextField()
        username.placeholderString = "Username"
        username.setAccessibilityLabel("Workspace username")
        let password = NSSecureTextField()
        password.placeholderString = "Workspace password"
        password.setAccessibilityLabel("Workspace password")
        let fields = NSStackView(views: [username, password])
        fields.orientation = .vertical
        for field in [username, password] { field.widthAnchor.constraint(equalToConstant: 270).isActive = true }
        dialog.accessoryView = fields
        dialog.window.initialFirstResponder = username
        guard dialog.runModal() == .alertFirstButtonReturn,
              !username.stringValue.isEmpty, !password.stringValue.isEmpty else { return }
        let credentials = (username.stringValue, password.stringValue)
        password.stringValue = ""
        biometricTask = Task {
            defer { biometricTask = nil }
            do {
                try await touchID.enroll(at: origin, username: credentials.0, password: credentials.1)
                status.stringValue = "Touch ID is enabled for this workspace."
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    @objc private func signInWithTouchID() {
        guard let origin = localBiometricOrigin() else {
            status.stringValue = "Touch ID is available for a local workspace on this Mac."
            return
        }
        biometricTask = Task {
            defer { biometricTask = nil }
            do {
                let cookies = try await touchID.cookies(at: origin)
                guard sameWorkspace(origin) else { return }
                // Discard the old page session before loading the new HttpOnly cookie.
                _ = try? await web.evaluateJavaScript("localStorage.removeItem('notion_token')")
                for cookie in cookies {
                    await web.configuration.websiteDataStore.httpCookieStore.setCookie(cookie)
                }
                guard sameWorkspace(origin) else { return }
                web.load(URLRequest(url: origin))
            } catch {
                status.stringValue = error.localizedDescription
            }
        }
    }

    @objc private func goBack() { web.goBack() }
    @objc private func reload() {
        if web.url == nil { connect() }
        else { web.reload() }
    }
    @objc private func openInBrowser() {
        if let url = web.url ?? origin { openExternal(url) }
    }

    private func openExternal(_ url: URL) {
        guard ["https", "http"].contains(url.scheme?.lowercased() ?? ""),
              url.user == nil, url.password == nil else { return }
        NSWorkspace.shared.open(url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if navigationAction.targetFrame?.isMainFrame == false {
            decisionHandler(.allow)
        } else if sameWorkspace(url) {
            if navigationAction.shouldPerformDownload { decisionHandler(.download) }
            else if navigationAction.targetFrame == nil {
                decisionHandler(.cancel)
                webView.load(navigationAction.request)
            } else { decisionHandler(.allow) }
        } else {
            decisionHandler(.cancel)
            if navigationAction.navigationType == .linkActivated { openExternal(url) }
            else { status.stringValue = "To continue on another site, open the workspace in your browser." }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        guard response.isForMainFrame, let url = response.response.url else { decisionHandler(.allow); return }
        guard sameWorkspace(url) else {
            status.stringValue = "To continue on another site, open the workspace in your browser."
            decisionHandler(.cancel)
            return
        }
        let attachment = (response.response as? HTTPURLResponse)?
            .value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment") == true
        decisionHandler(attachment || !response.canShowMIMEType ? .download : .allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        status.stringValue = ""
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled {
            status.stringValue = "Could not connect. Check the address and make sure the workspace server is running."
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.url : nil)
        }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let dialog = NSAlert()
        dialog.messageText = message
        dialog.addButton(withTitle: "Continue")
        dialog.addButton(withTitle: "Cancel")
        dialog.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let delegate = WorkspaceApp()
let application = NSApplication.shared
application.setActivationPolicy(.regular)
application.delegate = delegate
application.run()
