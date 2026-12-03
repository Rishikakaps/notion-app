import React, { useEffect, useState } from "react";
import { X, Plus, Trash2, Copy, ArrowUp, ArrowDown } from "lucide-react";
import { usePages } from "../../context/PageContext";
import api from "../../utils/api";
import {
  PROPERTY_TYPES,
  apiError,
  changedDatabase,
  optionsFor,
} from "../../utils/databaseValues";
import "./database.css";
export default function PropertyManager({
  dbId,
  properties,
  setProperties,
  onClose,
  canEdit = true,
  onSaved,
}) {
  const { pages } = usePages();
  const [selected, setSelected] = useState(null);
  const [name, setName] = useState("");
  const [type, setType] = useState("text");
  const [config, setConfig] = useState({});
  const [options, setOptions] = useState("");
  const [targetProperties, setTargetProperties] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const databases = pages.filter((p) => p.type === "database");
  const relations = properties.filter((p) => p.type === "relation");
  const title = selected?.is_title || selected?.type === "title";
  const edit = (property) => {
    setSelected(property || {});
    setName(property?.name || "");
    setType(property?.type || "text");
    setConfig(property?.config || {});
    setOptions(
      optionsFor(property)
        .map((o) => o.name)
        .join("\n"),
    );
    setError("");
  };
  useEffect(() => {
    const relation = relations.find((p) => p.id === config.relationPropertyId);
    const target = relation?.config?.targetDatabaseId;
    if (type === "rollup" && target)
      api
        .get(`/databases/${target}/schema`)
        .then((r) => setTargetProperties(r.data.data || []))
        .catch((e) => setError(apiError(e)));
    else setTargetProperties([]);
  }, [type, config.relationPropertyId, properties]);
  const reload = async () => {
    const r = await api.get(`/databases/${dbId}/schema`);
    setProperties(r.data.data);
    changedDatabase(dbId);
    onSaved?.();
  };
  const save = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError("");
    try {
      let next = { ...config };
      if (["select", "status", "multi_select"].includes(type)) {
        const old = optionsFor(selected);
        next.options = options
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((n) => old.find((o) => o.name === n) || n);
      }
      if (type === "relation")
        next = {
          ...next,
          targetDatabaseId: config.targetDatabaseId || databases[0]?.id,
          limit: config.limit === 1 ? 1 : null,
        };
      if (type === "rollup")
        next = { ...next, aggregation: config.aggregation || "count" };
      const body = { name: name.trim(), type, config: next };
      if (selected?.id)
        await api.patch(`/databases/${dbId}/properties/${selected.id}`, body);
      else await api.post(`/databases/${dbId}/properties`, body);
      await reload();
      setSelected(null);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (p) => {
    if (!confirm(`Delete “${p.name}” and its stored values?`)) return;
    try {
      await api.delete(`/databases/${dbId}/properties/${p.id}`);
      await reload();
      setSelected(null);
    } catch (e) {
      setError(apiError(e));
    }
  };
  const duplicate = async (p) => {
    try {
      await api.post(`/databases/${dbId}/properties`, {
        name: `${p.name} copy`,
        type: p.type,
        config: p.config,
      });
      await reload();
    } catch (e) {
      setError(apiError(e));
    }
  };
  const move = async (p, dir) => {
    const list = [...properties];
    const i = list.findIndex((x) => x.id === p.id);
    if (i + dir < 0 || i + dir >= list.length) return;
    [list[i], list[i + dir]] = [list[i + dir], list[i]];
    try {
      for (let n = 0; n < list.length; n++)
        await api.patch(`/databases/${dbId}/properties/${list[n].id}`, {
          position: n,
        });
      await reload();
    } catch (e) {
      setError(apiError(e));
    }
  };
  const set = (key, value) => setConfig((c) => ({ ...c, [key]: value }));
  return (
    <div
      className="db-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="property-heading"
        className="db-dialog"
      >
        <header>
          <h2 id="property-heading">Database properties</h2>
          <button aria-label="Close properties" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        {error && (
          <div className="db-error" role="alert">
            {error}
          </div>
        )}
        {selected ? (
          <form onSubmit={save}>
            <label>
              Name
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Type
              <select
                value={type}
                disabled={title}
                onChange={(e) => {
                  setType(e.target.value);
                  setConfig({});
                  setOptions("");
                }}
              >
                {title && <option value={type}>Title</option>}
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            {["select", "status", "multi_select"].includes(type) && (
              <label>
                Options (one per line)
                <textarea
                  value={options}
                  onChange={(e) => setOptions(e.target.value)}
                  placeholder="To do\nIn progress\nDone"
                />
              </label>
            )}
            {type === "number" && (
              <>
                <label>
                  Display
                  <select
                    value={config.format || "number"}
                    onChange={(e) => set("format", e.target.value)}
                  >
                    <option value="number">Number</option>
                    <option value="percent">Percent</option>
                    <option value="currency">Currency</option>
                  </select>
                </label>
                {config.format === "currency" && (
                  <label>
                    Currency code
                    <input
                      value={config.currency || "USD"}
                      onChange={(e) =>
                        set("currency", e.target.value.toUpperCase())
                      }
                      maxLength={3}
                    />
                  </label>
                )}
              </>
            )}
            {type === "formula" && (
              <>
                <label>
                  Expression
                  <textarea
                    value={config.expression || ""}
                    onChange={(e) => set("expression", e.target.value)}
                    placeholder={'prop("Hours") * 2'}
                  />
                </label>
                <p className="db-muted">
                  Use property names with prop("Name"), arithmetic, comparisons
                  and the supported text, number, date and conditional
                  functions. Invalid expressions display an error on each
                  affected item.
                </p>
              </>
            )}
            {type === "relation" && (
              <>
                <label>
                  Related database
                  <select
                    required
                    value={config.targetDatabaseId || databases[0]?.id || ""}
                    onChange={(e) => set("targetDatabaseId", e.target.value)}
                  >
                    {databases.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Maximum related pages
                  <select
                    value={config.limit === 1 ? "one" : "many"}
                    onChange={(e) =>
                      set("limit", e.target.value === "one" ? 1 : null)
                    }
                  >
                    <option value="many">No limit</option>
                    <option value="one">One page</option>
                  </select>
                </label>
                <label className="db-inline-label">
                  <input
                    type="checkbox"
                    checked={!!config.twoWay || !!config.inversePropertyId}
                    disabled={!!config.inversePropertyId}
                    onChange={(e) => set("twoWay", e.target.checked)}
                  />
                  Show reciprocal relation on the other database
                </label>
                {config.twoWay && !config.inversePropertyId && (
                  <label>
                    Reciprocal property name
                    <input
                      value={config.inverseName || ""}
                      onChange={(e) => set("inverseName", e.target.value)}
                      placeholder="Related pages"
                    />
                  </label>
                )}
              </>
            )}
            {type === "rollup" && (
              <>
                <label>
                  Relation
                  <select
                    required
                    value={config.relationPropertyId || ""}
                    onChange={(e) => set("relationPropertyId", e.target.value)}
                  >
                    <option value="">Choose relation…</option>
                    {relations.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Calculate
                  <select
                    value={config.aggregation || "count"}
                    onChange={(e) => set("aggregation", e.target.value)}
                  >
                    {[
                      "count",
                      "sum",
                      "average",
                      "values",
                      "unique",
                      "min",
                      "max",
                      "median",
                      "range",
                      "count_empty",
                      "count_values",
                      "percent_empty",
                      "percent_not_empty",
                      "earliest",
                      "latest",
                    ].map((a) => (
                      <option key={a} value={a}>
                        {a.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                {(config.aggregation || "count") !== "count" && (
                  <label>
                    Target property
                    <select
                      required
                      value={config.targetPropertyId || ""}
                      onChange={(e) => set("targetPropertyId", e.target.value)}
                    >
                      <option value="">Choose property…</option>
                      {targetProperties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {type === "unique_id" && (
              <label>
                Prefix
                <input
                  value={config.prefix || ""}
                  onChange={(e) => set("prefix", e.target.value)}
                  placeholder="TASK"
                />
              </label>
            )}
            <footer>
              <button
                type="button"
                className="db-button"
                onClick={() => setSelected(null)}
              >
                Cancel
              </button>
              <button
                className="db-button db-primary"
                disabled={saving || !name.trim()}
              >
                {saving ? "Saving…" : "Save property"}
              </button>
            </footer>
          </form>
        ) : (
          <>
            <div>
              {properties.map((p, i) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2 py-2 border-b border-gray-100 dark:border-gray-800"
                >
                  <button
                    className="flex-1 text-left"
                    onClick={() => canEdit && edit(p)}
                  >
                    <strong className="font-medium">{p.name}</strong>{" "}
                    <span className="db-muted">
                      {p.is_title ? "title" : p.type.replaceAll("_", " ")}
                    </span>
                  </button>
                  {canEdit && (
                    <>
                      <button
                        aria-label={`Move ${p.name} up`}
                        disabled={i === 0}
                        onClick={() => move(p, -1)}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        aria-label={`Move ${p.name} down`}
                        disabled={i === properties.length - 1}
                        onClick={() => move(p, 1)}
                      >
                        <ArrowDown size={13} />
                      </button>
                      {!p.is_title && p.type !== "title" && (
                        <>
                          <button
                            title="Duplicate property"
                            onClick={() => duplicate(p)}
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            title="Delete property"
                            onClick={() => remove(p)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
            {canEdit && (
              <button className="db-button mt-4" onClick={() => edit(null)}>
                <Plus size={14} /> Add property
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
