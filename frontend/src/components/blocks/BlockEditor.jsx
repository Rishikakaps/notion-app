import React, { useState, useCallback, useRef } from 'react';
import {
  DndContext, PointerSensor, KeyboardSensor, useSensor, useSensors,
  DragOverlay, useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable, arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Plus } from 'lucide-react';
import BlockRenderer from './BlockRenderer';
import BlockTypePicker from './BlockTypePicker';
import BlockMenu from './BlockMenu';
import { extractHtml, buildContentForType, colorClasses } from '../../utils/blockContent';
import api from '../../utils/api';

// Right-side droppable zone for each block
const ColumnDropZone = ({ blockId, isActive }) => {
  const { setNodeRef, isOver } = useDroppable({ id: `col::${blockId}` });
  if (!isActive) return null;
  return (
    <div
      ref={setNodeRef}
      className={`absolute right-0 top-0 bottom-0 w-2/5 z-20 flex items-center justify-center transition-all rounded-r
        ${isOver
          ? 'bg-blue-100/60 dark:bg-blue-900/40 border-2 border-blue-400 border-dashed'
          : 'border-2 border-transparent hover:border-blue-200'
        }`}
    >
      {isOver && (
        <div className="flex flex-col items-center gap-1 pointer-events-none">
          <div className="w-0.5 h-8 bg-blue-500 rounded-full" />
          <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold bg-blue-100 dark:bg-blue-900 px-1.5 py-0.5 rounded-full">
            + Column
          </span>
        </div>
      )}
    </div>
  );
};

const SortableBlock = ({
  block, pageId, canEdit, onUpdate, onDelete, onAddAfter,
  index, onSlashCommand, onTableTrigger, isDragging: anyDragging,
  onTurnInto, onColor, onDuplicate, autoFocus,
}) => {
  const {
    attributes, listeners, setNodeRef, transform, transition, isDragging,
  } = useSortable({ id: block.id });
  const [menuOpen, setMenuOpen] = useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.2 : 1,
  };

  const bg = colorClasses(block.color);

  return (
    <div
      ref={setNodeRef}
      id={`block-${block.id}`}
      style={style}
      className={`group relative flex items-start gap-1 py-0.5 rounded ${bg ? `${bg} -mx-2 px-2` : ''}`}
    >
      {canEdit && (
        <div className="relative flex items-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-1">
          <button
            {...attributes} {...listeners}
            onClick={() => setMenuOpen(true)}
            title="Click to open menu, drag to move"
            className="p-0.5 cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 touch-none"
          >
            <GripVertical size={14} />
          </button>
          {menuOpen && (
            <BlockMenu
              block={block}
              pageId={pageId}
              onTurnInto={(type) => onTurnInto(block.id, type)}
              onColor={(color) => onColor(block.id, color)}
              onDuplicate={() => onDuplicate(block.id)}
              onDelete={() => onDelete(block.id)}
              onClose={() => setMenuOpen(false)}
            />
          )}
        </div>
      )}
      <div className="flex-1 min-w-0 relative">
        <BlockRenderer
          block={block}
          pageId={pageId}
          canEdit={canEdit}
          onUpdate={(content) => onUpdate(block.id, content)}
          onDelete={() => onDelete(block.id)}
          onAddAfter={() => onAddAfter(block.id)}
          onSlashCommand={onSlashCommand}
          onTableTrigger={onTableTrigger}
          index={index}
          autoFocus={autoFocus}
        />
        {/* Column drop zone — right side, only visible while dragging */}
        <ColumnDropZone blockId={block.id} isActive={anyDragging} />
      </div>
    </div>
  );
};

// Custom collision detection that checks right-side droppables first
const columnFirstCollision = ({ droppableContainers, pointerCoordinates, active }) => {
  if (!pointerCoordinates) return [];

  // Check column drop zones (right side of blocks)
  const colDroppables = droppableContainers.filter(d => d.id.startsWith('col::'));
  for (const droppable of colDroppables) {
    const rect = droppable.rect.current;
    if (!rect) continue;
    // Column zone = right 1/3 of each block's bounding box
    const zoneLeft = rect.left + rect.width * 0.60;
    if (
      pointerCoordinates.x >= zoneLeft &&
      pointerCoordinates.x <= rect.right &&
      pointerCoordinates.y >= rect.top &&
      pointerCoordinates.y <= rect.bottom
    ) {
      return [{ id: droppable.id }];
    }
  }

  // Fall back to normal block sorting
  const sortDroppables = droppableContainers.filter(d => !d.id.startsWith('col::'));
  let closest = null;
  let minDist = Infinity;
  for (const droppable of sortDroppables) {
    const rect = droppable.rect.current;
    if (!rect) continue;
    const centerY = rect.top + rect.height / 2;
    const dist = Math.abs(pointerCoordinates.y - centerY);
    if (dist < minDist) { minDist = dist; closest = droppable; }
  }
  return closest ? [{ id: closest.id }] : [];
};

const BlockEditor = ({ blocks, setBlocks, pageId, canEdit }) => {
  const [picker, setPicker] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [focusBlockId, setFocusBlockId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = useCallback(({ active }) => setActiveId(active.id), []);

  const handleDragEnd = useCallback(async ({ active, over }) => {
    setActiveId(null);
    if (!over) return;

    // Column drop
    if (over.id.startsWith('col::')) {
      const targetBlockId = over.id.replace('col::', '');
      if (active.id === targetBlockId) return;

      const draggedBlock = blocks.find(b => b.id === active.id);
      const targetBlock = blocks.find(b => b.id === targetBlockId);
      if (!draggedBlock || !targetBlock) return;

      // If target is already a columns block, add as new column
      if (targetBlock.type === 'columns' && targetBlock.content?.columns?.length < 5) {
        const newCol = {
          id: crypto.randomUUID(),
          blocks: [{ ...draggedBlock }],
          width: 1,
        };
        const newContent = { columns: [...targetBlock.content.columns, newCol] };
        const newBlocks = blocks
          .filter(b => b.id !== active.id)
          .map(b => b.id === targetBlockId ? { ...b, content: newContent } : b);
        setBlocks(newBlocks);
        try {
          await api.patch(`/pages/${pageId}/blocks/${targetBlockId}`, { content: newContent });
          await api.delete(`/pages/${pageId}/blocks/${active.id}`);
          await api.put(`/pages/${pageId}/blocks/reorder`, { orderedIds: newBlocks.map(b => b.id) });
        } catch (e) { console.error(e); }
        return;
      }

      // Create new columns block
      const columnsContent = {
        columns: [
          { id: crypto.randomUUID(), blocks: [{ ...targetBlock }], width: 1 },
          { id: crypto.randomUUID(), blocks: [{ ...draggedBlock }], width: 1 },
        ]
      };
      const newBlocks = blocks
        .filter(b => b.id !== active.id)
        .map(b => b.id === targetBlockId
          ? { ...b, type: 'columns', content: columnsContent }
          : b
        );
      setBlocks(newBlocks);
      try {
        await api.patch(`/pages/${pageId}/blocks/${targetBlockId}`, {
          type: 'columns', content: columnsContent,
        });
        await api.delete(`/pages/${pageId}/blocks/${active.id}`);
        await api.put(`/pages/${pageId}/blocks/reorder`, { orderedIds: newBlocks.map(b => b.id) });
      } catch (e) { console.error(e); }
      return;
    }

    // Normal vertical reorder
    if (active.id === over.id) return;
    const oldIndex = blocks.findIndex(b => b.id === active.id);
    const newIndex = blocks.findIndex(b => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const newBlocks = arrayMove(blocks, oldIndex, newIndex);
    setBlocks(newBlocks);
    try {
      await api.put(`/pages/${pageId}/blocks/reorder`, { orderedIds: newBlocks.map(b => b.id) });
    } catch (e) { console.error(e); }
  }, [blocks, pageId, setBlocks]);

  const handleUpdate = useCallback(async (blockId, content) => {
    setBlocks(prev => prev.map(b => b.id === blockId ? { ...b, content } : b));
    try { await api.patch(`/pages/${pageId}/blocks/${blockId}`, { content }); }
    catch (e) { console.error(e); }
  }, [pageId, setBlocks]);

  const handleDelete = useCallback(async (blockId) => {
    setBlocks(prev => prev.filter(b => b.id !== blockId));
    try { await api.delete(`/pages/${pageId}/blocks/${blockId}`); }
    catch (e) { console.error(e); }
  }, [pageId, setBlocks]);

  const handleCreate = useCallback(async (type, afterId = null) => {
    setPicker(null);
    const afterIndex = afterId ? blocks.findIndex(b => b.id === afterId) : blocks.length - 1;
    const position = afterIndex + 1;
    try {
      const res = await api.post(`/pages/${pageId}/blocks`, { type, content: '', position });
      const newBlock = res.data.data;
      setBlocks(prev => { const n = [...prev]; n.splice(position, 0, newBlock); return n; });
      setFocusBlockId(newBlock.id);
      setTimeout(() => setFocusBlockId(null), 150);
    } catch (e) { console.error(e); }
  }, [blocks, pageId, setBlocks]);

  // Turn into — converts a block's type in place, carrying its text over
  // into whatever shape the target type expects.
  const handleTurnInto = useCallback(async (blockId, newType) => {
    const block = blocks.find(b => b.id === blockId);
    if (!block || block.type === newType) return;
    const html = extractHtml(block);
    const newContent = buildContentForType(newType, html);
    setBlocks(prev => prev.map(b => b.id === blockId ? { ...b, type: newType, content: newContent } : b));
    try {
      await api.patch(`/pages/${pageId}/blocks/${blockId}`, { type: newType, content: newContent });
    } catch (e) { console.error(e); }
  }, [blocks, pageId, setBlocks]);

  // Color — background highlight, stored separately from content so every
  // block type can use it without changing its own content shape.
  const handleColor = useCallback(async (blockId, color) => {
    setBlocks(prev => prev.map(b => b.id === blockId ? { ...b, color } : b));
    try {
      await api.patch(`/pages/${pageId}/blocks/${blockId}`, { color });
    } catch (e) { console.error(e); }
  }, [pageId, setBlocks]);

  // Duplicate — clones the block immediately after itself, deep-copying
  // object content so edits to one don't leak into the other.
  const handleDuplicate = useCallback(async (blockId) => {
    const original = blocks.find(b => b.id === blockId);
    if (!original) return;
    const index = blocks.findIndex(b => b.id === blockId);
    const position = index + 1;
    const clonedContent = typeof original.content === 'string'
      ? original.content
      : JSON.parse(JSON.stringify(original.content ?? {}));
    try {
      const res = await api.post(`/pages/${pageId}/blocks`, {
        type: original.type, content: clonedContent, position, color: original.color || null,
      });
      const newBlock = res.data.data;
      setBlocks(prev => { const n = [...prev]; n.splice(position, 0, newBlock); return n; });
    } catch (e) { console.error(e); }
  }, [blocks, pageId, setBlocks]);

  // Converts the block that just received "| --- | --- |" text into a real table block,
  // sized to the detected column count, replacing the typed separator text entirely.
  const handleTableTrigger = useCallback(async (blockId, colCount) => {
    const cols = Math.max(2, Math.min(colCount, 10)); // sane bounds
    const tableContent = {
      hasHeader: true,
      headerRow: { id: crypto.randomUUID(), cells: Array.from({ length: cols }, (_, i) => `Column ${i + 1}`) },
      rows: [
        { id: crypto.randomUUID(), cells: Array(cols).fill('') },
        { id: crypto.randomUUID(), cells: Array(cols).fill('') },
      ],
    };
    setBlocks(prev => prev.map(b => b.id === blockId ? { ...b, type: 'table', content: tableContent } : b));
    try {
      await api.patch(`/pages/${pageId}/blocks/${blockId}`, { type: 'table', content: tableContent });
    } catch (e) { console.error(e); }
  }, [pageId, setBlocks]);

  const activeBlock = blocks.find(b => b.id === activeId);

  return (
    <div className="min-h-[200px]">
      <DndContext
        sensors={sensors}
        collisionDetection={columnFirstCollision}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={blocks.map(b => b.id)} strategy={verticalListSortingStrategy}>
          {blocks.map((block, index) => (
            <SortableBlock
              key={block.id}
              block={block}
              index={index}
              pageId={pageId}
              canEdit={canEdit}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
              onAddAfter={(id) => canEdit && handleCreate('text', id)}
              onSlashCommand={(type) => canEdit && handleCreate(type, block.id)}
              onTableTrigger={(colCount) => canEdit && handleTableTrigger(block.id, colCount)}
              onTurnInto={handleTurnInto}
              onColor={handleColor}
              onDuplicate={handleDuplicate}
              autoFocus={block.id === focusBlockId}
              isDragging={!!activeId}
            />
          ))}
        </SortableContext>

        <DragOverlay dropAnimation={null}>
          {activeBlock ? (
            <div className="bg-white dark:bg-gray-900 shadow-lg rounded px-3 py-1.5 opacity-90 text-sm text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 max-w-xs truncate">
              {typeof activeBlock.content === 'string'
                ? activeBlock.content || activeBlock.type
                : activeBlock.content?.text || activeBlock.type}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {canEdit && (
        <div className="mt-2 relative">
          <button
            onClick={() => setPicker({ afterId: blocks[blocks.length - 1]?.id || null })}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 py-1 px-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <Plus size={13} /> Add block
          </button>
          {picker !== null && (
            <BlockTypePicker
              onCreate={(type) => handleCreate(type, picker.afterId)}
              onClose={() => setPicker(null)}
            />
          )}
        </div>
      )}

      {canEdit && blocks.length > 1 && (
        <p className="text-[10px] text-gray-300 dark:text-gray-700 mt-2 px-2 select-none">
          Drag a block to the right side of another to place side by side
        </p>
      )}
    </div>
  );
};

export default BlockEditor;
