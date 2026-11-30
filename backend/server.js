const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { createHash, randomBytes, scrypt, timingSafeEqual } = require('crypto');
const { promisify } = require('util');
const { v4: uuidv4 } = require('uuid');
const { createClient } = require('redis');

const scryptAsync = promisify(scrypt);
const app = express();
const PORT = process.env.PORT || 5000;
const STORAGE_ROOT = path.resolve(process.env.STORAGE_ROOT || '/data/storage');
const USER_STORAGE_ROOT = path.join(STORAGE_ROOT, 'users');
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/truenas_fb';
const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const SESSION_COOKIE = 'fb_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';

const DIR_CACHE_TTL_SEC = 30;
const SHARE_CACHE_TTL_SEC = 300;

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '512kb' }));
app.use('/api/auth', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// --- Redis Client Setup (with resilient fallback) ---
const redisClient = createClient({ url: REDIS_URL });
redisClient.on('error', (err) => console.error('Redis client error:', err.message));
redisClient.connect().then(() => console.log('Connected to Redis')).catch(() => {});

const isRedisReady = () => redisClient.isOpen;

function dirIndexKey(connectionId, relPath, userId) {
  return `fb:dir:${connectionId}:${userId}:${normalizeRelPath(relPath)}`;
}

function shareTokenKey(token) {
  return `fb:share:${token}`;
}

async function getCachedDir(connectionId, relPath, userId) {
  if (!isRedisReady()) return null;
  try {
    const raw = await redisClient.get(dirIndexKey(connectionId, relPath, userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function setCachedDir(connectionId, relPath, entries, userId) {
  if (!isRedisReady()) return;
  try {
    await redisClient.setEx(
      dirIndexKey(connectionId, relPath, userId),
      DIR_CACHE_TTL_SEC,
      JSON.stringify(entries)
    );
  } catch {
    // Ignore cache write errors
  }
}

async function invalidateDirCache(connectionId, relPath = '', userId) {
  if (!isRedisReady()) return;
  try {
    await redisClient.del(dirIndexKey(connectionId, relPath, userId));
  } catch {
    // Ignore cache delete errors
  }
}

// --- MongoDB Schemas ---
const UserSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'user'], default: 'user', required: true },
    active: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
const User = mongoose.model('User', UserSchema);

const FirstAdminClaimSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { versionKey: false }
);
const FirstAdminClaim = mongoose.model('FirstAdminClaim', FirstAdminClaimSchema);

const SessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    expiresAt: { type: Date, required: true }
  },
  { versionKey: false }
);
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const Session = mongoose.model('Session', SessionSchema);

const ShareSchema = new mongoose.Schema(
  {
    token: { type: String, unique: true, required: true, index: true },
    connectionId: { type: String, default: 'local', index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    relativePath: { type: String, required: true, index: true },
    fileName: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);
ShareSchema.index({ ownerId: 1, connectionId: 1, relativePath: 1 }, { unique: true });
const Share = mongoose.model('Share', ShareSchema);

const RecycleItemSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalPath: { type: String, required: true },
    name: { type: String, required: true },
    isDirectory: { type: Boolean, required: true },
    size: { type: Number, default: null },
    modifiedAt: { type: Date, required: true },
    deletedAt: { type: Date, default: Date.now, required: true }
  },
  { versionKey: false }
);
RecycleItemSchema.index({ ownerId: 1, deletedAt: -1 });
const RecycleItem = mongoose.model('RecycleItem', RecycleItemSchema);

let server;
mongoose
  .connect(MONGO_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: 5000 })
  .then(async () => {
    console.log('Connected to MongoDB');
    await User.createIndexes();
    await FirstAdminClaim.createIndexes();
    await Session.createIndexes();
    await seedInitialAdmin();
    await removeLegacySmbData();
    await migrateShareIndexes();
    await RecycleItem.createIndexes();
    server = app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Backend initialization error:', err);
    process.exit(1);
  });

// --- Path & IP Parsing Helpers ---
function normalizeRelPath(relPath = '') {
  return path.posix.normalize('/' + String(relPath)).replace(/^\/+/, '');
}

function userHomePath(user) {
  if (!user || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(user.username)) {
    throw new Error('Invalid local user account');
  }
  return path.join(USER_STORAGE_ROOT, user.username);
}

async function resolvePathWithinRoot(rootPath, relPath = '') {
  const normalized = normalizeRelPath(relPath);
  const resolvedRoot = path.resolve(rootPath);
  const fullPath = path.resolve(resolvedRoot, normalized);
  if (fullPath !== resolvedRoot && !fullPath.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Access denied: Path outside storage root');
  }

  const realRoot = await fsp.realpath(resolvedRoot);
  let candidate = fullPath;
  while (true) {
    try {
      const candidateStat = await fsp.lstat(candidate);
      if (candidateStat.isSymbolicLink()) {
        throw new Error('Access denied: Symbolic links are not allowed');
      }
      const realCandidate = await fsp.realpath(candidate);
      if (realCandidate !== realRoot && !realCandidate.startsWith(realRoot + path.sep)) {
        throw new Error('Access denied: Path outside storage root');
      }
      break;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      const parent = path.dirname(candidate);
      if (parent === candidate) throw err;
      candidate = parent;
    }
  }

  return { fullPath, cleanRelPath: normalized };
}

async function resolveStoragePath(user, connectionId = 'local', relPath = '') {
  if (connectionId !== 'local') {
    throw new Error('Storage location not found');
  }

  const homePath = userHomePath(user);
  await fsp.mkdir(homePath, { recursive: true });
  const homeStat = await fsp.lstat(homePath);
  if (!homeStat.isDirectory() || homeStat.isSymbolicLink()) {
    throw new Error('Invalid user storage directory');
  }
  return resolvePathWithinRoot(homePath, relPath);
}

async function resolveLocalPath(user, relPath = '') {
  return resolveStoragePath(user, 'local', relPath);
}

async function recycleBinItemPath(user, itemId) {
  const relativePath = path.posix.join('users', '.recycle-bin', String(user._id), String(itemId));
  const { fullPath } = await resolvePathWithinRoot(STORAGE_ROOT, relativePath);
  return fullPath;
}

async function moveLocalItemToRecycleBin(user, relativePath) {
  const cleanPath = normalizeRelPath(relativePath);
  if (!cleanPath) throw new Error('Cannot delete root directory');

  const { fullPath: sourcePath } = await resolveLocalPath(user, cleanPath);
  const stats = await fsp.lstat(sourcePath);
  const itemId = new mongoose.Types.ObjectId();
  let binPath = await recycleBinItemPath(user, itemId);

  await fsp.mkdir(path.dirname(binPath), { recursive: true, mode: 0o700 });
  binPath = await recycleBinItemPath(user, itemId);
  await fsp.rename(sourcePath, binPath);

  try {
    await RecycleItem.create({
      _id: itemId,
      ownerId: user._id,
      originalPath: cleanPath,
      name: path.posix.basename(cleanPath),
      isDirectory: stats.isDirectory(),
      size: stats.isDirectory() ? null : stats.size,
      modifiedAt: stats.mtime
    });
  } catch (error) {
    try {
      await fsp.mkdir(path.dirname(sourcePath), { recursive: true });
      await fsp.rename(binPath, sourcePath);
    } catch (rollbackError) {
      console.error('Failed to restore item after recycle-bin metadata error:', rollbackError);
    }
    throw error;
  }

  return itemId;
}

async function resolveLegacyLocalPath(relPath = '') {
  return resolvePathWithinRoot(STORAGE_ROOT, relPath);
}

function validateEntryName(name) {
  if (!name || typeof name !== 'string') throw new Error('Name is required');
  const trimmed = name.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..' || trimmed.includes('/') || trimmed.includes('\\')) {
    throw new Error('Invalid file or folder name');
  }
  return trimmed;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidUsername(username) {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(username);
}

function validateNewPassword(password) {
  return typeof password === 'string' && password.length >= 12 && password.length <= 128;
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });
  return `${salt}:${Buffer.from(derived).toString('hex')}`;
}

async function verifyPassword(password, passwordHash) {
  const [salt, digest, extra] = String(passwordHash || '').split(':');
  if (!salt || !digest || extra || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(digest)) {
    return false;
  }
  const expected = Buffer.from(digest, 'hex');
  const derived = await scryptAsync(password, salt, expected.length, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });
  return timingSafeEqual(expected, Buffer.from(derived));
}

function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function readSessionToken(req) {
  const cookieHeader = req.headers.cookie || '';
  for (const cookie of cookieHeader.split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    return cookie.slice(separator + 1).trim();
  }
  return '';
}

function setSessionCookie(res, token) {
  const secure = COOKIE_SECURE ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`
  );
}

function clearSessionCookie(res) {
  const secure = COOKIE_SECURE ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`
  );
}

function publicUser(user) {
  return {
    id: String(user._id),
    username: user.username,
    role: user.role
  };
}

function shareOwnerScope(userId) {
  return { ownerId: userId };
}

async function migrateShareIndexes() {
  let indexes = [];
  try {
    indexes = await Share.collection.indexes();
  } catch (err) {
    if (err.code !== 26) throw err;
  }

  if (indexes.some((index) => index.name === 'connectionId_1_relativePath_1')) {
    await Share.collection.dropIndex('connectionId_1_relativePath_1');
  }
  await Share.collection.createIndex(
    { ownerId: 1, connectionId: 1, relativePath: 1 },
    { unique: true }
  );
}

async function seedInitialAdmin() {
  let claim = await FirstAdminClaim.findById('first-admin');
  if (!claim) {
    const existingAdmin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 });
    if (!existingAdmin) return null;
    await FirstAdminClaim.updateOne(
      { _id: 'first-admin' },
      { $setOnInsert: { userId: existingAdmin._id } },
      { upsert: true }
    );
    claim = await FirstAdminClaim.findById('first-admin');
  }

  const initialAdmin = await User.findById(claim.userId);
  if (!initialAdmin) {
    await FirstAdminClaim.deleteOne({ _id: 'first-admin' });
    return seedInitialAdmin();
  }
  if (initialAdmin.role !== 'admin') {
    initialAdmin.role = 'admin';
    await initialAdmin.save();
  }
  return initialAdmin;
}

async function removeLegacySmbData() {
  await mongoose.connection.collection('smbconnections').deleteMany({});
  await Share.deleteMany({ connectionId: { $ne: 'local' } });
}

async function claimFirstAdmin(user) {
  try {
    await FirstAdminClaim.create({ _id: 'first-admin', userId: user._id });
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }

  let promoted = false;
  try {
    user.role = 'admin';
    await user.save();
    promoted = true;
    console.log(`Created initial administrator account "${user.username}"`);
    return true;
  } catch (err) {
    if (!promoted) {
      await FirstAdminClaim.deleteOne({ _id: 'first-admin', userId: user._id });
    }
    throw err;
  }
}

async function requireAuthentication(req, res, next) {
  const token = readSessionToken(req);
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const user = await findSessionUser(token);
    if (!user) return res.status(401).json({ error: 'Authentication required' });

    const homePath = userHomePath(user);
    await fsp.mkdir(homePath, { recursive: true });
    const homeStat = await fsp.lstat(homePath);
    if (!homeStat.isDirectory() || homeStat.isSymbolicLink()) {
      throw new Error('Invalid user storage directory');
    }

    req.user = { ...user, id: String(user._id) };
    next();
  } catch (err) {
    console.error('Authentication lookup failed:', err);
    res.status(500).json({ error: 'Authentication service unavailable' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}

async function findSessionUser(token) {
  if (!token) return null;
  const session = await Session.findOne({
    tokenHash: hashSessionToken(token),
    expiresAt: { $gt: new Date() }
  }).lean();
  if (!session) return null;

  const user = await User.findById(session.userId).select('_id username role active').lean();
  if (!user || !user.active) {
    await Session.deleteOne({ _id: session._id });
    return null;
  }
  return user;
}

async function createUserAccount(username, password) {
  const user = await User.create({
    username,
    passwordHash: await hashPassword(password),
    role: 'user'
  });
  try {
    await fsp.mkdir(userHomePath(user), { recursive: true });
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw err;
  }
  return user;
}

async function createSession(user, res) {
  const token = randomBytes(32).toString('hex');
  await Session.create({
    tokenHash: hashSessionToken(token),
    userId: user._id,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS)
  });
  setSessionCookie(res, token);
}

// ==========================================
// LOCAL ACCOUNT AUTHENTICATION
// ==========================================

app.post('/api/auth/register', async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = req.body?.password;
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: 'Username must be 3-32 letters, numbers, dots, underscores or hyphens' });
  }
  if (!validateNewPassword(password)) {
    return res.status(400).json({ error: 'Password must be between 12 and 128 characters' });
  }

  try {
    const user = await createUserAccount(username, password);
    await claimFirstAdmin(user);
    await createSession(user, res);
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'That username is already in use' });
    console.error('User registration failed:', err);
    res.status(500).json({ error: 'Unable to create account' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = req.body?.password;

  if (!isValidUsername(username) || typeof password !== 'string') {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  try {
    const user = await User.findOne({ username }).select('+passwordHash');
    if (!user || !user.active || !(await verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    await createSession(user, res);
    res.json({ user: publicUser(user) });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Unable to sign in' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = readSessionToken(req);
  try {
    if (token) await Session.deleteOne({ tokenHash: hashSessionToken(token) });
    clearSessionCookie(res);
    res.status(204).end();
  } catch (err) {
    console.error('Logout failed:', err);
    clearSessionCookie(res);
    res.status(500).json({ error: 'Unable to sign out completely' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const token = readSessionToken(req);
    const user = await findSessionUser(token);
    if (!user && token) clearSessionCookie(res);
    res.json({ user: user ? publicUser(user) : null });
  } catch (err) {
    console.error('Session lookup failed:', err);
    res.status(500).json({ error: 'Unable to verify your sign-in' });
  }
});

app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/s/')) return next();
  return requireAuthentication(req, res, next);
});

app.get('/api/auth/users', requireAdmin, async (req, res) => {
  try {
    const users = await User.find().select('username role active createdAt').sort({ username: 1 }).lean();
    res.json({
      users: users.map((user) => ({
        ...publicUser(user),
        active: user.active,
        createdAt: user.createdAt
      }))
    });
  } catch (err) {
    console.error('User listing failed:', err);
    res.status(500).json({ error: 'Unable to load users' });
  }
});

app.post('/api/auth/users', requireAdmin, async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = req.body?.password;
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: 'Username must be 3-32 letters, numbers, dots, underscores or hyphens' });
  }
  if (!validateNewPassword(password)) {
    return res.status(400).json({ error: 'Password must be between 12 and 128 characters' });
  }

  try {
    const user = await createUserAccount(username, password);
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'That username is already in use' });
    console.error('User creation failed:', err);
    res.status(500).json({ error: 'Unable to create user' });
  }
});

app.patch('/api/auth/users/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { active } = req.body || {};
  if (!mongoose.isValidObjectId(id) || typeof active !== 'boolean') {
    return res.status(400).json({ error: 'A valid user and active status are required' });
  }

  try {
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (String(user._id) === req.user.id && !active) {
      return res.status(400).json({ error: 'You cannot deactivate your own account' });
    }
    if (!active && user.role === 'admin' && await User.countDocuments({ role: 'admin', active: true }) <= 1) {
      return res.status(400).json({ error: 'The last active administrator cannot be deactivated' });
    }

    user.active = active;
    await user.save();
    if (!active) {
      await Session.deleteMany({ userId: user._id });
    }
    res.json({ user: { ...publicUser(user), active: user.active } });
  } catch (err) {
    console.error('User status update failed:', err);
    res.status(500).json({ error: 'Unable to update user status' });
  }
});

// ==========================================
// STORAGE & SYSTEM STATS ENDPOINT
// ==========================================
app.get('/api/stats', async (req, res) => {
  const connectionId = req.query.connectionId || 'local';
  const relPath = normalizeRelPath(req.query.path || '');

  try {
    const [shareCount, cachedDir, { fullPath: storagePath }] = await Promise.all([
      Share.countDocuments({ connectionId, ...shareOwnerScope(req.user._id) }),
      getCachedDir(connectionId, relPath, req.user.id),
      resolveStoragePath(req.user, connectionId, '')
    ]);

    const diskStats = await fsp.statfs(storagePath);
    const totalBytes = diskStats.blocks * diskStats.bsize;
    const freeBytes = diskStats.bavail * diskStats.bsize;
    const usedBytes = Math.max(0, totalBytes - freeBytes);
    const usedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;
    const storage = {
      type: 'Local user storage',
      totalBytes,
      freeBytes,
      usedBytes,
      usedPercent
    };

    res.json({
      storage,
      counts: {
        currentFolderItems: cachedDir ? cachedDir.length : null,
        activeShareLinks: shareCount
      },
      cache: {
        redisConnected: isRedisReady(),
        directoryCached: Boolean(cachedDir)
      }
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// REDIS-CACHED & PAGINATED FILE LISTING
// ==========================================

app.get('/api/files', async (req, res) => {
  const connectionId = req.query.connectionId || 'local';
  const relPath = normalizeRelPath(req.query.path || '');
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(500, Math.max(10, parseInt(req.query.limit, 10) || 100));
  const searchQuery = String(req.query.q || '').trim().toLowerCase();
  const forceRefresh = req.query.refresh === '1';

  try {
    let baseEntries = !forceRefresh ? await getCachedDir(connectionId, relPath, req.user.id) : null;
    const cacheHit = Boolean(baseEntries);

    if (!baseEntries) {
      const { fullPath: targetDir } = await resolveStoragePath(req.user, connectionId, relPath);
      const dirents = await fsp.readdir(targetDir, { withFileTypes: true });
      baseEntries = dirents.map((d) => ({
        name: d.name,
        isDirectory: d.isDirectory() ? 1 : d.isSymbolicLink() ? -1 : 0
      }));

      baseEntries.sort(
        (a, b) => (b.isDirectory - a.isDirectory) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
      );
      await setCachedDir(connectionId, relPath, baseEntries, req.user.id);
    }

    const filtered = searchQuery
      ? baseEntries.filter((e) => e.name.toLowerCase().includes(searchQuery))
      : baseEntries;

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const pageSlice = filtered.slice(startIdx, startIdx + limit);

    const sliceRelPaths = pageSlice.map((e) => (relPath ? `${relPath}/${e.name}` : e.name));
    const shares = sliceRelPaths.length
      ? await Share.find({
          connectionId,
          ...shareOwnerScope(req.user._id),
          relativePath: { $in: sliceRelPaths }
        }, 'relativePath token').lean()
      : [];
    const shareMap = Object.fromEntries(shares.map((s) => [s.relativePath, s.token]));

    const items = (
      await Promise.all(
        pageSlice.map(async (entry) => {
          const itemRelPath = relPath ? `${relPath}/${entry.name}` : entry.name;
          try {
            const { fullPath: itemFullPath } = await resolveStoragePath(req.user, connectionId, itemRelPath);
            const stats = await fsp.stat(itemFullPath);
            const isDirectory = stats.isDirectory();
            return {
              name: entry.name,
              relativePath: itemRelPath,
              isDirectory,
              size: isDirectory ? null : stats.size,
              modified: stats.mtimeMs,
              shareToken: shareMap[itemRelPath] || null
            };
          } catch {
            return null;
          }
        })
      )
    ).filter(Boolean);

    items.sort(
      (a, b) => Number(b.isDirectory) - Number(a.isDirectory) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    );

    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.json({
      currentPath: relPath,
      items,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages
      }
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// MUTATION ENDPOINTS (WITH REDIS INVALIDATION)
// ==========================================

const UPLOAD_TMP_DIR = '/tmp/fb-uploads';
fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
const upload = multer({ dest: UPLOAD_TMP_DIR });

app.post('/api/upload', upload.array('files'), async (req, res) => {
  const connectionId = req.query.connectionId || 'local';
  const relPath = normalizeRelPath(req.query.path || '');
  const uploadedFiles = req.files || [];

  try {
    if (!uploadedFiles.length) {
      return res.status(400).json({ error: 'No files received by server' });
    }

    const { fullPath: targetDir } = await resolveStoragePath(req.user, connectionId, relPath);
    await fsp.mkdir(targetDir, { recursive: true });

    for (const file of uploadedFiles) {
      const safeName = path.basename(Buffer.from(file.originalname, 'latin1').toString('utf8'));
      const destPath = path.join(targetDir, safeName);
      // Copy + unlink avoids EXDEV cross-device rename errors between /tmp and mounted storage.
      await fsp.copyFile(file.path, destPath);
      await fsp.unlink(file.path).catch(() => {});
    }

    await invalidateDirCache(connectionId, relPath, req.user.id);
    res.json({ message: 'Upload complete', count: uploadedFiles.length });
  } catch (err) {
    console.error('Upload error:', err);
    for (const file of uploadedFiles) {
      await fsp.unlink(file.path).catch(() => {});
    }
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/mkdir', async (req, res) => {
  const connectionId = req.body.connectionId || 'local';
  try {
    const folderName = validateEntryName(req.body.name);
    const cleanRelPath = normalizeRelPath(req.body.path || '');
    const targetRel = cleanRelPath ? `${cleanRelPath}/${folderName}` : folderName;

    const { fullPath } = await resolveStoragePath(req.user, connectionId, targetRel);
    await fsp.mkdir(fullPath, { recursive: true });
    await invalidateDirCache(connectionId, cleanRelPath, req.user.id);
    res.json({ message: 'Folder created' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/download', async (req, res) => {
  const connectionId = req.query.connectionId || 'local';
  try {
    const cleanRelPath = normalizeRelPath(req.query.path);
    const fileName = path.basename(cleanRelPath);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );

    const { fullPath } = await resolveStoragePath(req.user, connectionId, cleanRelPath);
    const stats = await fsp.stat(fullPath).catch(() => null);
    if (!stats || stats.isDirectory()) return res.status(404).json({ error: 'File not found' });
    return res.sendFile(fullPath);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/rename', async (req, res) => {
  const connectionId = req.body.connectionId || 'local';
  try {
    const newName = validateEntryName(req.body.newName);
    const oldRelPath = normalizeRelPath(req.body.oldPath);
    if (!oldRelPath) throw new Error('Cannot rename root directory');

    const parentRel = path.posix.dirname(oldRelPath) === '.' ? '' : path.posix.dirname(oldRelPath);
    const newRelPath = parentRel ? `${parentRel}/${newName}` : newName;

    const { fullPath: fullOldPath } = await resolveStoragePath(req.user, connectionId, oldRelPath);
    const { fullPath: fullNewPath } = await resolveStoragePath(req.user, connectionId, newRelPath);
    const exists = await fsp.access(fullNewPath).then(() => true).catch(() => false);
    if (exists) throw new Error('An item with that name already exists');
    await fsp.rename(fullOldPath, fullNewPath);

    const updatedShare = await Share.findOneAndUpdate(
      { connectionId, ...shareOwnerScope(req.user._id), relativePath: oldRelPath },
      { relativePath: newRelPath, fileName: newName },
      { new: true }
    ).lean();
    if (updatedShare && isRedisReady()) {
      await redisClient.del(shareTokenKey(updatedShare.token)).catch(() => {});
    }

    await invalidateDirCache(connectionId, parentRel, req.user.id);
    res.json({ message: 'Renamed successfully' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/delete', async (req, res) => {
  const connectionId = req.query.connectionId || 'local';
  try {
    const cleanRelPath = normalizeRelPath(req.query.path);
    if (!cleanRelPath) throw new Error('Cannot delete root directory');
    const parentRel = path.posix.dirname(cleanRelPath) === '.' ? '' : path.posix.dirname(cleanRelPath);

    if (connectionId === 'local') {
      await moveLocalItemToRecycleBin(req.user, cleanRelPath);
    } else {
      const { fullPath } = await resolveStoragePath(req.user, connectionId, cleanRelPath);
      await fsp.rm(fullPath, { recursive: true });
    }

    const deletedShares = await Share.find(
      {
        connectionId,
        ...shareOwnerScope(req.user._id),
        $or: [
          { relativePath: cleanRelPath },
          { relativePath: { $regex: `^${escapeRegex(cleanRelPath)}/` } }
        ]
      },
      'token'
    ).lean();

    if (deletedShares.length > 0) {
      await Share.deleteMany({ _id: { $in: deletedShares.map((s) => s._id) } });
      if (isRedisReady()) {
        await redisClient.del(deletedShares.map((s) => shareTokenKey(s.token))).catch(() => {});
      }
    }

    await invalidateDirCache(connectionId, parentRel, req.user.id);
    res.json({
      message: connectionId === 'local' ? 'Moved to recycle bin' : 'Deleted permanently'
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Bulk delete local files to recycle bin and mounted files permanently.
app.post('/api/delete-bulk', async (req, res) => {
  const connectionId = req.body.connectionId || 'local';
  const rawPaths = Array.isArray(req.body.paths) ? req.body.paths : [];

  if (rawPaths.length === 0) {
    return res.status(400).json({ error: 'No items selected for deletion' });
  }

  try {
    const normalizedPaths = [...new Set(rawPaths
      .map((p) => normalizeRelPath(p))
      .filter((p) => p && p !== '.' && p !== '..'))];
    const cleanPaths = normalizedPaths.filter(
      (rel) => !normalizedPaths.some((parent) => parent !== rel && rel.startsWith(`${parent}/`))
    );

    if (cleanPaths.length === 0) {
      throw new Error('Cannot delete root directory');
    }

    const parentDirs = new Set();
    const shareOrConditions = [];

    for (const cleanRelPath of cleanPaths) {
      const parentRel = path.posix.dirname(cleanRelPath) === '.' ? '' : path.posix.dirname(cleanRelPath);
      parentDirs.add(parentRel);
      shareOrConditions.push(
        { relativePath: cleanRelPath },
        { relativePath: { $regex: `^${escapeRegex(cleanRelPath)}/` } }
      );
    }

    if (connectionId === 'local') {
      // Delete in chunks of 16 to avoid ZFS IOPS spikes
      for (let i = 0; i < cleanPaths.length; i += 16) {
        const chunk = cleanPaths.slice(i, i + 16);
        await Promise.all(
          chunk.map((rel) => moveLocalItemToRecycleBin(req.user, rel))
        );
      }
    } else {
      for (const rel of cleanPaths) {
        const { fullPath } = await resolveStoragePath(req.user, connectionId, rel);
        await fsp.rm(fullPath, { recursive: true });
      }
    }

    // Purge any share links and Redis token caches for deleted items
    const deletedShares = await Share.find(
      { connectionId, ...shareOwnerScope(req.user._id), $or: shareOrConditions },
      '_id token'
    ).lean();

    if (deletedShares.length > 0) {
      await Share.deleteMany({ _id: { $in: deletedShares.map((s) => s._id) } });
      if (isRedisReady()) {
        await redisClient.del(deletedShares.map((s) => shareTokenKey(s.token))).catch(() => {});
      }
    }

    // Invalidate affected Redis directory caches
    for (const dir of parentDirs) {
      await invalidateDirCache(connectionId, dir, req.user.id);
    }

    res.json({
      message: connectionId === 'local' ? 'Moved items to recycle bin' : 'Bulk delete complete',
      deletedCount: cleanPaths.length
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/recycle-bin', async (req, res) => {
  try {
    const items = await RecycleItem.find({ ownerId: req.user._id }).sort({ deletedAt: -1 }).lean();
    res.json({
      items: items.map((item) => ({
        id: String(item._id),
        name: item.name,
        originalPath: item.originalPath,
        isDirectory: item.isDirectory,
        size: item.size,
        modifiedAt: item.modifiedAt.getTime(),
        deletedAt: item.deletedAt.getTime()
      }))
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/recycle-bin/:id/restore', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid recycle-bin item' });
  }

  try {
    const item = await RecycleItem.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!item) return res.status(404).json({ error: 'Recycle-bin item not found' });

    const cleanPath = normalizeRelPath(item.originalPath);
    if (!cleanPath) return res.status(400).json({ error: 'Cannot restore the storage root' });

    const { fullPath: destinationPath } = await resolveLocalPath(req.user, cleanPath);
    const binPath = await recycleBinItemPath(req.user, item._id);
    await fsp.lstat(binPath);
    await fsp.mkdir(path.dirname(destinationPath), { recursive: true });

    try {
      await fsp.lstat(destinationPath);
      return res.status(409).json({ error: 'An item already exists at the original location' });
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }

    await fsp.rename(binPath, destinationPath);
    await RecycleItem.deleteOne({ _id: item._id, ownerId: req.user._id });
    const parentRel = path.posix.dirname(cleanPath) === '.' ? '' : path.posix.dirname(cleanPath);
    await invalidateDirCache('local', parentRel, req.user.id);
    res.json({ message: 'Item restored' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/recycle-bin/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid recycle-bin item' });
  }

  try {
    const item = await RecycleItem.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!item) return res.status(404).json({ error: 'Recycle-bin item not found' });

    await fsp.rm(await recycleBinItemPath(req.user, item._id), { recursive: true, force: true });
    await RecycleItem.deleteOne({ _id: item._id, ownerId: req.user._id });
    res.json({ message: 'Item permanently deleted' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/recycle-bin', async (req, res) => {
  try {
    const items = await RecycleItem.find({ ownerId: req.user._id }, '_id').lean();
    for (const item of items) {
      await fsp.rm(await recycleBinItemPath(req.user, item._id), { recursive: true, force: true });
    }
    await RecycleItem.deleteMany({ ownerId: req.user._id });
    res.json({ message: 'Recycle bin emptied', deletedCount: items.length });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/share', async (req, res) => {
  const connectionId = req.body.connectionId || 'local';
  try {
    const cleanRelPath = normalizeRelPath(req.body.relativePath);
    await resolveStoragePath(req.user, connectionId, cleanRelPath);
    const ownerScope = shareOwnerScope(req.user._id);
    const share = await Share.findOneAndUpdate(
      { connectionId, ...ownerScope, relativePath: cleanRelPath },
      {
        $setOnInsert: {
          token: uuidv4(),
          connectionId,
          ...ownerScope,
          relativePath: cleanRelPath,
          fileName: path.basename(cleanRelPath)
        }
      },
      { upsert: true, new: true, lean: true }
    );
    if (isRedisReady()) {
      await redisClient
        .setEx(shareTokenKey(share.token), SHARE_CACHE_TTL_SEC, JSON.stringify(share))
        .catch(() => {});
    }
    res.json({ token: share.token });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/share', async (req, res) => {
  const connectionId = req.query.connectionId || 'local';
  try {
    const cleanRelPath = normalizeRelPath(req.query.path);
    const removed = await Share.findOneAndDelete({
      connectionId,
      ...shareOwnerScope(req.user._id),
      relativePath: cleanRelPath
    }).lean();
    if (removed && isRedisReady()) {
      await redisClient.del(shareTokenKey(removed.token)).catch(() => {});
    }
    res.json({ message: 'Share link revoked' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Public Shared File Download (Redis-cached token lookup)
app.get('/api/s/:token', async (req, res) => {
  try {
    let share = null;
    if (isRedisReady()) {
      const cached = await redisClient.get(shareTokenKey(req.params.token)).catch(() => null);
      if (cached) share = JSON.parse(cached);
    }

    if (!share) {
      share = await Share.findOne({ token: req.params.token }).lean();
      if (!share) return res.status(404).send('Share link invalid or expired');
      if (isRedisReady()) {
        await redisClient
          .setEx(shareTokenKey(req.params.token), SHARE_CACHE_TTL_SEC, JSON.stringify(share))
          .catch(() => {});
      }
    }

    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(share.fileName)}`
    );

    if (!share.connectionId || share.connectionId === 'local') {
      let resolvedPath;
      if (share.ownerId) {
        const owner = await User.findById(share.ownerId).select('_id username').lean();
        if (!owner) return res.status(404).send('Share link invalid or expired');
        resolvedPath = await resolveLocalPath(owner, share.relativePath);
      } else {
        resolvedPath = await resolveLegacyLocalPath(share.relativePath);
      }
      const { fullPath } = resolvedPath;
      return res.sendFile(fullPath);
    }

    return res.status(404).send('Share link invalid or expired');
  } catch (err) {
    res.status(400).send('Error retrieving shared file');
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

process.on('SIGTERM', () => {
  const closeResources = async () => {
    await redisClient.quit().catch(() => {});
    mongoose.connection.close(false, () => process.exit(0));
  };
  if (server) {
    server.close(closeResources);
  } else {
    closeResources();
  }
});