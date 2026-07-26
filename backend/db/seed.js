const bcrypt = require('bcryptjs');

function generateDeterministicUUID(username) {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hex = Math.abs(hash).toString(16).padStart(32, '0').substring(0, 32);
  return `${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}`;
}

function runSeed(db) {
  const user1Name = process.env.USER1_NAME || 'admin';
  const user1Pass = process.env.USER1_PASS || 'changeme1';
  const user2Name = process.env.USER2_NAME || 'partner';
  const user2Pass = process.env.USER2_PASS || 'changeme2';

  const user1Id = generateDeterministicUUID(user1Name);
  const user2Id = generateDeterministicUUID(user2Name);

  const user1Hash = bcrypt.hashSync(user1Pass, 10);
  const user2Hash = bcrypt.hashSync(user2Pass, 10);

  const insert = db.prepare(`
    INSERT OR IGNORE INTO users (id, username, password_hash)
    VALUES (?, ?, ?)
  `);

  insert.run(user1Id, user1Name, user1Hash);
  insert.run(user2Id, user2Name, user2Hash);
}

module.exports = { runSeed };
