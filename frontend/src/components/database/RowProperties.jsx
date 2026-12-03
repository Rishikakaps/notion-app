import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../utils/api";
import CellEditor from "./CellEditor";
import {
  apiError,
  changedDatabase,
  dateStart,
  safeLink,
} from "../../utils/databaseValues";
import "./database.css";

export default function RowProperties({ pageId, canEdit = true, onChange }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [calendar, setCalendar] = useState(null);
  const [calendarError, setCalendarError] = useState("");
  const [datePropertyId, setDatePropertyId] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(null);
  const load = useCallback(async () => {
    try {
      const r = await api.get(`/databases/records/${pageId}`);
      setData(r.data.data);
      setError("");
    } catch (e) {
      if (e.response?.status === 404) {
        setData(null);
        setError("");
      } else setError(apiError(e));
    }
  }, [pageId]);
  useEffect(() => {
    setData(null);
    setPublished(null);
    setCalendarError("");
    load();
    const listener = () => load();
    window.addEventListener("database:changed", listener);
    window.addEventListener("workspace:changed", listener);
    return () => {
      window.removeEventListener("database:changed", listener);
      window.removeEventListener("workspace:changed", listener);
    };
  }, [load]);
  const editable = !!data && canEdit && data.access?.canEdit !== false;
  const dates = data?.properties?.filter((p) => p.type === "date") || [];
  useEffect(() => {
    setDatePropertyId((old) =>
      dates.some((p) => p.id === old) ? old : dates[0]?.id || "",
    );
  }, [JSON.stringify(dates.map((p) => p.id))]);
  useEffect(() => {
    if (!editable || !dates.length) return;
    let live = true;
    setCalendar(null);
    api
      .get("/calendar/status")
      .then((r) => {
        if (live) {
          setCalendar(r.data.data);
          setCalendarError("");
        }
      })
      .catch((e) => {
        if (live) setCalendarError(apiError(e));
      });
    return () => {
      live = false;
    };
  }, [editable, pageId, dates.length]);
  const update = async (propertyId, value) => {
    if (!editable) return;
    try {
      await api.patch(
        `/databases/${data.row.database_id}/rows/${data.row.id}/cells`,
        { [propertyId]: value },
      );
      await load();
      setPublished(null);
      changedDatabase(data.row.database_id);
      onChange?.();
    } catch (e) {
      setError(apiError(e));
      throw e;
    }
  };
  const publish = async () => {
    if (!editable || !calendar?.connected || !datePropertyId) return;
    setPublishing(true);
    setCalendarError("");
    setPublished(null);
    try {
      const r = await api.post(`/calendar/publish/${data.row.id}`, {
        datePropertyId,
      });
      setPublished(r.data.data);
    } catch (e) {
      setCalendarError(apiError(e));
    } finally {
      setPublishing(false);
    }
  };
  if (!data && !error) return null;
  return (
    <div className="db-surface py-4 border-b border-gray-100 dark:border-gray-800">
      {error && (
        <div role="alert" className="db-error">
          {error}
        </div>
      )}
      {data?.properties?.map((property) => (
        <div key={property.id} className="db-property-row">
          <div className="db-muted pt-1">{property.name}</div>
          <CellEditor
            property={property}
            value={data.row.cells?.[property.id]}
            error={data.row.formula_errors?.[property.id]}
            readOnly={!editable}
            onChange={(value) => update(property.id, value)}
          />
        </div>
      ))}
      {editable && dates.length > 0 && (
        <section
          className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800"
          aria-label="Google Calendar publishing"
        >
          <div className="font-medium text-sm">Google Calendar</div>
          <p className="db-muted">
            Publish this item to the workspace calendar. Publish again to update
            its event after changing the item.
          </p>
          <div className="db-toolbar">
            <select
              aria-label="Date property to publish"
              value={datePropertyId}
              disabled={publishing}
              onChange={(e) => {
                setDatePropertyId(e.target.value);
                setPublished(null);
              }}
            >
              {dates.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="db-button"
              disabled={
                publishing ||
                !calendar?.connected ||
                !dateStart(data.row.cells?.[datePropertyId])
              }
              onClick={publish}
            >
              {publishing ? "Publishing…" : "Publish to Google Calendar"}
            </button>
            <Link className="db-button" to="/calendar">
              View calendar
            </Link>
            <Link className="db-button" to="/settings">
              Connection settings
            </Link>
          </div>
          {!calendar && !calendarError && (
            <p className="db-muted">Checking calendar connection…</p>
          )}
          {calendar && !calendar.connected && (
            <p className="db-muted">
              {calendar.configured
                ? "Connect Google Calendar in Settings to publish."
                : "Configure and connect Google Calendar in Settings to publish."}
            </p>
          )}
          {calendar?.connected &&
            !dateStart(data.row.cells?.[datePropertyId]) && (
              <p className="db-muted">
                Set a date on this item before publishing.
              </p>
            )}
          {calendarError && (
            <p role="alert" className="db-error">
              {calendarError}
            </p>
          )}
          {published && (
            <p role="status" className="text-sm">
              Event published.{" "}
              {safeLink(published.url) && (
                <a
                  className="underline"
                  href={safeLink(published.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in Google Calendar
                </a>
              )}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
