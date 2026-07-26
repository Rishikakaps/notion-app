import React, { useState, useEffect, useRef } from 'react';
import { Copy, Check } from 'lucide-react';

const LANGS = ['javascript','typescript','python','html','css','json','bash','sql','rust','go'];

const CodeBlock = ({ block, onUpdate, onDelete, canEdit, autoFocus }) => {
  const init = typeof block.content === 'object' && block.content !== null
    ? block.content : { code: block.content ?? '', language: 'javascript' };
  const [val, setVal] = useState(init);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    const c = typeof block.content === 'object' && block.content !== null
      ? block.content : { code: block.content ?? '', language: 'javascript' };
    setVal(c);
  }, [block.content]);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (next) => onUpdate(next);
  const copy = () => { navigator.clipboard.writeText(val.code); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  return (
    <div className="my-2 rounded-lg bg-gray-900 dark:bg-gray-950 border border-gray-700 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 bg-gray-800 dark:bg-gray-900">
        {canEdit ? (
          <select value={val.language} onChange={e => { const next = { ...val, language: e.target.value }; setVal(next); save(next); }}
            className="text-xs bg-transparent text-gray-300 outline-none cursor-pointer">
            {LANGS.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        ) : (
          <span className="text-xs text-gray-400">{val.language}</span>
        )}
        <button onClick={copy} className="text-gray-400 hover:text-gray-200">
          {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
        </button>
      </div>
      {canEdit ? (
        <textarea ref={textareaRef} value={val.code}
          onChange={e => setVal(v => ({ ...v, code: e.target.value }))}
          onBlur={() => save(val)}
          placeholder="// code here..."
          className="w-full bg-transparent text-green-300 dark:text-green-400 font-mono text-sm p-3 outline-none resize-none min-h-[80px]"
          rows={Math.max(3, (val.code.match(/\n/g) || []).length + 1)}
        />
      ) : (
        <pre className="text-green-300 dark:text-green-400 font-mono text-sm p-3 overflow-x-auto whitespace-pre-wrap">{val.code}</pre>
      )}
    </div>
  );
};
export default CodeBlock;
