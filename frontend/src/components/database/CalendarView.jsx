import React, { useState } from 'react';

// Shared calendar view — used by the full DatabaseView page and InlineDatabaseBlock alike.
const CalendarView = ({ rows, properties, onRowClick, compact = false }) => {
  const dateProp = properties.find(p => p.type === 'date');
  const nameProp = properties[0];
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: firstDay + daysInMonth }, (_, i) => i < firstDay ? null : i - firstDay + 1);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  const rowsByDay = {};
  if (dateProp) {
    rows.forEach(row => {
      const d = row.cells?.[dateProp.id];
      if (d) {
        const dt = new Date(d);
        if (dt.getFullYear() === year && dt.getMonth() === month) {
          const day = dt.getDate();
          rowsByDay[day] = rowsByDay[day] || [];
          rowsByDay[day].push(row);
        }
      }
    });
  }

  return (
    <div>
      {!dateProp && <div className="text-gray-400 text-sm mb-3 p-2 bg-yellow-50 dark:bg-yellow-900/20 rounded">Add a Date property to use Calendar view.</div>}
      <div className="flex items-center gap-3 mb-3">
        <button onClick={() => { if (month === 0) { setMonth(11); setYear(y => y-1); } else setMonth(m => m-1); }}
          className="px-2 py-1 text-xs rounded bg-gray-100 dark:bg-gray-800 hover:bg-gray-200">←</button>
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{months[month]} {year}</span>
        <button onClick={() => { if (month === 11) { setMonth(0); setYear(y => y+1); } else setMonth(m => m+1); }}
          className="px-2 py-1 text-xs rounded bg-gray-100 dark:bg-gray-800 hover:bg-gray-200">→</button>
      </div>
      <div className="grid grid-cols-7 gap-px bg-gray-200 dark:bg-gray-700 rounded overflow-hidden text-xs">
        {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
          <div key={d} className="bg-gray-50 dark:bg-gray-900 text-center py-1 text-gray-400 font-medium">{d}</div>
        ))}
        {cells.map((day, i) => (
          <div key={i} className={`bg-white dark:bg-gray-900 ${compact ? 'min-h-[44px]' : 'min-h-[70px]'} p-1`}>
            {day && <>
              <div className={`text-right text-xs mb-1 ${day === now.getDate() && month === now.getMonth() && year === now.getFullYear() ? 'text-blue-500 font-bold' : 'text-gray-400'}`}>{day}</div>
              {(rowsByDay[day] || []).slice(0, compact ? 1 : undefined).map(row => (
                <div key={row.id} onClick={() => onRowClick?.(row.id)}
                  className="text-xs bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded px-1 py-0.5 mb-0.5 truncate cursor-pointer">
                  {row.cells?.[nameProp?.id] || 'Untitled'}
                </div>
              ))}
            </>}
          </div>
        ))}
      </div>
    </div>
  );
};

export default CalendarView;
