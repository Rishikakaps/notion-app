import React, { useEffect, useState } from "react";
import api from "../../utils/api";

export default function LocalSignInSettings() {
  const [enabled, setEnabled] = useState(false);
  const [password, setPassword] = useState("");
  const [pin, setPIN] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.get("/auth/quick-sign-in").then(({ data }) => {
      if (active) setEnabled(data.data.enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function save(action) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (action === "save") {
        await api.post("/auth/quick-sign-in/pin", { password, pin });
        setMessage("Your local sign-in PIN is ready.");
      } else {
        await api.delete("/auth/quick-sign-in/" + action, { data: {} });
        setMessage(action === "pin" ? "Local PIN removed." : "Touch ID sign-in revoked.");
      }
      setPassword("");
      setPIN("");
    } catch (err) {
      setError(err.response?.data?.error || "Local sign-in settings could not be saved.");
    } finally {
      setPending(false);
    }
  }

  if (!enabled) return null;
  return (
    <section className="border rounded-xl p-5">
      <h2 className="text-xl font-semibold mb-3">Local sign-in</h2>
      <form className="flex flex-col gap-3 max-w-sm" onSubmit={(event) => {
        event.preventDefault();
        save("save");
      }}>
        <label className="grid gap-1">
          Current password
          <input required type="password" autoComplete="current-password"
            className="p-2 border rounded bg-transparent"
            value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label className="grid gap-1">
          Four-digit PIN
          <input required type="password" autoComplete="off" inputMode="numeric"
            pattern="[0-9]{4}" maxLength={4} className="p-2 border rounded bg-transparent"
            value={pin} onChange={(event) => setPIN(event.target.value)} />
        </label>
        <button disabled={pending} className="px-4 py-2 bg-gray-100 dark:bg-gray-800 rounded">
          Save PIN
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-4">
        <button type="button" disabled={pending} className="underline" onClick={() => save("pin")}>
          Remove PIN
        </button>
        <button type="button" disabled={pending} className="underline" onClick={() => save("device")}>
          Revoke Touch ID sign-in
        </button>
      </div>
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
