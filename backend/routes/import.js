const express = require('express');
const multer = require('multer');
const AdmZip = require('adm-zip');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

// Images stored here and served statically
const IMAGES_DIR = path.join(__dirname, '..', 'data', 'images');
if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });

// ─── Inline text conversion ───────────────────────────────────────────────────
function inlineToHtml(text) {
  if (!text) return '';
  return text
    // Strip internal .md/.csv links → keep label
    .replace(/\[([^\]]*)\]\([^)]*\.(?:md|csv)[^)]*\)/gi, '$1')
    // Strip Notion UUID-only links (no extension) e.g. [text](abc%20123)
    .replace(/\[([^\]]*)\]\((?!https?:\/\/)[^)]*\)/gi, '$1')
    // External links → <a>
    .replace(/\[([^\]]*)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    // Bold+italic
    .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
    // Bold
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Strikethrough
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    // Notion bullet marker ‣ → nothing
    .replace(/‣/g, '')
    // Math $$ ... $$ → plain text
    .replace(/\$\$([^$]+)\$\$/g, '$1')
    // Strip leftover HTML tags (img, etc.)
    .replace(/<img[^>]*>/gi, '')
    .replace(/<(?!strong|\/strong|em|\/em|code|\/code|s|\/s|a |\/a)[^>]+>/g, '')
    .trim();
}

// ─── Parse markdown lines into blocks ────────────────────────────────────────
function parseLines(lines, imageMap) {
  const blocks = [];
  let i = 0;

  // Detects "| a | b | c |" style rows (must start and end with a pipe, or at minimum contain one)
  const isTableRow = (l) => /^\|.*\|$/.test(l.trim()) || (/\|/.test(l.trim()) && l.trim().split('|').length >= 3);
  const isSeparatorRow = (l) => /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(l.trim());
  const splitRow = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    // Empty line
    if (!trimmed) { i++; continue; }

    // Markdown table: header row + separator row + 0 or more data rows
    if (isTableRow(trimmed) && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const headerCells = splitRow(trimmed);
      i += 2; // skip header + separator
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push({ id: uuidv4(), cells: splitRow(lines[i]) });
        i++;
      }
      if (rows.length === 0) {
        // No data rows — still create a table with one empty row so it isn't blank
        rows.push({ id: uuidv4(), cells: headerCells.map(() => '') });
      }
      blocks.push({
        type: 'table',
        content: {
          hasHeader: true,
          headerRow: { id: uuidv4(), cells: headerCells },
          rows,
        }
      });
      continue;
    }

    // Skip math blocks $$
    if (trimmed === '$$') {
      i++;
      while (i < lines.length && lines[i].trim() !== '$$') i++;
      i++; continue;
    }

    // <aside> block (possibly nested) → callout/toggle
    if (trimmed === '<aside>' || trimmed.match(/^<aside>/)) {
      const calloutLines = [];
      let depth = 1;
      i++;
      while (i < lines.length && depth > 0) {
        const l = lines[i].trim();
        if (l === '<aside>') depth++;
        else if (l === '</aside>') { depth--; if (depth === 0) break; }
        else calloutLines.push(lines[i]);
        i++;
      }
      i++; // skip </aside>

      // Parse inside callout recursively for its content
      const innerBlocks = parseLines(calloutLines, imageMap);
      // First non-empty, non-icon line is the heading
      const heading = innerBlocks.find(b => ['heading1','heading2','heading3','text','bullet'].includes(b.type));
      const title = heading
        ? (typeof heading.content === 'string' ? heading.content : heading.content?.text || '')
        : '';

      if (title) {
        blocks.push({ type: 'toggle', content: { text: title, open: true } });
        // Add child content as sub-blocks (flatten — child blocks not supported yet, add as text)
        innerBlocks.filter(b => b !== heading).forEach(b => {
          const txt = typeof b.content === 'string' ? b.content : (b.content?.text || '');
          if (txt && txt.trim()) blocks.push({ type: 'text', content: txt });
        });
      } else {
        innerBlocks.forEach(b => blocks.push(b));
      }
      continue;
    }

    // Closing tags to skip
    if (['</aside>', '</details>', '<summary>', '</summary>', '</details>'].includes(trimmed)) { i++; continue; }

    // <img> tag → skip (Notion icon inside aside)
    if (trimmed.startsWith('<img ')) { i++; continue; }

    // Headings
    if (raw.startsWith('#### ')) { blocks.push({ type: 'heading3', content: inlineToHtml(raw.slice(5)) }); i++; continue; }
    if (raw.startsWith('### '))  { blocks.push({ type: 'heading3', content: inlineToHtml(raw.slice(4)) }); i++; continue; }
    if (raw.startsWith('## '))   { blocks.push({ type: 'heading2', content: inlineToHtml(raw.slice(3)) }); i++; continue; }
    if (raw.startsWith('# '))    { blocks.push({ type: 'heading1', content: inlineToHtml(raw.slice(2)) }); i++; continue; }

    // Blockquote > text
    if (trimmed.startsWith('> ')) {
      const qtext = inlineToHtml(trimmed.slice(2));
      if (qtext && qtext !== '>' ) blocks.push({ type: 'text', content: `<em>${qtext}</em>` });
      i++; continue;
    }
    if (trimmed === '>') { i++; continue; }

    // Checklist
    if (trimmed.match(/^[-*] \[x\]/i)) {
      blocks.push({ type: 'checklist', content: { text: inlineToHtml(trimmed.replace(/^[-*] \[x\] ?/i, '')), checked: true } });
      i++; continue;
    }
    if (trimmed.match(/^[-*] \[ \]/)) {
      blocks.push({ type: 'checklist', content: { text: inlineToHtml(trimmed.replace(/^[-*] \[ \] ?/, '')), checked: false } });
      i++; continue;
    }

    // Bullet
    if (trimmed.match(/^[-*] /)) {
      const txt = inlineToHtml(trimmed.replace(/^[-*] /, ''));
      if (txt) blocks.push({ type: 'bullet', content: txt });
      i++; continue;
    }

    // Numbered list
    if (trimmed.match(/^\d+\. /)) {
      blocks.push({ type: 'numbered', content: inlineToHtml(trimmed.replace(/^\d+\. /, '')) });
      i++; continue;
    }

    // Divider
    if (trimmed.match(/^[-*_]{3,}$/)) { blocks.push({ type: 'divider', content: '' }); i++; continue; }

    // Code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim() || 'javascript';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', content: { code: codeLines.join('\n'), language: lang } });
      i++; continue;
    }

    // Image — local file
    const localImg = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (localImg) {
      const imgFilename = decodeURIComponent(localImg[2]);
      const savedUrl = imageMap[imgFilename];
      if (savedUrl) blocks.push({ type: 'image', content: { url: savedUrl, caption: localImg[1] || '' } });
      i++; continue;
    }

    // Skip ‣ standalone bullets
    if (trimmed === '‣') { i++; continue; }

    // Skip Notion property lines from row pages (Key: Value format at top)
    // These are database row metadata, not content
    if (trimmed.match(/^[A-Za-z][A-Za-z &\-\/]+:\s/) && blocks.length === 0) { i++; continue; }

    // Plain text
    const txt = inlineToHtml(trimmed);
    if (txt) blocks.push({ type: 'text', content: txt });
    i++;
  }

  return blocks;
}

// ─── Parse full markdown file ─────────────────────────────────────────────────
function parseMarkdown(content, imageMap = {}) {
  const lines = content.split('\n');
  // Find first H1 to use as title, skip it in body
  const h1Index = lines.findIndex(l => l.startsWith('# '));
  const bodyLines = h1Index >= 0 ? lines.slice(h1Index + 1) : lines;
  return parseLines(bodyLines, imageMap);
}

// ─── Parse CSV ────────────────────────────────────────────────────────────────
function parseCSV(content) {
  // Strip BOM
  const cleaned = content.replace(/^\uFEFF/, '');
  const lines = cleaned.split('\n').filter(l => l.trim());
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQuotes = !inQuotes; continue; }
      if (ch === ',' && !inQuotes) { result.push(current.trim()); current = ''; continue; }
      current += ch;
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map(line => {
    const values = parseLine(line);
    const row = {};
    headers.forEach((h, idx) => { row[h] = values[idx] || ''; });
    return row;
  });

  return { headers, rows };
}

// ─── Main import route ────────────────────────────────────────────────────────
router.post('/', authenticateToken, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const ownerId = req.user.id;
  const now = new Date().toISOString();
  const results = { pages: 0, databases: 0, images: 0, errors: [] };

  try {
    let zip;
    try { zip = new AdmZip(req.file.buffer); }
    catch { return res.status(400).json({ error: 'Invalid zip file' }); }

    const entries = zip.getEntries();

    // ── Step 1: Save all images and build filename → URL map ──
    const imageMap = {};
    const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];
    for (const entry of entries) {
      const ext = path.extname(entry.entryName).toLowerCase();
      if (imageExts.includes(ext) && !entry.isDirectory) {
        const basename = path.basename(entry.entryName);
        const safeName = uuidv4() + ext;
        const destPath = path.join(IMAGES_DIR, safeName);
        fs.writeFileSync(destPath, entry.getData());
        // Map both encoded and decoded filename
        imageMap[basename] = `/api/images/${safeName}`;
        imageMap[decodeURIComponent(basename)] = `/api/images/${safeName}`;
        results.images++;
      }
    }

    // ── Step 2: Build row-page directory set ──
    // Notion exports databases as: parent/Name UUID.csv + parent/Name UUID/ (folder of row .md files)
    // Zip has NO directory entries - only files. We detect row-page folders by matching
    // csv filenames to subfolder names (stripping UUIDs from both sides).
    const csvEntries = entries.filter(e => e.entryName.endsWith('.csv') && !e.isDirectory && !e.entryName.includes('_all.csv'));
    const mdEntries = entries.filter(e => e.entryName.endsWith('.md') && !e.isDirectory);

    // Strip all forms of Notion UUID suffixes from a name
    const stripUUID = (s) => s
      .replace(/\s[a-f0-9]{32}$/i, '')
      .replace(/\s[a-f0-9]{4}-[a-f0-9]{4}$/i, '')
      .replace(/\s[a-f0-9]{8,}$/i, '')
      .trim();

    // Build set of row-page folder prefixes (lowercase)
    const rowPagePrefixes = new Set();
    for (const csv of csvEntries) {
      const parts = csv.entryName.split('/');
      const csvDir = parts.slice(0, -1).join('/');
      const csvName = stripUUID(parts[parts.length - 1].replace(/\.csv$/i, '')).toLowerCase();
      
      for (const md of mdEntries) {
        if (!md.entryName.toLowerCase().startsWith(csvDir.toLowerCase() + '/')) continue;
        const remaining = md.entryName.slice(csvDir.length + 1);
        const remainingParts = remaining.split('/');
        if (remainingParts.length < 2) continue; // not in a subfolder
        const folderName = remainingParts[0];
        const folderClean = stripUUID(folderName).toLowerCase();
        if (folderClean === csvName) {
          rowPagePrefixes.add((csvDir + '/' + folderName + '/').toLowerCase());
        }
      }
    }

    const isInRowPageDir = (entryName) => {
      const el = entryName.toLowerCase();
      for (const prefix of rowPagePrefixes) {
        if (el.startsWith(prefix)) return true;
      }
      return false;
    };

    // Detect row pages (have property frontmatter, not real pages)
    // Row pages: files whose content starts with property lines (Key: Value)
    // We'll detect these during import

    // ── Step 3: Import markdown pages ──
    for (const entry of mdEntries) {
      try {
        // Skip if this file is inside a database row-page directory
        if (isInRowPageDir(entry.entryName)) continue;

        const content = entry.getData().toString('utf8');
        const lines = content.split('\n');

        // Extract title from first H1 or filename
        const h1 = lines.find(l => l.startsWith('# '));
        let title = h1 ? h1.slice(2).trim() : path.basename(entry.entryName).replace(/\s[a-f0-9]{32}\.md$/, '').replace(/\.md$/, '');

        // Detect row pages: ALL non-empty body lines are "Key: Value" property format
        const bodyLines = h1 ? lines.slice(lines.indexOf(h1) + 1) : lines;
        const nonEmptyBody = bodyLines.filter(l => l.trim());
        const isPropLine = (l) => {
          const t = l.trim();
          if (!t) return false;
          if (/^[#\-\*\>`|!]/.test(t)) return false;
          if (/^\d+\./.test(t)) return false;
          if (t.startsWith('```')) return false;
          const colonPos = t.indexOf(': ');
          if (colonPos < 1 || colonPos > 80) return false;
          const key = t.slice(0, colonPos);
          if (key.includes('**') || key.includes('[') || key.includes('\n')) return false;
          return true;
        };
        const isRowPage = nonEmptyBody.length > 0 && nonEmptyBody.every(l => isPropLine(l));
        const hasRealContent = nonEmptyBody.some(l => !isPropLine(l) && l.trim().length > 1);

        // Skip database row pages (they're already imported via CSV)
        if (isRowPage) continue;
        // Skip empty untitled pages
        if (!hasRealContent && title === 'Untitled') continue;

        const pageId = uuidv4();
        db.prepare(`
          INSERT INTO pages (id, title, type, icon, parent_id, owner_id, sharing, created_at, updated_at)
          VALUES (?, ?, 'page', '📄', NULL, ?, 'private', ?, ?)
        `).run(pageId, title.slice(0, 200), ownerId, now, now);

        const blocks = parseMarkdown(content, imageMap);
        const insertBlock = db.prepare(`
          INSERT INTO blocks (id, page_id, type, content, position, parent_block_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
        `);
        blocks.forEach((block, index) => {
          insertBlock.run(uuidv4(), pageId, block.type, JSON.stringify(block.content), index, now, now);
        });

        results.pages++;
      } catch (e) {
        results.errors.push(`${path.basename(entry.entryName)}: ${e.message}`);
      }
    }

    // ── Step 4: Import CSV databases ──
    for (const entry of csvEntries) {
      try {
        // Skip _all.csv files (Notion exports both filtered and _all versions)
        if (entry.entryName.includes('_all.csv')) continue;

        const content = entry.getData().toString('utf8');
        const { headers, rows } = parseCSV(content);
        if (headers.length === 0) continue;

        const title = path.basename(entry.entryName).replace(/\s[a-f0-9]{32}\.csv$/, '').replace(/\.csv$/, '');
        const dbId = uuidv4();

        db.prepare(`
          INSERT INTO pages (id, title, type, icon, parent_id, owner_id, sharing, created_at, updated_at)
          VALUES (?, ?, 'database', '🗄️', NULL, ?, 'private', ?, ?)
        `).run(dbId, title.slice(0, 200), ownerId, now, now);

        // Create properties from CSV headers
        const propIds = {};
        const propTypes = {};
        headers.forEach((header, index) => {
          const propId = uuidv4();
          propIds[header] = propId;

          // Inspect this column's actual values (not just the header name) to detect checkboxes.
          // Notion habit-tracker style exports use "Yes"/"No" text values rather than true booleans.
          const columnValues = rows.map(r => String(r[header] ?? '').trim().toLowerCase()).filter(v => v !== '');
          const uniqueValues = new Set(columnValues);
          const looksLikeCheckbox = uniqueValues.size > 0 && uniqueValues.size <= 2 &&
            [...uniqueValues].every(v => ['yes', 'no', 'true', 'false', 'checked', 'unchecked', '✓', '✗', '☑', '☐'].includes(v));

          let type = 'text';
          const h = header.toLowerCase();
          if (looksLikeCheckbox) type = 'checkbox';
          else if (h.includes('date') || h.includes('time')) type = 'date';
          else if (h.includes('done') || h.includes('complete')) type = 'checkbox';
          else if (h.includes('status') || h.includes('type') || h.includes('priority')) type = 'select';
          else if (h.includes('number') || h.includes('count') || h.includes('score') || h.includes('credits')) type = 'number';

          propTypes[header] = type;

          db.prepare(`
            INSERT INTO db_properties (id, database_id, name, type, config, position)
            VALUES (?, ?, ?, ?, '{}', ?)
          `).run(propId, dbId, header, type, index);
        });

        // Create rows
        for (const row of rows) {
          const rowPageId = uuidv4();
          const rowTitle = row[headers[0]] || 'Untitled';

          db.prepare(`
            INSERT INTO pages (id, title, type, icon, parent_id, owner_id, sharing, created_at, updated_at)
            VALUES (?, ?, 'page', '📄', ?, ?, 'private', ?, ?)
          `).run(rowPageId, rowTitle.slice(0, 200), dbId, ownerId, now, now);

          const cells = {};
          headers.forEach(h => {
            let val = row[h] || '';
            if (propTypes[h] === 'checkbox') {
              const normalized = String(val).trim().toLowerCase();
              val = ['yes', 'true', 'checked', '✓', '☑'].includes(normalized) ? 'true' : 'false';
            }
            cells[propIds[h]] = val;
          });

          db.prepare(`
            INSERT INTO db_rows (id, database_id, page_id, cells, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(uuidv4(), dbId, rowPageId, JSON.stringify(cells), now, now);
        }

        results.databases++;
      } catch (e) {
        results.errors.push(`${path.basename(entry.entryName)}: ${e.message}`);
      }
    }

    res.json({ data: results });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
