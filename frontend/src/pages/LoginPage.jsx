import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";
import api from "../utils/api";

const LoginPage = () => {
  const { login, loginWithPIN } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [allowPIN, setAllowPIN] = useState(false);
  const [pinMode, setPINMode] = useState(false);

  useEffect(() => {
    let active = true;
    api.get("/auth/quick-sign-in").then(({ data }) => {
      if (active) setAllowPIN(data.data.enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { success, error: signInError } = pinMode
      ? await loginWithPIN(username, password)
      : { success: await login(username, password), error: "Invalid username or password" };
    if (success) {
      navigate("/home");
    } else {
      setError(signInError);
      showToast(signInError, "error");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-xs space-y-6">
        <div className="text-center">
          <h1 className="block text-3xl font-bold text-gray-900">
            Personal Workspace
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Sign in to your workspace
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label
              htmlFor="username"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="block w-full rounded-md border-0 py-1.5 pl-1 pr-3 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              {pinMode ? "Four-digit PIN" : "Password"}
            </label>
            <input
              id="password"
              type="password"
              autoComplete={pinMode ? "off" : "current-password"}
              inputMode={pinMode ? "numeric" : undefined}
              pattern={pinMode ? "[0-9]{4}" : undefined}
              maxLength={pinMode ? 4 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="block w-full rounded-md border-0 py-1.5 pl-1 pr-3 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </div>
        </form>
        {allowPIN && (
          <button
            type="button"
            className="block mx-auto text-sm text-indigo-700 underline"
            disabled={loading}
            onClick={() => {
              setPassword("");
              setError("");
              setPINMode(!pinMode);
            }}
          >
            {pinMode ? "Use password" : "Use four-digit PIN"}
          </button>
        )}
        <p className="text-center text-sm text-gray-500">
          Use the account configured by your workspace owner.
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
