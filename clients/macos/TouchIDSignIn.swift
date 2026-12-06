import AppKit
import LocalAuthentication
import Security

final class TouchIDSignIn: NSObject, URLSessionTaskDelegate {
    private let service = "com.personalworkspace.client.biometric-sign-in"

    var available: Bool {
        LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
    }

    private func keychainQuery(_ origin: URL) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: origin.absoluteString,
            kSecUseDataProtectionKeychain as String: true
        ]
    }

    func enroll(at origin: URL, username: String, password: String) async throws {
        let context = LAContext()
        try await context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,
                                         localizedReason: "Enable Touch ID for Personal Workspace")
        guard let access = SecAccessControlCreateWithFlags(
            nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .biometryCurrentSet, nil
        ) else { throw SignInError.keychain }
        let query = keychainQuery(origin)
        let (body, _) = try await request(at: origin, path: "device",
                                         values: ["username": username, "password": password])
        guard let result = try JSONSerialization.jsonObject(with: body) as? [String: Any],
              let data = result["data"] as? [String: String], let token = data["token"]
        else { throw SignInError.response }
        let removed = SecItemDelete(query as CFDictionary)
        guard removed == errSecSuccess || removed == errSecItemNotFound else { throw SignInError.keychain }
        var item = query
        item[kSecAttrAccessControl as String] = access
        item[kSecValueData as String] = Data(token.utf8)
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { throw SignInError.keychain }
    }

    func cookies(at origin: URL) async throws -> [HTTPCookie] {
        let token = try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<String, Error>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let context = LAContext()
                context.localizedReason = "Sign in to Personal Workspace"
                var query = self.keychainQuery(origin)
                query[kSecUseAuthenticationContext as String] = context
                query[kSecReturnData as String] = true
                var item: CFTypeRef?
                let status = SecItemCopyMatching(query as CFDictionary, &item)
                if status == errSecSuccess, let data = item as? Data,
                   let token = String(data: data, encoding: .utf8) {
                    continuation.resume(returning: token)
                } else {
                    continuation.resume(throwing: status == errSecItemNotFound ?
                                        SignInError.notEnrolled : SignInError.keychain)
                }
            }
        }
        let (_, response) = try await request(at: origin, path: "device/login", values: ["token": token])
        let headers = response.allHeaderFields.reduce(into: [String: String]()) { items, header in
            if let key = header.key as? String, let value = header.value as? String {
                items[key] = value
            }
        }
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: headers, for: origin)
            .filter { $0.name == "notion_session" && $0.isHTTPOnly }
        guard !cookies.isEmpty else { throw SignInError.response }
        return cookies
    }

    private func request(at origin: URL, path: String, values: [String: String]) async throws -> (Data, HTTPURLResponse) {
        guard let host = origin.host, ["localhost", "127.0.0.1", "::1", "[::1]"].contains(host),
              let scheme = origin.scheme, ["http", "https"].contains(scheme)
        else { throw SignInError.response }
        var request = URLRequest(url: origin.appendingPathComponent("api/auth/quick-sign-in/" + path))
        request.httpMethod = "POST"
        request.setValue(origin.absoluteString, forHTTPHeaderField: "Origin")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(values)
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = false
        configuration.timeoutIntervalForRequest = 10
        let session = URLSession(configuration: configuration, delegate: self, delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        let (body, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw SignInError.response }
        switch http.statusCode {
        case 200: return (body, http)
        case 401: throw SignInError.unauthorized
        case 404: throw SignInError.disabled
        default: throw SignInError.response
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    enum SignInError: LocalizedError {
        case keychain, notEnrolled, unauthorized, disabled, response
        var errorDescription: String? {
            switch self {
            case .keychain: return "Touch ID could not read or save this credential. Sign in with your password."
            case .notEnrolled: return "Enable Touch ID for this workspace first."
            case .unauthorized: return "Sign-in rejected. Check the password or enroll Touch ID again."
            case .disabled: return "Local sign-in is disabled on this server."
            case .response: return "The workspace could not complete Touch ID sign-in."
            }
        }
    }
}
