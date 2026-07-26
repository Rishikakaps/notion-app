import React from 'react';
import TextBlock from './TextBlock';
import Heading1Block from './Heading1Block';
import Heading2Block from './Heading2Block';
import Heading3Block from './Heading3Block';
import ChecklistBlock from './ChecklistBlock';
import ToggleBlock from './ToggleBlock';
import BulletBlock from './BulletBlock';
import NumberedBlock from './NumberedBlock';
import ImageBlock from './ImageBlock';
import CodeBlock from './CodeBlock';
import DividerBlock from './DividerBlock';
import EmbedBlock from './EmbedBlock';
import SubPageBlock from './SubPageBlock';
import ColumnsBlock from './ColumnsBlock';
import InlineDatabaseBlock from './InlineDatabaseBlock';
import TableBlock from './TableBlock';

const MAP = {
  text: TextBlock, heading1: Heading1Block, heading2: Heading2Block, heading3: Heading3Block,
  checklist: ChecklistBlock, toggle: ToggleBlock, bullet: BulletBlock, numbered: NumberedBlock,
  image: ImageBlock, code: CodeBlock, divider: DividerBlock, embed: EmbedBlock,
  subpage: SubPageBlock, columns: ColumnsBlock, inline_database: InlineDatabaseBlock,
  table: TableBlock,
};

const BlockRenderer = ({ block, onUpdate, onDelete, onAddAfter, canEdit, index, pageId, onSlashCommand, onTableTrigger, autoFocus }) => {
  const Component = MAP[block.type];
  if (!Component) return <div className="text-xs text-red-400">Unknown block: {block.type}</div>;
  return (
    <Component
      block={block}
      onUpdate={onUpdate}
      onDelete={onDelete}
      onAddAfter={onAddAfter}
      onSlashCommand={onSlashCommand}
      onTableTrigger={onTableTrigger}
      canEdit={canEdit}
      index={index}
      pageId={pageId}
      autoFocus={autoFocus}
    />
  );
};

export default BlockRenderer;
