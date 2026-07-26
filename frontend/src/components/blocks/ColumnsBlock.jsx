import React, { useState, useRef, useCallback } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import RichTextEditor from './RichTextEditor';
import BlockTypePicker from './BlockTypePicker';

// Import all block types to render inside columns
import Heading1Block from './Heading1Block';
import Heading2Block from './Heading2Block';
import Heading3Block from './Heading3Block';
import ChecklistBlock from './ChecklistBlock';
import BulletBlock from './BulletBlock';
import NumberedBlock from './NumberedBlock';
import CodeBlock from './CodeBlock';
import ImageBlock from './ImageBlock';
import DividerBlock from './DividerBlock';
import ToggleBlock from './ToggleBlock';
import EmbedBlock from './EmbedBlock';

const renderColumnBlock = (block, handlers) => {
  const props = { block, ...handlers };
  switch (block.type) {
    case 'heading1':  return <Heading1Block key={block.id} {...props} />;
    case 'heading2':  return <Heading2Block key={block.id} {...props} />;
    case 'heading3':  return <Heading3Block key={block.id} {...props} />;
    case 'checklist': return <ChecklistBlock key={block.id} {...props} />;
    case 'bullet':    return <BulletBlock key={block.id} {...props} />;
    case 'numbered':  return <NumberedBlock key={block.id} {...props} />;
    case 'code':      return <CodeBlock key={block.id} {...props} />;
    case 'image':     return <ImageBlock key={block.id} {...props} />;
    case 'divider':   return <DividerBlock key={block.id} {...props} />;
    case 'toggle':    return <ToggleBlock key={block.id} {...props} />;
    case 'embed':     return <EmbedBlock key={block.id} {...props} />;
    default: return (
      <RichTextEditor
        key={block.id}
        content={typeof block.content === 'string' ? block.content : block.content?.text || ''}
        placeholder="Type / for commands..."
        onUpdate={handlers.onUpdate}
        onEnter={handlers.onAddAfter}
        onDelete={handlers.onDelete}
        onSlashCommand={handlers.onSlashCommand}
        canEdit={handlers.canEdit}
        editorClass="text-gray-700 dark:text-gray-300 leading-relaxed outline-none min-h-[1.5rem]"
      />
    );
  }
};

// Resize handle between columns
const ResizeHandle = ({ onResize }) => {
  const dragging = useRef(false);
  const startX = useRef(0);

  const onMouseDown = (e) => {
    dragging.current = true;
    startX.current = e.clientX;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (e) => {
      if (!dragging.current) return;
      onResize(e.clientX - startX.current);
      startX.current = e.clientX;
    };
    const onMouseUp = () => {
      dragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  return (
    <div
      onMouseDown={onMouseDown}
      className="w-1 mx-0.5 self-stretch cursor-col-resize group/resize flex items-center justify-center shrink-0"
    >
      <div className="w-0.5 h-full rounded-full bg-transparent group-hover/resize:bg-blue-300 dark:group-hover/resize:bg-blue-600 transition-colors" />
    </div>
  );
};

// Single column component
const Column = ({ column, colIndex, onUpdate, onDelete, canEdit, showDelete, onSlashCommand }) => {
  const [picker, setPicker] = useState(null);

  const updateBlock = useCallback((blockId, content) => {
    const updated = column.blocks.map(b => b.id === blockId ? { ...b, content } : b);
    onUpdate({ ...column, blocks: updated });
  }, [column, onUpdate]);

  const deleteBlock = useCallback((blockId) => {
    const updated = column.blocks.filter(b => b.id !== blockId);
    onUpdate({ ...column, blocks: updated });
  }, [column, onUpdate]);

  const addBlock = useCallback((type, afterId = null) => {
    setPicker(null);
    const newBlock = { id: crypto.randomUUID(), type, content: '' };
    const afterIndex = afterId ? column.blocks.findIndex(b => b.id === afterId) : column.blocks.length - 1;
    const updated = [...column.blocks];
    updated.splice(afterIndex + 1, 0, newBlock);
    onUpdate({ ...column, blocks: updated });
  }, [column, onUpdate]);

  return (
    <div
      className="group/col relative flex flex-col min-w-0 self-start"
      style={{ flex: column.width || 1 }}
    >
      {/* Delete button */}
      {canEdit && showDelete && (
        <button
          onClick={onDelete}
          className="absolute -top-5 right-0 opacity-0 group-hover/col:opacity-100 transition-opacity text-gray-300 hover:text-red-400 z-10"
        >
          <Trash2 size={11} />
        </button>
      )}

      {/* Block stack */}
      <div className="min-h-[2rem] px-2 py-1 space-y-0.5">
        {column.blocks.map((block, i) => (
          <div key={block.id} className="relative">
            {renderColumnBlock(block, {
              canEdit,
              onUpdate: (c) => updateBlock(block.id, c),
              onDelete: () => deleteBlock(block.id),
              onAddAfter: () => canEdit && setPicker({ afterId: block.id }),
              onSlashCommand: (type) => addBlock(type, block.id),
              index: i,
            })}
          </div>
        ))}

        {column.blocks.length === 0 && (
          <div
            onClick={() => canEdit && addBlock('text', null)}
            className="min-h-[2rem] cursor-text text-xs text-gray-300 dark:text-gray-600 italic flex items-center"
          >
            {canEdit ? 'Click to add content' : ''}
          </div>
        )}
      </div>

      {/* Add block button */}
      {canEdit && (
        <div className="relative px-2 pb-1">
          <button
            onClick={() => setPicker({ afterId: column.blocks[column.blocks.length - 1]?.id || null })}
            className="flex items-center gap-1 text-xs text-gray-300 hover:text-blue-400 transition-colors opacity-0 group-hover/col:opacity-100 py-0.5"
          >
            <Plus size={11} /> Add
          </button>
          {picker && (
            <div className="absolute left-0 z-50">
              <BlockTypePicker
                onCreate={(type) => addBlock(type, picker.afterId)}
                onClose={() => setPicker(null)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Main ColumnsBlock — column_list equivalent
const ColumnsBlock = ({ block, onUpdate, onDelete, canEdit }) => {
  const containerRef = useRef(null);

  // Initialize with default 2 equal columns if needed
  const content = (
    block.content &&
    typeof block.content === 'object' &&
    Array.isArray(block.content.columns) &&
    block.content.columns.length >= 2
  ) ? block.content : {
    columns: [
      { id: crypto.randomUUID(), blocks: [], width: 1 },
      { id: crypto.randomUUID(), blocks: [], width: 1 },
    ]
  };

  const updateColumn = useCallback((colId, updated) => {
    onUpdate({ columns: content.columns.map(c => c.id === colId ? updated : c) });
  }, [content, onUpdate]);

  const deleteColumn = useCallback((colId) => {
    if (content.columns.length <= 2) return;
    onUpdate({ columns: content.columns.filter(c => c.id !== colId) });
  }, [content, onUpdate]);

  const addColumn = useCallback(() => {
    if (content.columns.length >= 5) return;
    onUpdate({
      columns: [...content.columns, { id: crypto.randomUUID(), blocks: [], width: 1 }]
    });
  }, [content, onUpdate]);

  const handleResize = useCallback((colIndex, delta) => {
    if (!containerRef.current) return;
    const containerWidth = containerRef.current.offsetWidth;
    const deltaProp = delta / containerWidth;
    const cols = [...content.columns];
    cols[colIndex] = { ...cols[colIndex], width: Math.max(0.15, (cols[colIndex].width || 1) + deltaProp) };
    cols[colIndex + 1] = { ...cols[colIndex + 1], width: Math.max(0.15, (cols[colIndex + 1].width || 1) - deltaProp) };
    onUpdate({ columns: cols });
  }, [content, onUpdate]);

  return (
    <div className="group/collist my-1 relative" ref={containerRef}>
      <div className="flex w-full rounded-sm items-start">
        {content.columns.map((col, i) => (
          <React.Fragment key={col.id}>
            <Column
              column={col}
              colIndex={i}
              onUpdate={(updated) => updateColumn(col.id, updated)}
              onDelete={() => deleteColumn(col.id)}
              canEdit={canEdit}
              showDelete={content.columns.length > 2}
            />
            {/* Resize handle between columns */}
            {canEdit && i < content.columns.length - 1 && (
              <ResizeHandle onResize={(delta) => handleResize(i, delta)} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Add column button */}
      {canEdit && content.columns.length < 5 && (
        <button
          onClick={addColumn}
          className="absolute -right-6 top-1/2 -translate-y-1/2 opacity-0 group-hover/collist:opacity-100 transition-opacity w-5 h-5 flex items-center justify-center text-gray-400 hover:text-blue-500 bg-white dark:bg-gray-900 rounded-full border border-gray-200 dark:border-gray-700 shadow-sm"
        >
          <Plus size={11} />
        </button>
      )}
    </div>
  );
};

export default ColumnsBlock;
