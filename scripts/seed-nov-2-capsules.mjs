import { DatabaseSync } from 'node:sqlite';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
const database = new DatabaseSync(join(root, 'database', 'digital-time-capsule.sqlite'));
const sourceVideo = join(root, 'frontend', 'public', 'ai-journal-memory.mp4');
const sourceImage = join(root, 'frontend', 'public', 'ai-memory-journal.png');
const mediaDirectory = join(root, 'storage', 'media');
const ownerEmail = process.argv[2] ?? 'divanshsharma676@gmail.com';
const owner = database.prepare('SELECT id FROM users WHERE email=?').get(ownerEmail);
if (!owner) throw new Error(`No archive user found for ${ownerEmail}`);

const capsules = [
  ['Morning promise', 'A gentle note for the beginning of November.', '2026-11-02T04:05:00.000Z'],
  ['A small pause', 'A quiet capsule for a moment worth revisiting.', '2026-11-02T04:10:00.000Z'],
  ['Golden hour ahead', 'A hopeful memory to open later that morning.', '2026-11-02T04:15:00.000Z'],
];
await mkdir(mediaDirectory, { recursive: true });
const imageSize = (await stat(sourceImage)).size;
const videoSize = (await stat(sourceVideo)).size;
const now = new Date().toISOString();
const insertCapsule = database.prepare('INSERT INTO capsules (id,owner_id,title,description,color,created_at,updated_at,unlock_at,status) VALUES (?,?,?,?,?,?,?,?,?)');
const insertMemory = database.prepare("INSERT INTO memories (id,capsule_id,type,content_text,media_url,created_at,updated_at,embedding_status) VALUES (?,?,?,?,?,?,?, 'pending')");
const insertAsset = database.prepare("INSERT INTO media_assets (id,memory_id,storage_key,mime_type,byte_size,created_at,original_filename,analysis_status) VALUES (?,?,?,?,?,?,?, 'ready')");
const insertNotification = database.prepare('INSERT INTO notifications (id,user_id,type,message,related_id,dedupe_key,created_at,is_read) VALUES (?,?,?,?,?,?,?,0)');

database.exec('BEGIN IMMEDIATE');
try {
  for (const [title, description, unlockAt] of capsules) {
    if (database.prepare('SELECT 1 FROM capsules WHERE owner_id=? AND title=?').get(owner.id, title)) continue;
    const capsuleId = randomUUID();
    insertCapsule.run(capsuleId, owner.id, title, description, 'gold', now, now, unlockAt, 'LOCKED');
    for (const note of [`Today I am leaving myself a little kindness.`, `When this opens, remember: progress can be quiet and still be real.`]) insertMemory.run(randomUUID(), capsuleId, 'text', note, '', now, now);
    const imageAsset = randomUUID(), imageMemory = randomUUID(), imageKey = `${imageAsset}.png`;
    await copyFile(sourceImage, join(mediaDirectory, imageKey));
    insertMemory.run(imageMemory, capsuleId, 'image', 'AI-generated journal scene', `media:${imageAsset}`, now, now);
    insertAsset.run(imageAsset, imageMemory, imageKey, 'image/png', imageSize, now, 'ai-memory-journal.png');
    const videoAsset = randomUUID(), videoMemory = randomUUID(), videoKey = `${videoAsset}.mp4`;
    await copyFile(sourceVideo, join(mediaDirectory, videoKey));
    insertMemory.run(videoMemory, capsuleId, 'video', 'AI-generated journal moment', `media:${videoAsset}`, now, now);
    insertAsset.run(videoAsset, videoMemory, videoKey, 'video/mp4', videoSize, now, 'ai-journal-memory.mp4');
    insertNotification.run(randomUUID(), owner.id, 'capsule_sealed', `${title} was added to your private archive.`, capsuleId, `seed-nov-2-${capsuleId}`, now);
  }
  database.exec('COMMIT');
} catch (error) { database.exec('ROLLBACK'); throw error; }
console.log('Created the requested locked capsules for 2 November 2026 at 09:35, 09:40, and 09:45 Asia/Kolkata.');
console.table(database.prepare(`SELECT c.title, c.unlock_at AS unlockAtUtc, c.status, COUNT(m.id) AS memoryCount
  FROM capsules c LEFT JOIN memories m ON m.capsule_id=c.id
  WHERE c.owner_id=? AND c.title IN ('Morning promise','A small pause','Golden hour ahead')
  GROUP BY c.id ORDER BY c.unlock_at`).all(owner.id));
