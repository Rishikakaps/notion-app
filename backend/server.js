require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { restoreBackup, scheduleBackup } = require('./backup');

const app = express();
const PORT = process.env.PORT || 3001;

async function startServer() {
  // IMPORTANT: restore any existing backup from GitHub BEFORE anything opens
  // the SQLite file — several route files open their own DB connection as
  // soon as they're required, so this has to happen first.
  await restoreBackup();

  fs.mkdirSync(path.join(__dirname, 'data', 'images'), { recursive: true });

  const Database = require('better-sqlite3');
  const { runSchema } = require('./db/schema');
  const { runSeed } = require('./db/seed');

  // Connect to SQLite database
  const db = new Database(path.join(__dirname, 'data', 'notion.db'));

  // Apply WAL pragmas
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');

  // Run schema migration
  runSchema(db);

  // Run user seed
  runSeed(db);

  // Middleware
  app.use(cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      // and any localhost or local network origin
      if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1') || origin.match(/^http:\/\/192\.168\.|^http:\/\/10\.|^http:\/\/172\./)) {
        callback(null, true);
      } else {
        callback(null, true); // Allow all for self-hosted local use
      }
    },
    credentials: true
  }));
  app.use(express.json({ limit: '100mb' }));
  app.use(express.urlencoded({ extended: true, limit: '100mb' }));

  // Serve uploaded images statically
  app.use('/api/images', express.static(path.join(__dirname, 'data', 'images')));

  // Import routes (these open their own DB connections on require, so they
  // must come after restoreBackup() has finished)
  const authRoutes = require('./routes/auth');
  const pagesRoutes = require('./routes/pages');
  const blocksRoutes = require('./routes/blocks');
  const databasesRoutes = require('./routes/databases');
  const permissionsRoutes = require('./routes/permissions');
  const commentsRoutes = require('./routes/comments');
  const aiRoutes = require('./routes/ai');
  const publicRoutes = require('./routes/public');
  const importRoutes = require('./routes/import');
  const uploadRoutes = require('./routes/upload');
  const { router: versionsRoutes } = require('./routes/versions');
  const sidebarRoutes = require('./routes/sidebar');
  const searchRoutes = require('./routes/search');

  // Mount routes under /api
  app.use('/api/auth', authRoutes);
  app.use('/api/pages', pagesRoutes);
  app.use('/api/pages', blocksRoutes);
  app.use('/api/pages', commentsRoutes);
  app.use('/api/databases', databasesRoutes);
  app.use('/api/permissions', permissionsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/import', importRoutes);
  app.use('/api/upload', uploadRoutes);
  app.use('/api/versions', versionsRoutes);
  app.use('/api/sidebar', sidebarRoutes);
  app.use('/api/search', searchRoutes);

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Start server
  app.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
    // Kick off periodic backups now that we're serving traffic
    scheduleBackup();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

module.exports = app;
