import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../utils/api";
import { apiError, prettyValue } from "../../utils/databaseValues";
export function RelationCell({ value, property, onChange, readOnly = false }) {
  const navigate = useNavigate();
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const target = property.config?.targetDatabaseId;
  const selected = Array.isArray(value) ? value : [];
  useEffect(() => {
    let live = true;
    if (!target) return;
    const load = () => {
      setLoading(true);
      api
        .get(`/databases/${target}/rows`)
        .then((r) => {
          if (live) {
            setOptions(r.data.data || []);
            setError("");
          }
        })
        .catch((e) => {
          if (live) setError(apiError(e));
        })
        .finally(() => {
          if (live) setLoading(false);
        });
    };
    load();
    const listener = (e) => {
      if (e.detail?.databaseId === target) load();
    };
    window.addEventListener("database:changed", listener);
    return () => {
      live = false;
      window.removeEventListener("database:changed", listener);
    };
  }, [target, JSON.stringify(selected)]);
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const toggle = async (id) => {
    const next = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : property.config?.limit === 1
        ? [id]
        : [...selected, id];
    await onChange(next);
  };
  return (
    <div
      ref={ref}
      style={{ position: "relative" }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap gap-1">
        {selected.map((id) => {
          const row = options.find((r) => r.id === id);
          return row ? (
            <button
              type="button"
              key={id}
              className="db-chip"
              onClick={() => navigate(`/pages/${row.page_id}`)}
              title="Open related page"
            >
              ↗ {row.page_title || "Untitled"}
            </button>
          ) : (
            <span key={id} className="db-chip">
              {loading ? "Loading…" : "Unavailable page"}
            </span>
          );
        })}
        {!readOnly && target && (
          <button
            type="button"
            className="db-button"
            onClick={() => setOpen(!open)}
            aria-label={`Edit ${property.name} relation`}
          >
            +
          </button>
        )}
      </div>
      {open && (
        <div className="db-float">
          <input
            aria-label="Search related pages"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search related pages…"
          />
          {error && <p className="db-row-error">{error}</p>}
          {options
            .filter((r) =>
              (r.page_title || "Untitled")
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((r) => (
              <button
                type="button"
                key={r.id}
                className="flex w-full justify-between text-left py-2"
                onClick={() => toggle(r.id)}
              >
                <span>{r.page_title || "Untitled"}</span>
                <span>{selected.includes(r.id) ? "✓" : ""}</span>
              </button>
            ))}
          {!loading && !options.length && (
            <p className="db-muted">No accessible pages in this source.</p>
          )}
        </div>
      )}
    </div>
  );
}
export const RollupCell = ({ value, property }) => (
  <span>{prettyValue(value, property)}</span>
);
