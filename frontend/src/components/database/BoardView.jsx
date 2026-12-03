import React from "react";
import { groupRows, prettyValue, rowTitle } from "../../utils/databaseValues";
export default function BoardView({
  rows,
  properties,
  onRowClick,
  onNewRow,
  onCellChange,
  readOnly = false,
  config = {},
}) {
  const group =
    properties.find((p) => p.id === config.groupBy) ||
    properties.find((p) => ["status", "select"].includes(p.type));
  if (!group)
    return (
      <p className="db-empty">Choose a grouping property in View settings.</p>
    );
  const groups = groupRows(rows, group);
  const visible = properties.filter(
    (p) => config.visibleProperties?.includes(p.id) && p.id !== group.id,
  );
  const drop = async (e, destination) => {
    e.preventDefault();
    if (readOnly) return;
    let data;
    try {
      data = JSON.parse(e.dataTransfer.getData("text/record"));
    } catch {
      return;
    }
    const row = rows.find((r) => r.id === data.id);
    if (!row) return;
    const current = row.cells?.[group.id];
    const value =
      group.type === "multi_select"
        ? [
            ...new Set([
              ...(Array.isArray(current) ? current : []).filter(
                (v) => v !== data.from,
              ),
              ...(destination ? [destination] : []),
            ]),
          ]
        : group.type === "checkbox"
          ? destination === "true"
          : destination || null;
    await onCellChange(row.id, group.id, value);
  };
  return (
    <div className="db-board">
      {groups.map((g) => (
        <section
          key={g.value}
          className="db-board-column"
          onDragOver={(e) => {
            if (!readOnly) e.preventDefault();
          }}
          onDrop={(e) => drop(e, g.value)}
        >
          <header>
            <span>{g.label}</span>
            <span>{g.rows.length}</span>
          </header>
          {g.rows.map((row) => (
            <article
              key={row.id}
              className="db-card"
              draggable={!readOnly && row.access?.canEdit !== false}
              onDragStart={(e) =>
                e.dataTransfer.setData(
                  "text/record",
                  JSON.stringify({ id: row.id, from: g.value }),
                )
              }
            >
              <button className="db-card-title" onClick={() => onRowClick(row)}>
                {rowTitle(row, properties)}
              </button>
              {visible.slice(0, 4).map((p) => (
                <div key={p.id} className="db-muted">
                  <span>{p.name}: </span>
                  {prettyValue(row.cells?.[p.id], p)}
                </div>
              ))}
            </article>
          ))}
          {!readOnly && onNewRow && (
            <button
              className="db-button w-full"
              onClick={() =>
                onNewRow({
                  [group.id]:
                    group.type === "multi_select"
                      ? [g.value].filter(Boolean)
                      : group.type === "checkbox"
                        ? g.value === "true"
                        : g.value || null,
                })
              }
            >
              + New in {g.label}
            </button>
          )}
        </section>
      ))}
    </div>
  );
}
