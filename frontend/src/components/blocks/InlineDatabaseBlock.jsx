import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../utils/api";
import { usePages } from "../../context/PageContext";
import DatabaseSurface from "../database/DatabaseSurface";
import { prettyValue, rowTitle } from "../../utils/databaseValues";
import "../database/database.css";

function PublicDatabase({ block }) {
  const navigate = useNavigate();
  const id = block.content?.databaseId;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    if (!id) return;
    Promise.all([
      api.get(`/public/databases/${id}/schema`),
      api.get(`/public/databases/${id}/rows`),
    ])
      .then(([schema, rows]) => {
        if (live)
          setData({
            properties: schema.data.data || [],
            rows: rows.data.data || [],
          });
      })
      .catch(() => {
        if (live) setError("This database is not published or is unavailable.");
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (!id) return null;
  if (error) return <p className="db-notice">{error}</p>;
  if (!data) return <p className="db-loader">Loading published database…</p>;
  return (
    <section className="db-surface border rounded-lg my-3 p-3">
      <div className="db-table-wrap">
        <table className="db-table">
          <thead>
            <tr>
              {data.properties.map((p) => (
                <th key={p.id}>{p.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                {data.properties.map((p, i) => (
                  <td key={p.id}>
                    {i === 0 ? (
                      <button
                        className="underline"
                        onClick={() => navigate(`/public/${row.page_id}`)}
                      >
                        {rowTitle(row, data.properties)}
                      </button>
                    ) : p.type === "relation" ? (
                      <span>
                        {Array.isArray(row.cells?.[p.id])
                          ? `${row.cells[p.id].length} related items`
                          : "—"}
                      </span>
                    ) : (
                      prettyValue(row.cells?.[p.id], p)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function PrivateDatabase({ block, onUpdate, canEdit }) {
  const { pages, createPage } = usePages();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const id = block.content?.databaseId;
  if (id)
    return (
      <div className="border border-gray-200 dark:border-gray-800 rounded-lg p-3 my-3">
        <DatabaseSurface
          dbId={id}
          instanceId={`block:${block.id}`}
          compact
          readOnly={!canEdit}
        />
        {canEdit && (
          <button
            className="db-button mt-2"
            onClick={() => onUpdate({ ...block.content, databaseId: null })}
          >
            Choose another database
          </button>
        )}
      </div>
    );
  if (!canEdit) return null;
  return (
    <section className="db-surface border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg p-5 my-3">
      <strong>Link a database</strong>
      <input
        className="block w-full my-3"
        aria-label="Search databases"
        placeholder="Search databases…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="max-h-56 overflow-auto">
        {pages
          .filter(
            (p) =>
              p.type === "database" &&
              p.title?.toLowerCase().includes(search.toLowerCase()),
          )
          .map((p) => (
            <button
              className="db-list-row w-full text-left"
              key={p.id}
              onClick={() => onUpdate({ ...block.content, databaseId: p.id })}
            >
              {p.icon || "▦"} {p.title}
            </button>
          ))}
      </div>
      {error && <p className="db-error">{error}</p>}
      <button
        className="db-button mt-3"
        onClick={async () => {
          try {
            const page = await createPage(null, "database");
            onUpdate({ ...block.content, databaseId: page.id });
          } catch (e) {
            setError("Could not create database.");
          }
        }}
      >
        + Create new database
      </button>
    </section>
  );
}
export default function InlineDatabaseBlock(props) {
  return props.publicContext ? (
    <PublicDatabase block={props.block} />
  ) : (
    <PrivateDatabase {...props} />
  );
}
