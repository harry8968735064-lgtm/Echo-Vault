import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const envFile = resolve(root, 'backend', '.env');
if (existsSync(envFile) && process.loadEnvFile) process.loadEnvFile(envFile);
const databasePath = resolve(root, process.env.DATABASE_PATH || 'database/digital-time-capsule.sqlite');
const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DATABASE || 'echovault';

if (!uri) {
  throw new Error('MONGODB_URI is required. Set it in backend/.env or the environment before running the migration.');
}
if (!existsSync(databasePath)) {
  throw new Error(`SQLite database was not found: ${databasePath}`);
}

const tables = [
  'users',
  'capsules',
  'memories',
  'media_assets',
  'conversations',
  'chat_messages',
  'notifications',
  'email_deliveries',
  'revoked_tokens',
  'admin_audit_log',
];

const db = new DatabaseSync(databasePath, { readOnly: true });
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });

try {
  await client.connect();
  await client.db(databaseName).command({ ping: 1 });
  const mongoDb = client.db(databaseName);

  for (const table of tables) {
    const collection = mongoDb.collection(table);
    const rows = db.prepare(`SELECT * FROM ${table}`).all();
    if (rows.length) {
      const operations = rows.map((row) => ({
        replaceOne: {
          filter: { _id: String(row.id ?? row.jti) },
          replacement: { _id: String(row.id ?? row.jti), ...row },
          upsert: true,
        },
      }));
      for (let index = 0; index < operations.length; index += 500) {
        await collection.bulkWrite(operations.slice(index, index + 500), { ordered: false });
      }
    }
    console.log(`${table}: ${rows.length} document(s) imported`);
  }

  await mongoDb.collection('users').createIndex({ email: 1 }, { unique: true, name: 'email_unique' });
  await mongoDb.collection('capsules').createIndex({ owner_id: 1, unlock_at: 1 }, { name: 'owner_unlock' });
  await mongoDb.collection('memories').createIndex({ capsule_id: 1, created_at: 1 }, { name: 'capsule_created' });
  await mongoDb.collection('media_assets').createIndex({ memory_id: 1 }, { unique: true, name: 'memory_unique' });
  await mongoDb.collection('conversations').createIndex({ user_id: 1, updated_at: -1 }, { name: 'user_updated' });
  await mongoDb.collection('chat_messages').createIndex({ conversation_id: 1, created_at: 1, _id: 1 }, { name: 'conversation_messages' });
  await mongoDb.collection('notifications').createIndex({ user_id: 1, created_at: -1 }, { name: 'user_created' });
  await mongoDb.collection('email_deliveries').createIndex({ status: 1, next_retry_at: 1 }, { name: 'due_deliveries' });

  console.log(`MongoDB connection verified: ${databaseName}`);
} finally {
  db.close();
  await client.close();
}
