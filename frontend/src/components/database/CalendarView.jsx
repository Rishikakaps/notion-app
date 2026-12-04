import React, { useState, useMemo } from "react";
import {
  dateStart,
  dateEnd,
  parseDay,
  localDate,
  rowTitle,
} from "../../utils/databaseValues";
import { calendarOccurrences } from "../../utils/calendarRecurrence";
export default function CalendarView({
  rows,
  properties,
  onRowClick,
  onNewRow,
  onCellChange,
  onCellsChange,
  readOnly = false,
  config = {},
}) {
  const [anchor, setAnchor] = useState(new Date());
  const [mode, setMode] = useState("month");
  const date =
    properties.find((p) => p.id === config.dateProperty) ||
    properties.find((p) => p.type === "date");
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  if (mode === "week") {
    first.setTime(anchor.getTime());
    first.setDate(first.getDate() - first.getDay());
  } else first.setDate(first.getDate() - first.getDay());
  const count = mode === "week" ? 7 : 42;
  const days = Array.from({ length: count }, (_, i) => {
    const d = new Date(first);
    d.setDate(d.getDate() + i);
    return d;
  });
  const navigate = (dir) => {
    const d = new Date(anchor);
    if (mode === "week") d.setDate(d.getDate() + 7 * dir);
    else d.setMonth(d.getMonth() + dir);
    setAnchor(d);
  };
  const endProperty = properties.find((p) => p.id === config.endDateProperty);
  const endFor = (row) =>
    endProperty
      ? dateStart(row.cells?.[endProperty.id])
      : dateEnd(row.cells?.[date?.id]);
  const entries=useMemo(()=>{
    const visible = new Map(days.map((day)=>[localDate(day),[]]));
    const start=localDate(days[0]), end=localDate(days.at(-1));
    for(const row of rows){
      const rule=row.cells?.[config.recurrenceProperty];
      const periods=calendarOccurrences(dateStart(row.cells?.[date?.id]),endFor(row),rule,start,end);
      for(const period of periods) for(const [key,list] of visible)
        if(period.start<=key && key<=period.end) list.push({row,period});
    }
    return visible;
  },[rows,config.recurrenceProperty,date?.id,endProperty?.id,localDate(days[0]),localDate(days.at(-1))]);
  const drop = async (e, day) => {
    e.preventDefault();
    if (readOnly || !date) return;
    const row = rows.find((r) => r.id === e.dataTransfer.getData("text/row"));
    if (!row) return;
    const old = row.cells?.[date.id];
    const start = parseDay(old);
    const end = parseDay(endFor(row));
    const duration = start && end ? end.getTime() - start.getTime() : 0;
    const target = localDate(day);
    const next =
      typeof old === "object" && old
        ? {
            ...old,
            start:
              target +
              (old.includeTime && old.start?.includes("T")
                ? "T" + old.start.split("T")[1]
                : ""),
            end: old.end
              ? localDate(new Date(day.getTime() + duration)) +
                (old.includeTime && old.end?.includes("T")
                  ? "T" + old.end.split("T")[1]
                  : "")
              : null,
          }
        : target;
    try {
      if (endProperty && end && onCellsChange) {
        const oldEnd = row.cells?.[endProperty.id];
        const shifted = localDate(new Date(day.getTime() + duration));
        await onCellsChange(row.id, {
          [date.id]: next,
          [endProperty.id]:
            typeof oldEnd === "object" && oldEnd
              ? {
                  ...oldEnd,
                  start:
                    shifted +
                    (oldEnd.includeTime && oldEnd.start?.includes("T")
                      ? "T" + oldEnd.start.split("T")[1]
                      : ""),
                }
              : shifted,
        });
      } else await onCellChange(row.id, date.id, next);
    } catch {}
  };
  if (!date)
    return (
      <p className="db-empty">
        Add a Date property, then select it in View settings.
      </p>
    );
  return (
    <div>
      <div className="db-toolbar">
        <button className="db-button" onClick={() => navigate(-1)}>
          ←
        </button>
        <strong>
          {anchor.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          })}
        </strong>
        <button className="db-button" onClick={() => navigate(1)}>
          →
        </button>
        <button className="db-button" onClick={() => setAnchor(new Date())}>
          Today
        </button>
        <select
          aria-label="Calendar time range"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="month">Month</option>
          <option value="week">Week</option>
        </select>
        <span className="db-muted">{date.name}</span>
      </div>
      <div className="db-calendar-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="db-day" style={{ minHeight: 30 }}>
            {d}
          </div>
        ))}
        {days.map((day) => {
          const key = localDate(day);
          return (
            <div
              key={key}
              className="db-day"
              style={{
                opacity:
                  mode === "month" && day.getMonth() !== anchor.getMonth()
                    ? 0.5
                    : 1,
              }}
              onDragOver={(e) => {
                if (!readOnly) e.preventDefault();
              }}
              onDrop={(e) => drop(e, day)}
            >
              <div className="flex justify-between">
                <span>{day.getDate()}</span>
                {!readOnly && onNewRow && (
                  <button
                    aria-label={`New item on ${key}`}
                    onClick={() => onNewRow({ [date.id]: key })}
                  >
                    +
                  </button>
                )}
              </div>
              {entries.get(key).map(({row,period}) => (
                  <button
                    key={row.id + ":" + period.index}
                    className="db-calendar-event"
                    draggable={!period.index && !readOnly && row.access?.canEdit !== false}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/row", row.id)
                    }
                    onClick={() => onRowClick(row)}
                    title={rowTitle(row, properties)}
                  >
                    {!!period.index && <span aria-label="Recurring occurrence">↻ </span>}{rowTitle(row, properties)}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
      {rows.some((r) => !dateStart(r.cells?.[date.id])) && (
        <div className="py-3">
          <p className="db-muted">No date</p>
          {rows
            .filter((r) => !dateStart(r.cells?.[date.id]))
            .map((r) => (
              <button
                key={r.id}
                className="db-chip mr-1"
                draggable={!readOnly && r.access?.canEdit !== false}
                onDragStart={(e) => e.dataTransfer.setData("text/row", r.id)}
                onClick={() => onRowClick(r)}
              >
                {rowTitle(r, properties)}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
