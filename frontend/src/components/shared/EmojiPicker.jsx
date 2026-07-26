import React, { useState, useEffect, useRef } from 'react';

const EMOJI_CATEGORIES = {
  'Smileys': ['😀','😂','😍','🥰','😎','🤔','😴','🥳','😭','😱','🤩','🥺','😇','🤗','😤','😏'],
  'Nature': ['🌸','🌺','🌻','🌹','🍀','🌿','🍃','🌲','🌊','🔥','⭐','🌈','❄️','🌙','☀️','🌸'],
  'Food': ['🍕','🍔','🍣','🍜','🍦','🎂','🍎','🍊','🍋','🍇','🍓','🥑','🍺','☕','🧃','🍵'],
  'Activities': ['⚽','🏀','🎮','🎯','🏆','🎸','🎨','📚','✈️','🚀','🎭','🎪','🏋️','🤸','🎲','🎰'],
  'Objects': ['💡','🔑','📱','💻','📷','🎁','📌','📎','🔧','💎','📝','🗂️','📊','🗓️','⏰','🔔'],
  'Symbols': ['❤️','💙','💚','💛','💜','🖤','💯','✅','⚡','🔴','🟢','🔵','⚪','🟡','🟣','⭕'],
};

const EmojiPicker = ({ current, onSelect, onClose }) => {
  const [category, setCategory] = useState('Smileys');
  const [search, setSearch] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const allEmojis = Object.values(EMOJI_CATEGORIES).flat();
  const displayed = search
    ? allEmojis.filter(e => e.includes(search))
    : EMOJI_CATEGORIES[category];

  return (
    <div ref={ref}
      className="absolute z-50 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-2xl w-72 overflow-hidden">
      {/* Search */}
      <div className="p-2 border-b border-gray-100 dark:border-gray-800">
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search emoji..."
          className="w-full text-sm bg-gray-50 dark:bg-gray-800 rounded px-2 py-1 outline-none text-gray-700 dark:text-gray-300 placeholder-gray-400" />
      </div>

      {/* Categories */}
      {!search && (
        <div className="flex gap-1 px-2 py-1.5 border-b border-gray-100 dark:border-gray-800 overflow-x-auto">
          {Object.keys(EMOJI_CATEGORIES).map(cat => (
            <button key={cat} onClick={() => setCategory(cat)}
              className={`text-xs px-2 py-0.5 rounded whitespace-nowrap transition-colors
                ${category === cat ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Emoji grid */}
      <div className="grid grid-cols-8 gap-0.5 p-2 max-h-48 overflow-y-auto">
        {displayed.map((emoji, i) => (
          <button key={i} onClick={() => { onSelect(emoji); onClose(); }}
            className={`text-xl p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors
              ${emoji === current ? 'bg-blue-50 dark:bg-blue-900/30 ring-1 ring-blue-400' : ''}`}>
            {emoji}
          </button>
        ))}
      </div>

      {/* Remove icon option */}
      <div className="px-2 pb-2">
        <button onClick={() => { onSelect(''); onClose(); }}
          className="w-full text-xs text-gray-400 hover:text-red-400 py-1 rounded hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
          Remove icon
        </button>
      </div>
    </div>
  );
};

export default EmojiPicker;
