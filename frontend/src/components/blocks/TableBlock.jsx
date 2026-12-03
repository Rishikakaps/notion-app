import React, { useEffect, useMemo, useState } from "react";

const createTable = () => ({
  hasHeader: true,
  headerColumn: false,
  headerRow: {
    id: crypto.randomUUID(),
    cells: ["Column 1", "Column 2", "Column 3"],
  },
  rows: [
    { id: crypto.randomUUID(), cells: ["", "", ""] },
    { id: crypto.randomUUID(), cells: ["", "", ""] },
  ],
  widths: [160, 160, 160],
  cellStyles: {},
});
const color = (value) =>
  /^#[0-9a-f]{6}$/i.test(value || "") ? value : undefined;
function Cell({ value, canEdit, onChange, isHeader, onFocus, format }) {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const style = {
    color: color(format?.color),
    backgroundColor: color(format?.background),
  };
  return canEdit ? (
    <input
      aria-label={isHeader ? "Table heading" : "Table cell"}
      value={draft}
      onFocus={onFocus}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== value) onChange(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.target.blur();
      }}
      style={style}
      className={`w-full bg-transparent p-2 text-sm outline-none focus:ring-1 focus:ring-inset focus:ring-blue-400 ${isHeader ? "font-semibold" : ""}`}
    />
  ) : (
    <div
      style={style}
      className={`min-h-[36px] whitespace-pre-wrap p-2 text-sm ${isHeader ? "font-semibold" : ""}`}
    >
      {String(value ?? "")}
    </div>
  );
}
export default function TableBlock({ block, onUpdate, onDelete, canEdit }) {
  const initial = useMemo(createTable, [block.id]);
  const content =
    block.content &&
    typeof block.content === "object" &&
    Array.isArray(block.content.rows)
      ? block.content
      : initial;
  const rows = (content.rows || []).map((r, i) =>
    Array.isArray(r) ? { id: `legacy-${i}`, cells: r } : r,
  );
  const count = content.headerRow?.cells?.length || rows[0]?.cells?.length || 3;
  const header = content.headerRow || {
    id: "header",
    cells: Array.from({ length: count }, (_, i) => `Column ${i + 1}`),
  };
  const [selection, setSelection] = useState(null);
  const save = (patch) =>
    canEdit && onUpdate({ ...content, rows, headerRow: header, ...patch });
  const update = (rowId, index, value) =>
    rowId === header.id
      ? save({
          headerRow: {
            ...header,
            cells: header.cells.map((x, i) => (i === index ? value : x)),
          },
        })
      : save({
          rows: rows.map((r) =>
            r.id === rowId
              ? {
                  ...r,
                  cells: r.cells.map((x, i) => (i === index ? value : x)),
                }
              : r,
          ),
        });
  const removeColumn = (index) => {
    if (count <= 1) return;
    const cellStyles = {};
    for (const [key, style] of Object.entries(content.cellStyles || {})) {
      const at = key.lastIndexOf(":");
      const ci = Number(key.slice(at + 1));
      if (ci !== index)
        cellStyles[`${key.slice(0, at)}:${ci > index ? ci - 1 : ci}`] = style;
    }
    save({
      rows: rows.map((r) => ({
        ...r,
        cells: r.cells.filter((_, i) => i !== index),
      })),
      headerRow: {
        ...header,
        cells: header.cells.filter((_, i) => i !== index),
      },
      widths: (content.widths || Array(count).fill(160)).filter(
        (_, i) => i !== index,
      ),
      cellStyles,
    });
    setSelection(null);
  };
  const styleSelection = (patch) => {
    if (!selection) return;
    const key = `${selection.rowId}:${selection.column}`;
    save({
      cellStyles: {
        ...(content.cellStyles || {}),
        [key]: { ...(content.cellStyles?.[key] || {}), ...patch },
      },
    });
  };
  const renderRow = (row, ri, isHeader = false) => (
    <tr key={row.id} className="border-b border-gray-100 dark:border-gray-800">
      {row.cells.map((value, ci) => (
        <td
          key={ci}
          className="border-r border-gray-200 p-0 align-top dark:border-gray-700"
        >
          <Cell
            value={value}
            canEdit={canEdit}
            isHeader={isHeader || (content.headerColumn && ci === 0)}
            onFocus={() => setSelection({ rowId: row.id, column: ci })}
            onChange={(v) => update(row.id, ci, v)}
            format={content.cellStyles?.[`${row.id}:${ci}`]}
          />
        </td>
      ))}
      {canEdit && !isHeader && (
        <td className="w-8 p-1">
          <button
            type="button"
            aria-label={`Delete table row ${ri + 1}`}
            onClick={() => save({ rows: rows.filter((r) => r.id !== row.id) })}
            className="text-gray-400"
          >
            ×
          </button>
        </td>
      )}
    </tr>
  );
  return (
    <div className="my-3">
      <div className="overflow-x-auto rounded border border-gray-200 dark:border-gray-700">
        <table
          className="border-collapse"
          style={{
            tableLayout: "fixed",
            width: (content.widths || Array(count).fill(160)).reduce(
              (sum, width) =>
                sum + Math.max(60, Math.min(600, Number(width) || 160)),
              0,
            ),
          }}
        >
          <colgroup>
            {Array.from({ length: count }, (_, i) => (
              <col
                key={i}
                style={{
                  width: Math.max(
                    60,
                    Math.min(600, Number(content.widths?.[i]) || 160),
                  ),
                }}
              />
            ))}
          </colgroup>
          {content.hasHeader && (
            <thead className="bg-gray-50 dark:bg-gray-900">
              {renderRow(header, -1, true)}
            </thead>
          )}
          <tbody>{rows.map((r, i) => renderRow(r, i))}</tbody>
        </table>
      </div>
      {canEdit && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-500">
          <button
            type="button"
            onClick={() =>
              save({
                rows: [
                  ...rows,
                  { id: crypto.randomUUID(), cells: Array(count).fill("") },
                ],
              })
            }
          >
            + Row
          </button>
          <button
            type="button"
            onClick={() =>
              save({
                rows: rows.map((r) => ({ ...r, cells: [...r.cells, ""] })),
                headerRow: {
                  ...header,
                  cells: [...header.cells, `Column ${count + 1}`],
                },
                widths: [...(content.widths || Array(count).fill(160)), 160],
              })
            }
          >
            + Column
          </button>
          <label>
            <input
              type="checkbox"
              checked={!!content.hasHeader}
              onChange={(e) => save({ hasHeader: e.target.checked })}
            />{" "}
            Header row
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!content.headerColumn}
              onChange={(e) => save({ headerColumn: e.target.checked })}
            />{" "}
            Header column
          </label>
          <button type="button" onClick={onDelete} className="ml-auto">
            Delete table
          </button>
          {selection && (
            <div className="flex w-full flex-wrap items-center gap-3 rounded bg-gray-50 p-2 dark:bg-gray-900">
              <span>Column {selection.column + 1}</span>
              <label>
                Width{" "}
                <input
                  aria-label="Selected table column width"
                  type="range"
                  min="60"
                  max="600"
                  value={content.widths?.[selection.column] || 160}
                  onChange={(e) =>
                    save({
                      widths: Array.from({ length: count }, (_, i) =>
                        i === selection.column
                          ? Number(e.target.value)
                          : content.widths?.[i] || 160,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Text{" "}
                <input
                  type="color"
                  aria-label="Selected cell text color"
                  value={
                    content.cellStyles?.[
                      `${selection.rowId}:${selection.column}`
                    ]?.color || "#374151"
                  }
                  onChange={(e) => styleSelection({ color: e.target.value })}
                />
              </label>
              <label>
                Background{" "}
                <input
                  type="color"
                  aria-label="Selected cell background color"
                  value={
                    content.cellStyles?.[
                      `${selection.rowId}:${selection.column}`
                    ]?.background || "#ffffff"
                  }
                  onChange={(e) =>
                    styleSelection({ background: e.target.value })
                  }
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  styleSelection({ color: undefined, background: undefined })
                }
              >
                Reset cell color
              </button>
              <button
                type="button"
                onClick={() => removeColumn(selection.column)}
              >
                Delete selected column
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
