import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  DEFAULT_CHUNKS,
  DEFAULT_FLASHCARDS,
  DEFAULT_VISUAL_NODES,
} from './src/data/curriculum.ts';
import type {
  AffectiveSurveyRecord,
  BlurtingEntry,
  ChunkGroup,
  ConditionAggregate,
  DailyStreakDay,
  DailyStreakSummary,
  DelayedAssessmentRecord,
  FeynmanEntry,
  FlashcardItem,
  InterfaceCondition,
  LayoutPreferences,
  PomodoroLog,
  Recall321Entry,
  ResearcherQuizRecord,
  ResearcherRecordsResponse,
  ResearcherStudentRecord,
  RespondentProfile,
  ReviewerGuide,
  ReviewSessionRecord,
  StudyQuestion,
  StudyTopic,
  StudyWorkspaceData,
  UserAccount,
  VisualConceptNode,
} from './src/types.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'capstone_store.json');
const AUTH_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredUser {
  id: string;
  name: string;
  email: string;
  section: string;
  role: 'student' | 'researcher';
  passwordSalt: string;
  passwordHash: string;
  preferences: LayoutPreferences;
  respondentProfile: RespondentProfile | null;
  activeDates?: string[];
  createdAt: string;
}

interface VisitorActivityRecord {
  visitorId: string;
  userId?: string;
  displayName: string;
  email?: string;
  section?: string;
  firstEnteredAt: string;
  lastActiveAt: string;
  currentSection: string;
  visitCount: number;
  pagesVisited: string[];
  activeDates?: string[];
}

interface ResearcherAuthConfig {
  salt: string;
  hash: string;
  createdAt: string;
}

interface StoreShape {
  users: StoredUser[];
  sessions: ReviewSessionRecord[];
  surveys: AffectiveSurveyRecord[];
  delayedAssessments: DelayedAssessmentRecord[];
  workspaces: Record<string, StudyWorkspaceData>;
  visitors: VisitorActivityRecord[];
  researcherAuth: ResearcherAuthConfig | null;
}

const DEFAULT_PREFS: LayoutPreferences = {
  theme: 'arcade',
  layout: 'topbar',
  density: 'comfortable',
  fontScale: 'standard',
};

function createDefaultWorkspace(): StudyWorkspaceData {
  return {
    flashcards: DEFAULT_FLASHCARDS.map((card) => ({ ...card })),
    feynmanNotes: [],
    blurtingEntries: [],
    chunkGroups: DEFAULT_CHUNKS.map((chunk) => ({ ...chunk, items: [...chunk.items] })),
    recall321Entries: [],
    pomodoroLogs: [],
    visualNodes: DEFAULT_VISUAL_NODES.map((node) => ({ ...node })),
    customTopics: [],
    customQuestions: [],
    reviewerGuides: [],
  };
}

function loadStore(): StoreShape {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreShape>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
        delayedAssessments: Array.isArray(parsed.delayedAssessments) ? parsed.delayedAssessments : [],
        workspaces: parsed.workspaces && typeof parsed.workspaces === 'object' ? parsed.workspaces : {},
        visitors: Array.isArray(parsed.visitors) ? parsed.visitors : [],
        researcherAuth:
          parsed.researcherAuth &&
          typeof parsed.researcherAuth === 'object' &&
          typeof parsed.researcherAuth.hash === 'string' &&
          typeof parsed.researcherAuth.salt === 'string'
            ? parsed.researcherAuth
            : null,
      };
    }
  } catch (err) {
    console.error('Failed to read store file, initializing clean store:', err);
  }
  return {
    users: [],
    sessions: [],
    surveys: [],
    delayedAssessments: [],
    workspaces: {},
    visitors: [],
    researcherAuth: null,
  };
}

let store: StoreShape = loadStore();

function persistStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actualBuf = Buffer.from(hashPassword(password, salt), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
      scope?: string;
    };
    if (decoded.scope === 'researcher_portal') return null;
    return typeof decoded.uid === 'string' ? decoded.uid : null;
  } catch {
    return null;
  }
}

function signResearcherToken(): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      scope: 'researcher_portal',
      iat: now,
      exp: now + 1000 * 60 * 60 * 12,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyResearcherToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      scope?: string;
      exp?: number;
    };
    return (
      decoded.scope === 'researcher_portal' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

const researcherUnlockAttempts = new Map<string, { count: number; resetAt: number }>();

function checkResearcherRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = researcherUnlockAttempts.get(ip);
  if (!existing || existing.resetAt <= now) {
    return true;
  }
  return existing.count < 10;
}

function recordResearcherFailedAttempt(ip: string) {
  const now = Date.now();
  const existing = researcherUnlockAttempts.get(ip);
  if (!existing || existing.resetAt <= now) {
    researcherUnlockAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    existing.count += 1;
  }
}

function requireResearcherPortal(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !verifyResearcherToken(token)) {
    res.status(401).json({ error: 'Researcher authorization required.' });
    return;
  }
  next();
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function toPublicUser(u: StoredUser): UserAccount {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    section: u.section,
    role: u.role,
    preferences: u.preferences,
    respondentProfile: u.respondentProfile,
    createdAt: u.createdAt,
  };
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function extractUser(req: AuthedRequest): StoredUser | undefined {
  const authHeader = req.headers.authorization;
  let token: string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies.recalllab_sid;
  }
  if (!token) return undefined;
  const uid = verifyToken(token);
  if (!uid) return undefined;
  return store.users.find((u) => u.id === uid);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = extractUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

function ensureWorkspace(userId: string): StudyWorkspaceData {
  if (!store.workspaces[userId]) {
    store.workspaces[userId] = createDefaultWorkspace();
    persistStore();
  }
  const ws = store.workspaces[userId];
  if (!Array.isArray(ws.customTopics)) ws.customTopics = [];
  if (!Array.isArray(ws.customQuestions)) ws.customQuestions = [];
  if (!Array.isArray(ws.reviewerGuides)) ws.reviewerGuides = [];
  return ws;
}

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeLocalDate(raw?: unknown): string {
  if (typeof raw === 'string' && VALID_DATE_RE.test(raw.trim())) {
    return raw.trim();
  }
  return new Date().toISOString().slice(0, 10);
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatDayLabels(dateStr: string): { dayLabel: string; dayNumber: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    dayLabel: dayNames[dt.getUTCDay()] || 'Day',
    dayNumber: `${monthNames[dt.getUTCMonth()] || ''} ${dt.getUTCDate()}`.trim(),
  };
}

function sanitizeActiveDates(dates: unknown): string[] {
  if (!Array.isArray(dates)) return [];
  const unique = new Set<string>();
  for (const item of dates) {
    if (typeof item === 'string' && VALID_DATE_RE.test(item)) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort();
}

function computeDailyStreakStats(rawDates: string[], todayStr: string): {
  currentStreakDays: number;
  bestDailyStreakDays: number;
  totalActiveDays: number;
  checkedInToday: boolean;
  activeDates: string[];
  recent7Days: DailyStreakDay[];
} {
  const activeDates = sanitizeActiveDates(rawDates);
  const dateSet = new Set(activeDates);
  const checkedInToday = dateSet.has(todayStr);

  let currentStreakDays = 0;
  const anchorDate = checkedInToday ? todayStr : shiftIsoDate(todayStr, -1);
  if (dateSet.has(anchorDate)) {
    let cursor = anchorDate;
    while (dateSet.has(cursor)) {
      currentStreakDays += 1;
      cursor = shiftIsoDate(cursor, -1);
    }
  }

  let bestDailyStreakDays = 0;
  let running = 0;
  let prevDate = '';
  for (const d of activeDates) {
    if (prevDate && shiftIsoDate(prevDate, 1) === d) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestDailyStreakDays) {
      bestDailyStreakDays = running;
    }
    prevDate = d;
  }

  const recent7Days: DailyStreakDay[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const date = shiftIsoDate(todayStr, offset);
    const { dayLabel, dayNumber } = formatDayLabels(date);
    recent7Days.push({
      date,
      dayLabel,
      dayNumber,
      active: dateSet.has(date),
      isToday: offset === 0,
    });
  }

  return {
    currentStreakDays,
    bestDailyStreakDays,
    totalActiveDays: activeDates.length,
    checkedInToday,
    activeDates,
    recent7Days,
  };
}

function mergeVisitorIntoUser(user: StoredUser, visitor?: VisitorActivityRecord): boolean {
  let dirty = false;
  if (!Array.isArray(user.activeDates)) {
    user.activeDates = [];
    dirty = true;
  }

  // Ensure account creation day counts as active if user has no dates yet
  const createdDay = user.createdAt ? user.createdAt.slice(0, 10) : '';
  if (user.activeDates.length === 0 && VALID_DATE_RE.test(createdDay)) {
    user.activeDates.push(createdDay);
    dirty = true;
  }

  if (!visitor) return dirty;

  const userDates = new Set(user.activeDates);
  for (const d of sanitizeActiveDates(visitor.activeDates)) {
    if (!userDates.has(d)) {
      userDates.add(d);
      dirty = true;
    }
  }
  if (visitor.firstEnteredAt && VALID_DATE_RE.test(visitor.firstEnteredAt.slice(0, 10))) {
    const firstDay = visitor.firstEnteredAt.slice(0, 10);
    if (!userDates.has(firstDay)) {
      userDates.add(firstDay);
      dirty = true;
    }
  }
  user.activeDates = Array.from(userDates).sort();
  return dirty;
}

function syncDailyStreak(params: {
  user?: StoredUser;
  visitor?: VisitorActivityRecord;
  localDate?: unknown;
  recordActiveToday?: boolean;
}): { streak: DailyStreakSummary } {
  const { user, visitor, localDate, recordActiveToday = false } = params;
  const todayStr = normalizeLocalDate(localDate);
  let dirty = false;

  if (user) {
    if (mergeVisitorIntoUser(user, visitor)) {
      dirty = true;
    }
    if (recordActiveToday) {
      const dates = new Set(sanitizeActiveDates(user.activeDates));
      if (!dates.has(todayStr)) {
        dates.add(todayStr);
        user.activeDates = Array.from(dates).sort();
        dirty = true;
      }
    }
  } else if (visitor) {
    if (!Array.isArray(visitor.activeDates)) {
      visitor.activeDates = [];
      dirty = true;
    }
    if (visitor.activeDates.length === 0 && visitor.firstEnteredAt && VALID_DATE_RE.test(visitor.firstEnteredAt.slice(0, 10))) {
      visitor.activeDates.push(visitor.firstEnteredAt.slice(0, 10));
      dirty = true;
    }
    if (recordActiveToday) {
      const dates = new Set(sanitizeActiveDates(visitor.activeDates));
      if (!dates.has(todayStr)) {
        dates.add(todayStr);
        visitor.activeDates = Array.from(dates).sort();
        dirty = true;
      }
    }
  }

  const rawDates = user
    ? user.activeDates || []
    : visitor
    ? visitor.activeDates || []
    : recordActiveToday
    ? [todayStr]
    : [];

  const streak = computeDailyStreakStats(rawDates, todayStr);

  if (dirty) {
    persistStore();
  }

  return { streak };
}

function touchUserActiveDay(user: StoredUser, localDate?: unknown) {
  const todayStr = normalizeLocalDate(localDate);
  const dates = new Set(sanitizeActiveDates(user.activeDates));
  if (!dates.has(todayStr)) {
    dates.add(todayStr);
    user.activeDates = Array.from(dates).sort();
  }
}

function computeAggregate(condition: InterfaceCondition): ConditionAggregate {
  const sessions = store.sessions.filter((s) => s.interfaceMode === condition);
  const surveys = store.surveys.filter((s) => s.interfaceMode === condition);
  const delayed = store.delayedAssessments.filter((d) => d.interfaceMode === condition);

  const sessionCount = sessions.length;
  const avgAccuracyPct =
    sessionCount > 0
      ? Number(
          (
            sessions.reduce((acc, s) => acc + (s.questionsAnswered > 0 ? (s.correctCount / s.questionsAnswered) * 100 : 0), 0) /
            sessionCount
          ).toFixed(1)
        )
      : 0;
  const avgTimeOnTaskSeconds =
    sessionCount > 0
      ? Number((sessions.reduce((acc, s) => acc + s.timeOnTaskSeconds, 0) / sessionCount).toFixed(1))
      : 0;
  const avgTaskVelocitySeconds =
    sessionCount > 0
      ? Number((sessions.reduce((acc, s) => acc + s.taskVelocitySeconds, 0) / sessionCount).toFixed(2))
      : 0;

  const avgInterestScore =
    surveys.length > 0
      ? Number((surveys.reduce((acc, s) => acc + s.interestMean, 0) / surveys.length).toFixed(2))
      : null;
  const avgCompetenceScore =
    surveys.length > 0
      ? Number((surveys.reduce((acc, s) => acc + s.competenceMean, 0) / surveys.length).toFixed(2))
      : null;

  const avgDelayedRetentionPct =
    delayed.length > 0
      ? Number((delayed.reduce((acc, d) => acc + d.retentionScorePct, 0) / delayed.length).toFixed(1))
      : null;

  return {
    condition,
    sessionCount,
    avgAccuracyPct,
    avgTimeOnTaskSeconds,
    avgTaskVelocitySeconds,
    avgInterestScore,
    avgCompetenceScore,
    delayedCount: delayed.length,
    avgDelayedRetentionPct,
  };
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const attempts = [
    { model: 'gemini-4-hydrogen', delayMs: 0 },
    { model: 'gemini-3.1-flash-lite', delayMs: 400 },
    { model: 'gemini-4-hydrogen', delayMs: 1200 },
  ];
  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const { model, delayMs } = attempts[i];
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    try {
      return await ai.models.generateContent({
        ...params,
        model,
      });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('high demand') ||
        msg.includes('overloaded');
      if (!isRetryable) {
        throw err;
      }
      console.warn(`Model ${model} busy/unavailable (attempt ${i + 1}/${attempts.length}), retrying...`);
    }
  }
  const lastMsg = lastError instanceof Error ? lastError.message : String(lastError);
  if (lastMsg.includes('503') || lastMsg.includes('UNAVAILABLE') || lastMsg.includes('high demand')) {
    throw new Error('The reviewer service is temporarily busy due to high traffic. Please wait a few seconds and try again.');
  }
  throw lastError;
}

function cleanJsonResponse(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  // Auth routes
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const body = req.body as {
      name?: string;
      email?: string;
      password?: string;
      section?: string;
      role?: string;
    };
    const name = (body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const section = (body.section || 'General Cohort').trim();
    const role = body.role === 'researcher' ? 'researcher' : 'student';

    if (name.length < 2 || !email.includes('@') || password.length < 6) {
      res.status(400).json({ error: 'Provide a valid name, email, and password (min 6 characters).' });
      return;
    }
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const newUser: StoredUser = {
      id: `usr_${crypto.randomUUID().slice(0, 12)}`,
      name: name.slice(0, 80),
      email,
      section: section.slice(0, 60),
      role,
      passwordSalt: salt,
      passwordHash: hashPassword(password, salt),
      preferences: { ...DEFAULT_PREFS },
      respondentProfile: null,
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);
    store.workspaces[newUser.id] = createDefaultWorkspace();
    persistStore();

    const token = signToken(newUser.id);
    res.cookie('recalllab_sid', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 1000 * 60 * 60 * 24 * 14,
    });
    res.status(201).json({ user: toPublicUser(newUser), token });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const user = store.users.find((u) => u.email === email && u.passwordSalt && u.passwordHash);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken(user.id);
    res.cookie('recalllab_sid', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 1000 * 60 * 60 * 24 * 14,
    });
    res.json({ user: toPublicUser(user), token });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    res.clearCookie('recalllab_sid', { path: '/' });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    const user = extractUser(req);
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  // Layout & Theme Customization
  app.put('/api/preferences', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Partial<LayoutPreferences>;
    const validThemes = [
      'arcade',
      'blue',
      'cyan',
      'emerald',
      'amber',
      'crimson',
      'daylight',
      'midnight',
      'sage',
      'nocturne',
    ];
    const validLayouts = ['sidebar', 'topbar'];
    const validDensity = ['comfortable', 'compact'];
    const validScales = ['standard', 'large'];

    user.preferences = {
      theme: validThemes.includes(body.theme || '') ? (body.theme as LayoutPreferences['theme']) : user.preferences.theme,
      layout: validLayouts.includes(body.layout || '') ? (body.layout as LayoutPreferences['layout']) : user.preferences.layout,
      density: validDensity.includes(body.density || '') ? (body.density as LayoutPreferences['density']) : user.preferences.density,
      fontScale: validScales.includes(body.fontScale || '') ? (body.fontScale as LayoutPreferences['fontScale']) : user.preferences.fontScale,
    };
    persistStore();
    res.json({ preferences: user.preferences });
  });

  // Respondent Profile Questionnaire (Prior Gamification Experience)
  app.post('/api/research/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Partial<RespondentProfile>;
    const condition: InterfaceCondition = body.assignedCondition === 'static' ? 'static' : 'arcade';
    const validFreq = ['never', 'rarely', 'monthly', 'weekly', 'daily'];
    const freq = validFreq.includes(body.gamificationFrequency || '')
      ? (body.gamificationFrequency as RespondentProfile['gamificationFrequency'])
      : 'weekly';

    user.respondentProfile = {
      studentIdCode: (body.studentIdCode || user.id).slice(0, 40),
      courseSection: (body.courseSection || user.section).slice(0, 60),
      assignedCondition: condition,
      priorPlatforms: Array.isArray(body.priorPlatforms)
        ? body.priorPlatforms.map((p) => String(p).slice(0, 40)).slice(0, 10)
        : [],
      gamificationFrequency: freq,
      weeklyStudyHours: String(body.weeklyStudyHours || '3-5 hours').slice(0, 40),
      updatedAt: new Date().toISOString(),
    };
    persistStore();
    res.json({ respondentProfile: user.respondentProfile });
  });

  // Review Activity Session Submission (Behavioral Engagement + Per-Question Timestamps)
  app.post('/api/research/sessions', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Partial<ReviewSessionRecord>;
    const questionsAnswered = Math.max(1, Number(body.questionsAnswered) || 1);
    const timeOnTaskSeconds = Math.max(1, Number(body.timeOnTaskSeconds) || 1);
    const taskVelocitySeconds = Number((timeOnTaskSeconds / questionsAnswered).toFixed(2));
    const completedAt = typeof body.completedAt === 'string' && body.completedAt ? new Date(body.completedAt) : new Date();
    const delayedUnlockAt = new Date(completedAt.getTime() + 24 * 60 * 60 * 1000);

    const sanitizedTimings = Array.isArray(body.questionTimings)
      ? body.questionTimings.slice(0, 60).map((t, index) => ({
          questionId: String(t.questionId || `q_${index + 1}`).slice(0, 80),
          questionNumber: typeof t.questionNumber === 'number' ? t.questionNumber : index + 1,
          prompt: typeof t.prompt === 'string' ? t.prompt.slice(0, 300) : undefined,
          selectedIndex: typeof t.selectedIndex === 'number' ? t.selectedIndex : null,
          correctIndex: typeof t.correctIndex === 'number' ? t.correctIndex : undefined,
          isCorrect: Boolean(t.isCorrect),
          elapsedSeconds: Math.max(0, Number(t.elapsedSeconds) || 0),
          timedOut: Boolean(t.timedOut),
          unanswered: typeof t.unanswered === 'boolean' ? t.unanswered : t.selectedIndex === null,
          startedAt: typeof t.startedAt === 'string' ? t.startedAt : undefined,
          endedAt: typeof t.endedAt === 'string' ? t.endedAt : undefined,
          pointsAwarded: typeof t.pointsAwarded === 'number' ? t.pointsAwarded : 0,
        }))
      : [];

    const timedOutCount =
      typeof body.timedOutCount === 'number'
        ? Math.max(0, body.timedOutCount)
        : sanitizedTimings.filter((t) => t.timedOut).length;
    const unansweredCount =
      typeof body.unansweredCount === 'number'
        ? Math.max(0, body.unansweredCount)
        : sanitizedTimings.filter((t) => t.unanswered || t.selectedIndex === null).length;

    const record: ReviewSessionRecord = {
      id: `ses_${crypto.randomUUID().slice(0, 12)}`,
      userId: user.id,
      userName: user.name,
      interfaceMode: body.interfaceMode === 'static' ? 'static' : 'arcade',
      topicId: String(body.topicId || 'all-topics').slice(0, 60),
      topicTitle: String(body.topicTitle || 'Comprehensive Review').slice(0, 100),
      questionsAnswered,
      correctCount: Math.min(questionsAnswered, Math.max(0, Number(body.correctCount) || 0)),
      unansweredCount,
      timedOutCount,
      scorePoints: Math.max(0, Number(body.scorePoints) || 0),
      maxStreak: Math.max(0, Number(body.maxStreak) || 0),
      timeOnTaskSeconds,
      taskVelocitySeconds,
      studyDurationSeconds:
        typeof body.studyDurationSeconds === 'number' ? Math.max(0, body.studyDurationSeconds) : undefined,
      lessonLockedDuringQuiz: Boolean(body.lessonLockedDuringQuiz),
      isStandardized30: Boolean(body.isStandardized30),
      participantCode: typeof body.participantCode === 'string' ? body.participantCode.trim().slice(0, 60) : undefined,
      assessmentForm: typeof body.assessmentForm === 'string' ? body.assessmentForm.trim().slice(0, 80) : undefined,
      questionTimings: sanitizedTimings,
      startedAt: typeof body.startedAt === 'string' ? body.startedAt : undefined,
      completedAt: completedAt.toISOString(),
      delayedUnlockAt: delayedUnlockAt.toISOString(),
    };

    store.sessions.unshift(record);
    const bodyWithMeta = req.body as { localDate?: string; visitorId?: string };
    const visitor =
      typeof bodyWithMeta.visitorId === 'string'
        ? store.visitors.find((v) => v.visitorId === bodyWithMeta.visitorId)
        : store.visitors.find((v) => v.userId === user.id);
    const { streak } = syncDailyStreak({
      user,
      visitor,
      localDate: bodyWithMeta.localDate,
      recordActiveToday: true,
    });
    persistStore();
    res.status(201).json({ session: record, streak });
  });

  app.get('/api/research/sessions', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sessions =
      user.role === 'researcher'
        ? store.sessions
        : store.sessions.filter((s) => s.userId === user.id);
    res.json({ sessions });
  });

  // Affective Engagement Survey Submission
  app.post('/api/research/surveys', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Partial<AffectiveSurveyRecord>;
    const interest = Array.isArray(body.interestItems) && body.interestItems.length === 3
      ? (body.interestItems.map((n) => Math.min(5, Math.max(1, Number(n) || 3))) as [number, number, number])
      : ([3, 3, 3] as [number, number, number]);
    const competence = Array.isArray(body.competenceItems) && body.competenceItems.length === 3
      ? (body.competenceItems.map((n) => Math.min(5, Math.max(1, Number(n) || 3))) as [number, number, number])
      : ([3, 3, 3] as [number, number, number]);

    const survey: AffectiveSurveyRecord = {
      id: `srv_${crypto.randomUUID().slice(0, 12)}`,
      sessionId: String(body.sessionId || ''),
      userId: user.id,
      interfaceMode: body.interfaceMode === 'static' ? 'static' : 'arcade',
      interestItems: interest,
      competenceItems: competence,
      interestMean: Number(((interest[0] + interest[1] + interest[2]) / 3).toFixed(2)),
      competenceMean: Number(((competence[0] + competence[1] + competence[2]) / 3).toFixed(2)),
      openFeedback: String(body.openFeedback || '').slice(0, 600),
      submittedAt: new Date().toISOString(),
    };

    store.surveys.unshift(survey);
    persistStore();
    res.status(201).json({ survey });
  });

  // 24-Hour Delayed Retention Assessment Submission
  app.post('/api/research/delayed-assessments', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Partial<DelayedAssessmentRecord>;
    const questionsAnswered = Math.max(1, Number(body.questionsAnswered) || 1);
    const correctCount = Math.min(questionsAnswered, Math.max(0, Number(body.correctCount) || 0));
    const timeOnTaskSeconds = Math.max(1, Number(body.timeOnTaskSeconds) || 1);

    const record: DelayedAssessmentRecord = {
      id: `del_${crypto.randomUUID().slice(0, 12)}`,
      sessionId: String(body.sessionId || ''),
      userId: user.id,
      interfaceMode: body.interfaceMode === 'static' ? 'static' : 'arcade',
      topicId: String(body.topicId || 'all-topics').slice(0, 60),
      questionsAnswered,
      correctCount,
      retentionScorePct: Number(((correctCount / questionsAnswered) * 100).toFixed(1)),
      timeOnTaskSeconds,
      taskVelocitySeconds: Number((timeOnTaskSeconds / questionsAnswered).toFixed(2)),
      hoursSinceReview: Number(body.hoursSinceReview) || 0,
      isDemoUnlock: Boolean(body.isDemoUnlock),
      completedAt: new Date().toISOString(),
    };

    store.delayedAssessments.unshift(record);
    persistStore();
    res.status(201).json({ assessment: record });
  });

  // Research Summary & Aggregated Telemetry
  app.get('/api/research/summary', (req: AuthedRequest, res: Response) => {
    const user = extractUser(req);
    const userId = user?.id;
    res.json({
      userSessions: userId ? store.sessions.filter((s) => s.userId === userId) : [],
      userSurveys: userId ? store.surveys.filter((s) => s.userId === userId) : [],
      userDelayedAssessments: userId ? store.delayedAssessments.filter((d) => d.userId === userId) : [],
      aggregates: {
        arcade: computeAggregate('arcade'),
        static: computeAggregate('static'),
        totalParticipants: new Set(store.sessions.map((s) => s.userId)).size,
      },
    });
  });

  // CSV Export for SPSS / Statistical Analysis (scoped to caller unless researcher role)
  app.get('/api/research/export.csv', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const scopedSessions =
      user.role === 'researcher' ? store.sessions : store.sessions.filter((s) => s.userId === user.id);
    const headers = [
      'SessionID',
      'ParticipantID',
      'ParticipantCode',
      'ParticipantName',
      'AssessmentForm',
      'InterfaceMode',
      'TopicID',
      'Standardized30',
      'StudyDurationSeconds',
      'LessonLockedDuringQuiz',
      'QuestionsAnswered',
      'CorrectCount',
      'UnansweredCount',
      'TimedOutCount',
      'ImmediateAccuracyPct',
      'ArcadeScorePoints',
      'MaxStreak',
      'TimeOnTaskSeconds',
      'TaskVelocitySecPerQ',
      'SessionStartedAt',
      'CompletedAt',
    ];
    const rows = scopedSessions.map((s) => {
      const accuracy = s.questionsAnswered > 0 ? ((s.correctCount / s.questionsAnswered) * 100).toFixed(1) : '0';
      const timedOut = s.timedOutCount ?? s.questionTimings.filter((t) => t.timedOut).length;
      const unanswered = s.unansweredCount ?? s.questionTimings.filter((t) => t.unanswered || t.selectedIndex === null).length;
      return [
        s.id,
        s.userId,
        s.participantCode ?? '',
        s.userName,
        s.assessmentForm ?? '',
        s.interfaceMode,
        s.topicId,
        s.isStandardized30 ? 'yes' : 'no',
        s.studyDurationSeconds ?? '',
        s.lessonLockedDuringQuiz ? 'yes' : 'no',
        s.questionsAnswered,
        s.correctCount,
        unanswered,
        timedOut,
        accuracy,
        s.scorePoints,
        s.maxStreak,
        s.timeOnTaskSeconds,
        s.taskVelocitySeconds,
        s.startedAt ?? '',
        s.completedAt,
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(',');
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="capstone_engagement_retention_data.csv"');
    res.send([headers.join(','), ...rows].join('\n'));
  });

  // Per-Question Timestamp CSV Export (scoped to caller unless researcher role)
  app.get('/api/research/timings.csv', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const scopedSessions =
      user.role === 'researcher' ? store.sessions : store.sessions.filter((s) => s.userId === user.id);
    const headers = [
      'SessionID',
      'ParticipantID',
      'ParticipantCode',
      'ParticipantName',
      'AssessmentForm',
      'TopicTitle',
      'QuestionNumber',
      'QuestionID',
      'QuestionStartedAt',
      'QuestionEndedAt',
      'ResponseTimeSeconds',
      'SelectedIndex',
      'IsCorrect',
      'TimedOut',
      'Unanswered',
      'PointsAwarded',
    ];
    const rows: string[] = [];
    for (const s of scopedSessions) {
      s.questionTimings.forEach((t, idx) => {
        rows.push(
          [
            s.id,
            s.userId,
            s.participantCode ?? '',
            s.userName,
            s.assessmentForm ?? '',
            s.topicTitle,
            t.questionNumber ?? idx + 1,
            t.questionId,
            t.startedAt ?? '',
            t.endedAt ?? '',
            t.elapsedSeconds,
            t.selectedIndex ?? '',
            t.isCorrect ? 'yes' : 'no',
            t.timedOut ? 'yes' : 'no',
            t.unanswered || t.selectedIndex === null ? 'yes' : 'no',
            t.pointsAwarded ?? 0,
          ]
            .map((val) => `"${String(val).replace(/"/g, '""')}"`)
            .join(',')
        );
      });
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_timestamps_log.csv"');
    res.send([headers.join(','), ...rows].join('\n'));
  });

  // Activity Tracking for Student & Guest Visits + Guest Quiz Scores
  app.post('/api/activity/ping', (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      visitorId?: string;
      section?: string;
      isEntry?: boolean;
      localDate?: string;
    };
    const rawVisitorId = typeof body.visitorId === 'string' ? body.visitorId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId)) {
      res.status(400).json({ error: 'Invalid visitor identifier.' });
      return;
    }

    const allowedSections = new Set([
      'overview',
      'study',
      'review',
      'customize',
      'faq',
      'researchers',
      'about',
    ]);
    const section = typeof body.section === 'string' && allowedSections.has(body.section) ? body.section : 'overview';
    const user = extractUser(req);
    const nowIso = new Date().toISOString();
    const todayStr = normalizeLocalDate(body.localDate);

    let existing = store.visitors.find((v) => v.visitorId === rawVisitorId);
    if (!existing && user) {
      existing = store.visitors.find((v) => v.userId === user.id);
    }

    if (existing) {
      const prevTime = new Date(existing.lastActiveAt).getTime();
      const minutesSinceLast = Number.isFinite(prevTime) ? (Date.now() - prevTime) / (1000 * 60) : 0;
      if (body.isEntry || minutesSinceLast > 30) {
        existing.visitCount += 1;
      }
      existing.visitorId = rawVisitorId;
      existing.lastActiveAt = nowIso;
      existing.currentSection = section;
      if (!existing.pagesVisited.includes(section)) {
        existing.pagesVisited = [...existing.pagesVisited, section].slice(0, 12);
      }
      if (user) {
        existing.userId = user.id;
        existing.displayName = user.name;
        existing.email = user.email;
        existing.section = user.section;
      }
    } else {
      existing = {
        visitorId: rawVisitorId,
        userId: user?.id,
        displayName: user ? user.name : `Guest Visitor (${rawVisitorId.slice(-6).toUpperCase()})`,
        email: user?.email,
        section: user?.section,
        firstEnteredAt: nowIso,
        lastActiveAt: nowIso,
        currentSection: section,
        visitCount: 1,
        pagesVisited: [section],
        activeDates: [todayStr],
      };
      store.visitors.unshift(existing);
      if (store.visitors.length > 600) {
        store.visitors = store.visitors.slice(0, 600);
      }
    }

    const { streak } = syncDailyStreak({
      user,
      visitor: existing,
      localDate: todayStr,
      recordActiveToday: true,
    });

    persistStore();
    res.json({ ok: true, streak });
  });

  app.get('/api/progress/streak', (req: AuthedRequest, res: Response) => {
    const user = extractUser(req);
    const rawVisitorId = typeof req.query.visitorId === 'string' ? req.query.visitorId.trim() : '';
    const validVisitorId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId) ? rawVisitorId : '';
    const localDate = typeof req.query.localDate === 'string' ? req.query.localDate : undefined;
    const todayStr = normalizeLocalDate(localDate);

    let visitor = validVisitorId ? store.visitors.find((v) => v.visitorId === validVisitorId) : undefined;
    if (!visitor && user) {
      visitor = store.visitors.find((v) => v.userId === user.id);
    }

    if (!user && !visitor && validVisitorId) {
      const nowIso = new Date().toISOString();
      visitor = {
        visitorId: validVisitorId,
        displayName: `Guest Visitor (${validVisitorId.slice(-6).toUpperCase()})`,
        firstEnteredAt: nowIso,
        lastActiveAt: nowIso,
        currentSection: 'study',
        visitCount: 1,
        pagesVisited: ['study'],
        activeDates: [todayStr],
      };
      store.visitors.unshift(visitor);
    }

    const { streak } = syncDailyStreak({
      user,
      visitor,
      localDate: todayStr,
      recordActiveToday: true,
    });

    res.json({ streak });
  });

  app.post('/api/activity/guest-session', (req: AuthedRequest, res: Response) => {
    if (extractUser(req)) {
      res.status(400).json({ error: 'Authenticated sessions should use /api/research/sessions.' });
      return;
    }

    const body = req.body as Partial<ReviewSessionRecord> & { visitorId?: string };
    const rawVisitorId = typeof body.visitorId === 'string' ? body.visitorId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId)) {
      res.status(400).json({ error: 'Invalid visitor identifier.' });
      return;
    }

    const questionsAnswered = Math.min(100, Math.max(1, Number(body.questionsAnswered) || 1));
    const correctCount = Math.min(questionsAnswered, Math.max(0, Number(body.correctCount) || 0));
    const timeOnTaskSeconds = Math.min(14400, Math.max(1, Number(body.timeOnTaskSeconds) || 1));
    const taskVelocitySeconds = Number((timeOnTaskSeconds / questionsAnswered).toFixed(2));
    const completedAt =
      typeof body.completedAt === 'string' && body.completedAt ? new Date(body.completedAt) : new Date();
    const delayedUnlockAt = new Date(completedAt.getTime() + 24 * 60 * 60 * 1000);
    const participantCode =
      typeof body.participantCode === 'string' ? body.participantCode.trim().slice(0, 60) : '';
    const displayLabel = participantCode
      ? `${participantCode} (Guest)`
      : `Guest Visitor (${rawVisitorId.slice(-6).toUpperCase()})`;

    const sanitizedTimings = Array.isArray(body.questionTimings)
      ? body.questionTimings.slice(0, 60).map((t, index) => ({
          questionId: String(t.questionId || `q_${index + 1}`).slice(0, 80),
          questionNumber: typeof t.questionNumber === 'number' ? t.questionNumber : index + 1,
          prompt: typeof t.prompt === 'string' ? t.prompt.slice(0, 300) : undefined,
          selectedIndex: typeof t.selectedIndex === 'number' ? t.selectedIndex : null,
          correctIndex: typeof t.correctIndex === 'number' ? t.correctIndex : undefined,
          isCorrect: Boolean(t.isCorrect),
          elapsedSeconds: Math.max(0, Number(t.elapsedSeconds) || 0),
          timedOut: Boolean(t.timedOut),
          unanswered: typeof t.unanswered === 'boolean' ? t.unanswered : t.selectedIndex === null,
          startedAt: typeof t.startedAt === 'string' ? t.startedAt : undefined,
          endedAt: typeof t.endedAt === 'string' ? t.endedAt : undefined,
          pointsAwarded: typeof t.pointsAwarded === 'number' ? t.pointsAwarded : 0,
        }))
      : [];

    const record: ReviewSessionRecord = {
      id: `ses_${crypto.randomUUID().slice(0, 12)}`,
      userId: `guest:${rawVisitorId}`,
      userName: displayLabel,
      interfaceMode: body.interfaceMode === 'static' ? 'static' : 'arcade',
      topicId: String(body.topicId || 'all-topics').slice(0, 60),
      topicTitle: String(body.topicTitle || 'Comprehensive Review').slice(0, 100),
      questionsAnswered,
      correctCount,
      unansweredCount:
        typeof body.unansweredCount === 'number'
          ? Math.max(0, body.unansweredCount)
          : sanitizedTimings.filter((t) => t.unanswered || t.selectedIndex === null).length,
      timedOutCount:
        typeof body.timedOutCount === 'number'
          ? Math.max(0, body.timedOutCount)
          : sanitizedTimings.filter((t) => t.timedOut).length,
      scorePoints: Math.max(0, Number(body.scorePoints) || 0),
      maxStreak: Math.max(0, Number(body.maxStreak) || 0),
      timeOnTaskSeconds,
      taskVelocitySeconds,
      studyDurationSeconds:
        typeof body.studyDurationSeconds === 'number' ? Math.max(0, body.studyDurationSeconds) : undefined,
      lessonLockedDuringQuiz: Boolean(body.lessonLockedDuringQuiz),
      isStandardized30: Boolean(body.isStandardized30),
      participantCode: participantCode || undefined,
      assessmentForm: typeof body.assessmentForm === 'string' ? body.assessmentForm.trim().slice(0, 80) : undefined,
      questionTimings: sanitizedTimings,
      startedAt: typeof body.startedAt === 'string' ? body.startedAt : undefined,
      completedAt: completedAt.toISOString(),
      delayedUnlockAt: delayedUnlockAt.toISOString(),
    };

    store.sessions.unshift(record);

    let existingVisitor = store.visitors.find((v) => v.visitorId === rawVisitorId);
    const nowIso = new Date().toISOString();
    const localDate = (body as { localDate?: string }).localDate;
    if (existingVisitor) {
      existingVisitor.lastActiveAt = nowIso;
      if (participantCode && existingVisitor.displayName.startsWith('Guest Visitor')) {
        existingVisitor.displayName = displayLabel;
      }
    } else {
      existingVisitor = {
        visitorId: rawVisitorId,
        displayName: displayLabel,
        firstEnteredAt: nowIso,
        lastActiveAt: nowIso,
        currentSection: 'review',
        visitCount: 1,
        pagesVisited: ['review'],
        activeDates: [normalizeLocalDate(localDate)],
      };
      store.visitors.unshift(existingVisitor);
    }

    const { streak } = syncDailyStreak({
      visitor: existingVisitor,
      localDate,
      recordActiveToday: true,
    });

    persistStore();
    res.status(201).json({ ok: true, id: record.id, streak });
  });

  // Hidden Researcher Records Portal Authentication & Records API
  app.get('/api/researcher/portal/status', (req: Request, res: Response) => {
    const envPasscode = (process.env.RESEARCHER_ACCESS_KEY || '').trim();
    const configured = Boolean(envPasscode) || Boolean(store.researcherAuth?.hash);
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authenticated = Boolean(token && verifyResearcherToken(token));
    res.json({
      configured,
      envConfigured: Boolean(envPasscode),
      authenticated,
    });
  });

  app.post('/api/researcher/portal/setup', (req: Request, res: Response) => {
    const envPasscode = (process.env.RESEARCHER_ACCESS_KEY || '').trim();
    if (envPasscode || store.researcherAuth?.hash) {
      res.status(409).json({ error: 'Researcher passcode is already configured.' });
      return;
    }

    const body = req.body as { passcode?: string };
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Choose a researcher passcode between 8 and 128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    store.researcherAuth = {
      salt,
      hash: hashPassword(passcode, salt),
      createdAt: new Date().toISOString(),
    };
    persistStore();

    res.status(201).json({ token: signResearcherToken() });
  });

  app.post('/api/researcher/portal/unlock', (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkResearcherRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many incorrect passcode attempts. Please wait 15 minutes and try again.' });
      return;
    }

    const body = req.body as { passcode?: string };
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Please enter the researcher passcode.' });
      return;
    }

    const envPasscode = (process.env.RESEARCHER_ACCESS_KEY || '').trim();
    let valid = false;
    if (envPasscode) {
      valid = timingSafeStringEqual(passcode, envPasscode);
    } else if (store.researcherAuth?.salt && store.researcherAuth?.hash) {
      valid = verifyPassword(passcode, store.researcherAuth.salt, store.researcherAuth.hash);
    } else {
      res.status(400).json({ error: 'Researcher passcode is not set up yet.' });
      return;
    }

    if (!valid) {
      recordResearcherFailedAttempt(clientIp);
      res.status(401).json({ error: 'Incorrect researcher passcode.' });
      return;
    }

    researcherUnlockAttempts.delete(clientIp);
    res.json({ token: signResearcherToken() });
  });

  app.get('/api/researcher/records', requireResearcherPortal, (_req: Request, res: Response) => {
    const userById = new Map(store.users.map((u) => [u.id, u]));
    const visitorByUserId = new Map<string, VisitorActivityRecord>();
    const guestVisitors: VisitorActivityRecord[] = [];

    for (const v of store.visitors) {
      if (v.userId && userById.has(v.userId)) {
        const prev = visitorByUserId.get(v.userId);
        if (!prev || new Date(v.lastActiveAt).getTime() > new Date(prev.lastActiveAt).getTime()) {
          visitorByUserId.set(v.userId, v);
        }
      } else if (!v.userId) {
        guestVisitors.push(v);
      }
    }

    const toQuizRecord = (s: ReviewSessionRecord): ResearcherQuizRecord => {
      const owner = userById.get(s.userId);
      const isRegistered = Boolean(owner);
      const accuracyPct =
        s.questionsAnswered > 0 ? Number(((s.correctCount / s.questionsAnswered) * 100).toFixed(1)) : 0;
      return {
        id: s.id,
        userId: s.userId,
        studentName: owner ? owner.name : s.userName,
        studentType: isRegistered ? 'registered' : 'guest',
        section: owner ? owner.section : 'Guest Session',
        participantCode: s.participantCode || '',
        assessmentForm: s.assessmentForm || 'Practice Quiz',
        topicId: s.topicId,
        topicTitle: s.topicTitle,
        questionsAnswered: s.questionsAnswered,
        correctCount: s.correctCount,
        accuracyPct,
        scorePoints: s.scorePoints,
        maxStreak: s.maxStreak,
        timeOnTaskSeconds: s.timeOnTaskSeconds,
        interfaceMode: s.interfaceMode,
        completedAt: s.completedAt,
      };
    };

    const allQuizRecords: ResearcherQuizRecord[] = store.sessions
      .map(toQuizRecord)
      .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

    const studentRecords: ResearcherStudentRecord[] = [];
    let totalStudyLogsCount = 0;

    for (const u of store.users) {
      const visitor = visitorByUserId.get(u.id);
      const userSessions = allQuizRecords.filter((q) => q.userId === u.id);
      const ws = store.workspaces[u.id];

      const flashcardsKnown = ws ? ws.flashcards.filter((c) => c.known).length : 0;
      const pomodoroSessions = ws ? ws.pomodoroLogs.length : 0;
      const pomodoroMinutes = ws ? ws.pomodoroLogs.reduce((acc, p) => acc + (p.focusMinutes || 0), 0) : 0;
      const feynmanCount = ws ? ws.feynmanNotes.length : 0;
      const blurtingCount = ws ? ws.blurtingEntries.length : 0;
      const recall321Count = ws ? ws.recall321Entries.length : 0;
      const reviewerGuidesCount = ws ? ws.reviewerGuides.length : 0;
      const customTopicsCount = ws ? ws.customTopics.length : 0;

      totalStudyLogsCount +=
        flashcardsKnown + pomodoroSessions + feynmanCount + blurtingCount + recall321Count + reviewerGuidesCount;

      const latestSessionAt = userSessions[0]?.completedAt;
      const lastActiveAt = [visitor?.lastActiveAt, latestSessionAt, u.createdAt]
        .filter((d): d is string => Boolean(d))
        .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];

      const avgAcc =
        userSessions.length > 0
          ? Number(
              (userSessions.reduce((acc, s) => acc + s.accuracyPct, 0) / userSessions.length).toFixed(1)
            )
          : null;
      const bestAcc =
        userSessions.length > 0 ? Math.max(...userSessions.map((s) => s.accuracyPct)) : null;

      const userStreakInfo = computeDailyStreakStats(
        u.activeDates && u.activeDates.length > 0
          ? u.activeDates
          : visitor?.activeDates || [u.createdAt.slice(0, 10)],
        new Date().toISOString().slice(0, 10)
      );

      studentRecords.push({
        recordId: u.id,
        studentType: 'registered',
        name: u.name,
        email: u.email,
        section: u.section || '11 - Cross-Track 2',
        createdAt: visitor?.firstEnteredAt || u.createdAt,
        lastActiveAt,
        currentSection: visitor?.currentSection || 'overview',
        visitCount: visitor?.visitCount ?? 1,
        pagesVisited: visitor?.pagesVisited ?? ['overview'],
        quizzesCompleted: userSessions.length,
        averageAccuracyPct: avgAcc,
        bestAccuracyPct: bestAcc,
        bestScorePoints: userSessions.length > 0 ? Math.max(...userSessions.map((s) => s.scorePoints)) : 0,
        bestStreak: userSessions.length > 0 ? Math.max(...userSessions.map((s) => s.maxStreak)) : 0,
        totalTimeOnTaskSeconds: Number(
          userSessions.reduce((acc, s) => acc + s.timeOnTaskSeconds, 0).toFixed(1)
        ),
        dailyStreakDays: userStreakInfo.currentStreakDays,
        bestDailyStreakDays: userStreakInfo.bestDailyStreakDays,
        totalActiveDays: userStreakInfo.totalActiveDays,
        studyProgress: {
          flashcardsTotal: ws ? ws.flashcards.length : 0,
          flashcardsKnown,
          pomodoroSessions,
          pomodoroMinutes,
          feynmanCount,
          blurtingCount,
          recall321Count,
          reviewerGuidesCount,
          customTopicsCount,
        },
        recentSessions: userSessions.slice(0, 15),
        reviewerTitles: ws ? ws.reviewerGuides.slice(0, 10).map((g) => g.title) : [],
      });
    }

    const handledGuestIds = new Set<string>();
    for (const gv of guestVisitors) {
      const guestUserId = `guest:${gv.visitorId}`;
      handledGuestIds.add(guestUserId);
      const guestSessions = allQuizRecords.filter((q) => q.userId === guestUserId);
      const avgAcc =
        guestSessions.length > 0
          ? Number(
              (guestSessions.reduce((acc, s) => acc + s.accuracyPct, 0) / guestSessions.length).toFixed(1)
            )
          : null;
      const bestAcc =
        guestSessions.length > 0 ? Math.max(...guestSessions.map((s) => s.accuracyPct)) : null;

      const guestStreakInfo = computeDailyStreakStats(
        gv.activeDates && gv.activeDates.length > 0 ? gv.activeDates : [gv.firstEnteredAt.slice(0, 10)],
        new Date().toISOString().slice(0, 10)
      );

      studentRecords.push({
        recordId: gv.visitorId,
        studentType: 'guest',
        name: gv.displayName,
        email: '—',
        section: 'Guest Mode',
        createdAt: gv.firstEnteredAt,
        lastActiveAt: gv.lastActiveAt,
        currentSection: gv.currentSection,
        visitCount: gv.visitCount,
        pagesVisited: gv.pagesVisited,
        quizzesCompleted: guestSessions.length,
        averageAccuracyPct: avgAcc,
        bestAccuracyPct: bestAcc,
        bestScorePoints: guestSessions.length > 0 ? Math.max(...guestSessions.map((s) => s.scorePoints)) : 0,
        bestStreak: guestSessions.length > 0 ? Math.max(...guestSessions.map((s) => s.maxStreak)) : 0,
        totalTimeOnTaskSeconds: Number(
          guestSessions.reduce((acc, s) => acc + s.timeOnTaskSeconds, 0).toFixed(1)
        ),
        dailyStreakDays: guestStreakInfo.currentStreakDays,
        bestDailyStreakDays: guestStreakInfo.bestDailyStreakDays,
        totalActiveDays: guestStreakInfo.totalActiveDays,
        studyProgress: {
          flashcardsTotal: 0,
          flashcardsKnown: 0,
          pomodoroSessions: 0,
          pomodoroMinutes: 0,
          feynmanCount: 0,
          blurtingCount: 0,
          recall321Count: 0,
          reviewerGuidesCount: 0,
          customTopicsCount: 0,
        },
        recentSessions: guestSessions.slice(0, 15),
        reviewerTitles: [],
      });
    }

    for (const q of allQuizRecords) {
      if (q.studentType === 'guest' && !handledGuestIds.has(q.userId)) {
        handledGuestIds.add(q.userId);
        const guestSessions = allQuizRecords.filter((s) => s.userId === q.userId);
        const avgAcc = Number(
          (guestSessions.reduce((acc, s) => acc + s.accuracyPct, 0) / guestSessions.length).toFixed(1)
        );
        studentRecords.push({
          recordId: q.userId,
          studentType: 'guest',
          name: q.studentName,
          email: '—',
          section: 'Guest Mode',
          createdAt: guestSessions[guestSessions.length - 1].completedAt,
          lastActiveAt: guestSessions[0].completedAt,
          currentSection: 'review',
          visitCount: 1,
          pagesVisited: ['review'],
          quizzesCompleted: guestSessions.length,
          averageAccuracyPct: avgAcc,
          bestAccuracyPct: Math.max(...guestSessions.map((s) => s.accuracyPct)),
          bestScorePoints: Math.max(...guestSessions.map((s) => s.scorePoints)),
          bestStreak: Math.max(...guestSessions.map((s) => s.maxStreak)),
          totalTimeOnTaskSeconds: Number(
            guestSessions.reduce((acc, s) => acc + s.timeOnTaskSeconds, 0).toFixed(1)
          ),
          studyProgress: {
            flashcardsTotal: 0,
            flashcardsKnown: 0,
            pomodoroSessions: 0,
            pomodoroMinutes: 0,
            feynmanCount: 0,
            blurtingCount: 0,
            recall321Count: 0,
            reviewerGuidesCount: 0,
            customTopicsCount: 0,
          },
          recentSessions: guestSessions.slice(0, 15),
          reviewerTitles: [],
        });
      }
    }

    studentRecords.sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
    );

    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const activeLast24hCount = studentRecords.filter(
      (r) => new Date(r.lastActiveAt).getTime() >= cutoff24h
    ).length;

    const avgAllAccuracy =
      allQuizRecords.length > 0
        ? Number(
            (allQuizRecords.reduce((acc, q) => acc + q.accuracyPct, 0) / allQuizRecords.length).toFixed(1)
          )
        : null;

    const payload: ResearcherRecordsResponse = {
      summary: {
        totalPeopleEntered: studentRecords.length,
        registeredStudentsCount: studentRecords.filter((r) => r.studentType === 'registered').length,
        guestVisitorsCount: studentRecords.filter((r) => r.studentType === 'guest').length,
        activeLast24hCount,
        totalQuizSessions: allQuizRecords.length,
        averageAccuracyPct: avgAllAccuracy,
        totalStudyLogsCount,
      },
      studentRecords,
      quizSessions: allQuizRecords,
    };

    res.json(payload);
  });

  // Study Suite Workspace Persistence
  app.get('/api/study/workspace', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    res.json({ workspace: ws });
  });

  app.post('/api/study/flashcards', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as Partial<FlashcardItem>;
    const card: FlashcardItem = {
      id: `fc_${crypto.randomUUID().slice(0, 10)}`,
      topicId: String(body.topicId || 'custom').slice(0, 50),
      front: String(body.front || '').trim().slice(0, 240),
      back: String(body.back || '').trim().slice(0, 600),
      known: false,
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewAt: new Date().toISOString(),
    };
    if (!card.front || !card.back) {
      res.status(400).json({ error: 'Front and back text are required.' });
      return;
    }
    ws.flashcards.unshift(card);
    persistStore();
    res.status(201).json({ card });
  });

  app.put('/api/study/flashcards/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const idx = ws.flashcards.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Flashcard not found.' });
      return;
    }
    const existing = ws.flashcards[idx];
    const body = req.body as Partial<FlashcardItem> & { localDate?: string; visitorId?: string };
    ws.flashcards[idx] = {
      ...existing,
      front: typeof body.front === 'string' ? body.front.slice(0, 240) : existing.front,
      back: typeof body.back === 'string' ? body.back.slice(0, 600) : existing.back,
      known: typeof body.known === 'boolean' ? body.known : existing.known,
      intervalDays: typeof body.intervalDays === 'number' ? body.intervalDays : existing.intervalDays,
      easeFactor: typeof body.easeFactor === 'number' ? body.easeFactor : existing.easeFactor,
      repetitions: typeof body.repetitions === 'number' ? body.repetitions : existing.repetitions,
      nextReviewAt: typeof body.nextReviewAt === 'string' ? body.nextReviewAt : existing.nextReviewAt,
      lastReviewedAt: typeof body.lastReviewedAt === 'string' ? body.lastReviewedAt : existing.lastReviewedAt,
    };

    const validVisitorId =
      typeof body.visitorId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.visitorId.trim())
        ? body.visitorId.trim()
        : undefined;
    const visitor = validVisitorId
      ? store.visitors.find((v) => v.visitorId === validVisitorId)
      : undefined;

    const { streak } = syncDailyStreak({
      user: req.authUser!,
      visitor,
      localDate: body.localDate,
      recordActiveToday: true,
    });
    persistStore();
    res.json({ card: ws.flashcards[idx], streak });
  });

  app.delete('/api/study/flashcards/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    ws.flashcards = ws.flashcards.filter((c) => c.id !== req.params.id);
    persistStore();
    res.json({ ok: true });
  });

  app.post('/api/study/feynman', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as Partial<FeynmanEntry> & { localDate?: string; visitorId?: string };
    const entry: FeynmanEntry = {
      id: `fey_${crypto.randomUUID().slice(0, 10)}`,
      topicTitle: String(body.topicTitle || 'Untitled Concept').slice(0, 120),
      simpleExplanation: String(body.simpleExplanation || '').slice(0, 2000),
      identifiedGaps: String(body.identifiedGaps || '').slice(0, 1500),
      analogyRefinement: String(body.analogyRefinement || '').slice(0, 1500),
      updatedAt: new Date().toISOString(),
    };
    ws.feynmanNotes.unshift(entry);
    const validVisitorId =
      typeof body.visitorId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.visitorId.trim())
        ? body.visitorId.trim()
        : undefined;
    const visitor = validVisitorId
      ? store.visitors.find((v) => v.visitorId === validVisitorId)
      : undefined;
    const { streak } = syncDailyStreak({
      user: req.authUser!,
      visitor,
      localDate: body.localDate,
      recordActiveToday: true,
    });
    persistStore();
    res.status(201).json({ entry, streak });
  });

  app.post('/api/study/blurting', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as Partial<BlurtingEntry> & { localDate?: string; visitorId?: string };
    const entry: BlurtingEntry = {
      id: `blt_${crypto.randomUUID().slice(0, 10)}`,
      topicId: String(body.topicId || 'genmath').slice(0, 50),
      topicTitle: String(body.topicTitle || 'Study Topic').slice(0, 120),
      recalledText: String(body.recalledText || '').slice(0, 4000),
      durationSeconds: Math.max(1, Number(body.durationSeconds) || 1),
      matchedTermsCount: Math.max(0, Number(body.matchedTermsCount) || 0),
      totalTermsCount: Math.max(1, Number(body.totalTermsCount) || 1),
      createdAt: new Date().toISOString(),
    };
    ws.blurtingEntries.unshift(entry);
    const validVisitorId =
      typeof body.visitorId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.visitorId.trim())
        ? body.visitorId.trim()
        : undefined;
    const visitor = validVisitorId
      ? store.visitors.find((v) => v.visitorId === validVisitorId)
      : undefined;
    const { streak } = syncDailyStreak({
      user: req.authUser!,
      visitor,
      localDate: body.localDate,
      recordActiveToday: true,
    });
    persistStore();
    res.status(201).json({ entry, streak });
  });

  app.put('/api/study/chunks', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as { chunkGroups?: ChunkGroup[] };
    if (Array.isArray(body.chunkGroups)) {
      ws.chunkGroups = body.chunkGroups.slice(0, 24);
      touchUserActiveDay(req.authUser!);
      persistStore();
    }
    res.json({ chunkGroups: ws.chunkGroups });
  });

  app.post('/api/study/recall321', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as Partial<Recall321Entry> & { localDate?: string; visitorId?: string };
    const entry: Recall321Entry = {
      id: `r321_${crypto.randomUUID().slice(0, 10)}`,
      topicTitle: String(body.topicTitle || 'Study Session').slice(0, 120),
      takeaways: Array.isArray(body.takeaways) && body.takeaways.length === 3
        ? [String(body.takeaways[0]), String(body.takeaways[1]), String(body.takeaways[2])]
        : ['', '', ''],
      connections: Array.isArray(body.connections) && body.connections.length === 2
        ? [String(body.connections[0]), String(body.connections[1])]
        : ['', ''],
      question: String(body.question || '').slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    ws.recall321Entries.unshift(entry);
    const validVisitorId =
      typeof body.visitorId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.visitorId.trim())
        ? body.visitorId.trim()
        : undefined;
    const visitor = validVisitorId
      ? store.visitors.find((v) => v.visitorId === validVisitorId)
      : undefined;
    const { streak } = syncDailyStreak({
      user: req.authUser!,
      visitor,
      localDate: body.localDate,
      recordActiveToday: true,
    });
    persistStore();
    res.status(201).json({ entry, streak });
  });

  app.post('/api/study/pomodoro', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as Partial<PomodoroLog> & { localDate?: string; visitorId?: string };
    const entry: PomodoroLog = {
      id: `pom_${crypto.randomUUID().slice(0, 10)}`,
      label: String(body.label || 'Focus Block').slice(0, 100),
      focusMinutes: Math.max(1, Number(body.focusMinutes) || 25),
      completedAt: new Date().toISOString(),
    };
    ws.pomodoroLogs.unshift(entry);
    const validVisitorId =
      typeof body.visitorId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.visitorId.trim())
        ? body.visitorId.trim()
        : undefined;
    const visitor = validVisitorId
      ? store.visitors.find((v) => v.visitorId === validVisitorId)
      : undefined;
    const { streak } = syncDailyStreak({
      user: req.authUser!,
      visitor,
      localDate: body.localDate,
      recordActiveToday: true,
    });
    persistStore();
    res.status(201).json({ entry, streak });
  });

  app.put('/api/study/visual-nodes', requireAuth, (req: AuthedRequest, res: Response) => {
    const ws = ensureWorkspace(req.authUser!.id);
    const body = req.body as { visualNodes?: VisualConceptNode[] };
    if (Array.isArray(body.visualNodes)) {
      ws.visualNodes = body.visualNodes.slice(0, 30);
      persistStore();
    }
    res.json({ visualNodes: ws.visualNodes });
  });

  // Import Teacher PDF, Notes, or Paper/Notebook Photos via Gemini API (Server-Side)
  app.post('/api/materials/import', async (req: AuthedRequest, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      title?: string;
      text?: string;
      linkUrl?: string;
      pdfBase64?: string;
      fileName?: string;
      images?: { data?: string; mimeType?: string; name?: string }[];
    };

    const rawText = (body.text || '').trim();
    const rawLinkUrl = (body.linkUrl || '').trim();
    let pdfBase64 = (body.pdfBase64 || '').trim();
    let rawImages = Array.isArray(body.images)
      ? body.images
          .filter((img) => typeof img?.data === 'string' && img.data.trim().length > 0)
          .slice(0, 4)
      : [];
    let fetchedLinkText = '';
    let linkHostTitle = '';

    if (rawLinkUrl) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawLinkUrl);
      } catch {
        res.status(400).json({ error: 'Please enter a valid web link starting with http:// or https://.' });
        return;
      }

      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'Only http:// and https:// links are supported.' });
        return;
      }

      const host = parsedUrl.hostname.toLowerCase();
      const isPrivateHost =
        host === 'localhost' ||
        host === '::1' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^0\.0\.0\.0$/.test(host) ||
        /^169\.254\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host);

      if (isPrivateHost) {
        res.status(400).json({ error: 'Private or local network links are not allowed.' });
        return;
      }

      // Normalize Google Drive / Docs / Slides / Sheets & Dropbox share URLs to direct download/export URLs
      let fetchTargetUrl = parsedUrl.toString();
      const isGoogleDriveOrDocs = host === 'drive.google.com' || host === 'docs.google.com';

      if (host === 'drive.google.com') {
        const fileMatch = parsedUrl.pathname.match(/\/file\/d\/([^/]+)/);
        const openId = parsedUrl.searchParams.get('id');
        const driveId = fileMatch?.[1] || openId;
        if (driveId) {
          fetchTargetUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}&confirm=t`;
        }
      } else if (host === 'docs.google.com') {
        const docMatch = parsedUrl.pathname.match(/\/(document|presentation|spreadsheets)\/d\/([^/]+)/);
        if (docMatch) {
          const [, kind, docId] = docMatch;
          if (kind === 'document') {
            fetchTargetUrl = `https://docs.google.com/document/d/${encodeURIComponent(docId)}/export?format=txt`;
          } else if (kind === 'presentation') {
            fetchTargetUrl = `https://docs.google.com/presentation/d/${encodeURIComponent(docId)}/export/pdf`;
          } else if (kind === 'spreadsheets') {
            fetchTargetUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(docId)}/export?format=csv`;
          }
        }
      } else if (host.endsWith('dropbox.com')) {
        parsedUrl.searchParams.set('dl', '1');
        fetchTargetUrl = parsedUrl.toString();
      }

      linkHostTitle = parsedUrl.hostname.replace(/^www\./, '');

      try {
        const linkRes = await fetch(fetchTargetUrl, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(12000),
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,text/plain,application/pdf,image/*;q=0.9,*/*;q=0.5',
          },
        });

        const finalUrl = (linkRes.url || fetchTargetUrl).toLowerCase();
        if (finalUrl.includes('accounts.google.com')) {
          res.status(400).json({
            error:
              'This Google Drive/Docs link is private or restricted. Change Share access to "Anyone with the link" and try again, or download it as a PDF and upload it directly.',
          });
          return;
        }

        if (!linkRes.ok) {
          if (linkRes.status === 401 || linkRes.status === 403) {
            res.status(400).json({
              error: isGoogleDriveOrDocs
                ? `This Google Drive/Docs link is restricted (status ${linkRes.status}). Set Share access to "Anyone with the link" (Viewer) and try again, or download the file as a PDF and upload it directly.`
                : `This link requires login or blocked access (status ${linkRes.status}). Make it public or download it as a PDF and upload it directly.`,
            });
          } else {
            res.status(400).json({
              error: `Could not open that link (status ${linkRes.status}). Try downloading it as a PDF or copying and pasting the text.`,
            });
          }
          return;
        }

        const ctype = (linkRes.headers.get('content-type') || '').toLowerCase();
        const buf = Buffer.from(await linkRes.arrayBuffer());
        const startsWithPdf = buf.subarray(0, 5).toString('utf8') === '%PDF-';

        if ((ctype.includes('application/pdf') || startsWithPdf) && !pdfBase64) {
          if (buf.byteLength > 8 * 1024 * 1024) {
            res.status(400).json({ error: 'Linked PDF is larger than 8 MB. Please download and upload a smaller section.' });
            return;
          }
          pdfBase64 = buf.toString('base64');
        } else if (ctype.startsWith('image/')) {
          if (buf.byteLength > 8 * 1024 * 1024) {
            res.status(400).json({ error: 'Linked image is larger than 8 MB. Please upload a smaller photo.' });
            return;
          }
          if (rawImages.length < 4) {
            rawImages = [
              ...rawImages,
              {
                name: linkHostTitle,
                mimeType: ctype.split(';')[0].trim(),
                data: buf.toString('base64'),
              },
            ];
          }
        } else if (
          ctype.includes('application/vnd.openxmlformats-officedocument') ||
          ctype.includes('application/msword') ||
          ctype.includes('application/octet-stream')
        ) {
          res.status(400).json({
            error: 'That link points to a Word/Office or binary file. Please export or save it as a PDF and upload it directly.',
          });
          return;
        } else if (ctype.includes('text/plain') || ctype.includes('text/csv') || ctype.includes('text/markdown')) {
          const plain = buf.toString('utf8').trim();
          if (!plain || plain.length < 20) {
            res.status(400).json({ error: 'That linked file appears empty. Please upload a PDF/photo or paste the notes directly.' });
            return;
          }
          fetchedLinkText = plain.slice(0, 45000);
        } else {
          const html = buf.toString('utf8').slice(0, 250000);
          if (isGoogleDriveOrDocs && /accounts\.google\.com|Sign in\s*-\s*Google Accounts|You need access/i.test(html)) {
            res.status(400).json({
              error:
                'This Google Drive/Docs link is private or restricted. Change Share access to "Anyone with the link" and try again, or download it as a PDF and upload it directly.',
            });
            return;
          }
          const cleaned = html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/\s+/g, ' ')
            .trim();
          if (!cleaned || cleaned.length < 40) {
            res.status(400).json({
              error: 'That link did not return readable study text (it may require login or JavaScript). Please upload a PDF/photo or paste the notes directly.',
            });
            return;
          }
          fetchedLinkText = cleaned.slice(0, 45000);
        }
      } catch {
        res.status(400).json({
          error: 'Unable to fetch that link right now. Please upload a PDF/photo or paste the text directly.',
        });
        return;
      }
    }

    const customTitle = (body.title || body.fileName || rawImages[0]?.name || linkHostTitle || '').trim();

    if (!rawText && !pdfBase64 && rawImages.length === 0 && !fetchedLinkText) {
      res.status(400).json({
        error: 'Upload notebook/paper photos, a PDF file, a public study link, or paste your notes to generate a reviewer.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const instructionPrompt = [
        'Analyze the provided study material (photos of handwritten/printed papers or notebook pages, PDF document, webpage/link text, and/or pasted notes) and act like an experienced, encouraging high school / college reviewer explaining the lesson clearly so the student genuinely understands it before an exam.',
        customTitle ? `Preferred lesson title: "${customTitle}".` : '',
        'Requirements:',
        '1. reviewerSummary: Write a clear, engaging 3-5 sentence overview summarizing what these notes cover and why it matters.',
        '2. conceptExplanations: Break the material down into 3-6 logical sections/topics as an actual reviewer would teach them. For each section provide: heading, simpleExplanation (clear, conversational plain-language walkthrough reading any handwriting/diagrams/formulas shown), keyTakeaway (one-line must-remember rule), and exampleOrAnalogy (practical real-life example or memory hook).',
        '3. keyDefinitions: List 5-8 important terms, formulas, or vocabulary items with crisp definitions.',
        '4. examTips: List 3-5 practical study tips, common mistakes to avoid, or likely quiz questions based on the material.',
        '5. extractedContext: Provide a faithful clean transcription/outline of the core facts from the uploaded images/PDF/link/notes (up to 1500 chars) to support follow-up tutor Q&A.',
        '6. Also build a complete practice kit: 8-10 keyTerms, 1-2 clozePassages (with [term] inside textWithBrackets matching blanks array), 6 flashcards, 5 multiple-choice questions (4 choices, correctIndex 0-3, explanation, plus delayedEquivalentPrompt, 4 delayedChoices, delayedCorrectIndex 0-3), 2 chunkGroups, and 4 visualNodes (node 0 root, others linked via parentIndex).',
      ]
        .filter(Boolean)
        .join('\n');

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      for (const img of rawImages) {
        const mimeType = img.mimeType && img.mimeType.startsWith('image/') ? img.mimeType : 'image/jpeg';
        parts.push({
          inlineData: {
            mimeType,
            data: String(img.data).trim(),
          },
        });
      }
      if (pdfBase64) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: pdfBase64,
          },
        });
      }
      if (fetchedLinkText) {
        parts.push({ text: `Study Material from Link (${rawLinkUrl}):\n${fetchedLinkText}` });
      }
      if (rawText) {
        parts.push({ text: `Student / Teacher Notes:\n${rawText.slice(0, 60000)}` });
      }
      parts.push({ text: instructionPrompt });

      const response = await generateWithFallback(ai, {
        contents: { parts },
        config: {
          systemInstruction:
            'You are an expert student tutor and exam reviewer. Read handwritten notebook photos, printed worksheets, PDFs, and notes carefully, then summarize and explain concepts clearly in plain language grounded strictly in the provided material.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: [
              'title',
              'subtitle',
              'reviewerSummary',
              'conceptExplanations',
              'keyDefinitions',
              'examTips',
              'extractedContext',
              'keyTerms',
              'clozePassages',
              'flashcards',
              'questions',
            ],
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              reviewerSummary: { type: Type.STRING },
              conceptExplanations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['heading', 'simpleExplanation', 'keyTakeaway'],
                  properties: {
                    heading: { type: Type.STRING },
                    simpleExplanation: { type: Type.STRING },
                    keyTakeaway: { type: Type.STRING },
                    exampleOrAnalogy: { type: Type.STRING },
                  },
                },
              },
              keyDefinitions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['term', 'definition'],
                  properties: {
                    term: { type: Type.STRING },
                    definition: { type: Type.STRING },
                  },
                },
              },
              examTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              extractedContext: { type: Type.STRING },
              keyTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
              clozePassages: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['title', 'textWithBrackets', 'blanks'],
                  properties: {
                    title: { type: Type.STRING },
                    textWithBrackets: { type: Type.STRING },
                    blanks: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              flashcards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['front', 'back'],
                  properties: {
                    front: { type: Type.STRING },
                    back: { type: Type.STRING },
                  },
                },
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['prompt', 'choices', 'correctIndex', 'explanation'],
                  properties: {
                    prompt: { type: Type.STRING },
                    choices: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                    delayedEquivalentPrompt: { type: Type.STRING },
                    delayedChoices: { type: Type.ARRAY, items: { type: Type.STRING } },
                    delayedCorrectIndex: { type: Type.INTEGER },
                  },
                },
              },
              chunks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    mnemonic: { type: Type.STRING },
                    items: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              visualNodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    category: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    parentIndex: { type: Type.INTEGER },
                  },
                },
              },
            },
          },
        },
      });

      const rawJson = cleanJsonResponse(response.text || '{}');
      const parsed = JSON.parse(rawJson) as {
        title?: string;
        subtitle?: string;
        reviewerSummary?: string;
        conceptExplanations?: {
          heading?: string;
          simpleExplanation?: string;
          keyTakeaway?: string;
          exampleOrAnalogy?: string;
        }[];
        keyDefinitions?: { term?: string; definition?: string }[];
        examTips?: string[];
        extractedContext?: string;
        keyTerms?: string[];
        clozePassages?: { title?: string; textWithBrackets?: string; blanks?: string[] }[];
        flashcards?: { front?: string; back?: string }[];
        questions?: {
          prompt?: string;
          choices?: string[];
          correctIndex?: number;
          explanation?: string;
          delayedEquivalentPrompt?: string;
          delayedChoices?: string[];
          delayedCorrectIndex?: number;
        }[];
        chunks?: { title?: string; mnemonic?: string; items?: string[] }[];
        visualNodes?: { label?: string; category?: string; summary?: string; parentIndex?: number }[];
      };

      const topicId = `imp_${crypto.randomUUID().slice(0, 8)}`;
      const topicTitle = (parsed.title || customTitle || 'Uploaded Study Reviewer').slice(0, 100);
      const sourceParts: string[] = [];
      if (rawImages.length > 0) {
        sourceParts.push(`${rawImages.length} ${rawImages.length === 1 ? 'Photo' : 'Photos'}`);
      }
      if (pdfBase64) sourceParts.push('PDF');
      if (rawLinkUrl) sourceParts.push('Link');
      if (rawText) sourceParts.push('Notes');
      const sourceLabel = sourceParts.join(' + ') || 'Study Notes';

      const summaryText = (parsed.reviewerSummary || rawText.slice(0, 500) || fetchedLinkText.slice(0, 500)).slice(0, 1800);

      const topic: StudyTopic = {
        id: topicId,
        title: topicTitle,
        subtitle: (parsed.subtitle || `Generated from ${sourceLabel}`).slice(0, 140),
        referenceSummary: summaryText,
        keyTerms: (parsed.keyTerms || []).map((k) => String(k).trim()).filter(Boolean).slice(0, 12),
        clozePassages: (parsed.clozePassages || []).slice(0, 3).map((cp, idx) => ({
          id: `${topicId}_cloze_${idx}`,
          title: String(cp.title || `${topicTitle} Recall ${idx + 1}`).slice(0, 100),
          text: String(cp.textWithBrackets || ''),
          blanks: Array.isArray(cp.blanks) ? cp.blanks.map(String) : [],
        })),
      };

      const reviewerGuide: ReviewerGuide = {
        id: `rev_${crypto.randomUUID().slice(0, 8)}`,
        topicId,
        title: topicTitle,
        sourceLabel,
        summary: summaryText,
        conceptExplanations: (parsed.conceptExplanations || []).slice(0, 8).map((ce, idx) => ({
          heading: String(ce.heading || `Concept ${idx + 1}`).slice(0, 120),
          simpleExplanation: String(ce.simpleExplanation || '').slice(0, 1400),
          keyTakeaway: String(ce.keyTakeaway || '').slice(0, 400),
          exampleOrAnalogy: ce.exampleOrAnalogy ? String(ce.exampleOrAnalogy).slice(0, 500) : undefined,
        })).filter((c) => c.simpleExplanation),
        keyDefinitions: (parsed.keyDefinitions || []).slice(0, 10).map((kd) => ({
          term: String(kd.term || '').slice(0, 120),
          definition: String(kd.definition || '').slice(0, 500),
        })).filter((kd) => kd.term && kd.definition),
        examTips: (parsed.examTips || []).slice(0, 6).map((t) => String(t).slice(0, 400)).filter(Boolean),
        extractedContext: String(parsed.extractedContext || rawText.slice(0, 1500) || summaryText).slice(0, 2500),
        createdAt: new Date().toISOString(),
      };

      const questions: StudyQuestion[] = (parsed.questions || []).slice(0, 8).map((q, idx) => {
        const choices = Array.isArray(q.choices) && q.choices.length >= 2 ? q.choices.slice(0, 4).map(String) : ['Option A', 'Option B', 'Option C', 'Option D'];
        const delayedChoices =
          Array.isArray(q.delayedChoices) && q.delayedChoices.length >= 2
            ? q.delayedChoices.slice(0, 4).map(String)
            : choices;
        return {
          id: `${topicId}_q_${idx}`,
          topicId,
          topicTitle,
          prompt: String(q.prompt || ''),
          choices,
          correctIndex: Math.min(choices.length - 1, Math.max(0, Number(q.correctIndex) || 0)),
          explanation: String(q.explanation || ''),
          delayedEquivalentPrompt: String(q.delayedEquivalentPrompt || q.prompt || ''),
          delayedChoices,
          delayedCorrectIndex: Math.min(delayedChoices.length - 1, Math.max(0, Number(q.delayedCorrectIndex) || 0)),
        };
      });

      const flashcards: FlashcardItem[] = (parsed.flashcards || []).slice(0, 10).map((fc, idx) => ({
        id: `${topicId}_fc_${idx}`,
        topicId,
        front: String(fc.front || '').slice(0, 240),
        back: String(fc.back || '').slice(0, 600),
        known: false,
        intervalDays: 1,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: new Date().toISOString(),
      })).filter((fc) => fc.front && fc.back);

      const chunkGroups: ChunkGroup[] = (parsed.chunks || []).slice(0, 4).map((ch, idx) => ({
        id: `${topicId}_chk_${idx}`,
        title: String(ch.title || `${topicTitle} Chunk ${idx + 1}`).slice(0, 100),
        mnemonic: String(ch.mnemonic || 'Key Group').slice(0, 100),
        items: Array.isArray(ch.items) ? ch.items.map(String).slice(0, 6) : [],
        accentTone: idx % 2 === 0 ? 'blue' : 'emerald',
      }));

      const rawNodes = (parsed.visualNodes || []).slice(0, 6);
      const nodeIds = rawNodes.map((_, idx) => `${topicId}_vn_${idx}`);
      const positions = [
        { x: 50, y: 20 },
        { x: 22, y: 54 },
        { x: 50, y: 54 },
        { x: 78, y: 54 },
        { x: 35, y: 84 },
        { x: 65, y: 84 },
      ];
      const visualNodes: VisualConceptNode[] = rawNodes.map((vn, idx) => {
        const pIdx = typeof vn.parentIndex === 'number' && vn.parentIndex >= 0 && vn.parentIndex < idx ? vn.parentIndex : idx > 0 ? 0 : -1;
        return {
          id: nodeIds[idx],
          label: String(vn.label || `Concept ${idx + 1}`).slice(0, 50),
          category: String(vn.category || topicTitle).slice(0, 40),
          x: positions[idx]?.x ?? 50,
          y: positions[idx]?.y ?? 50,
          summary: String(vn.summary || '').slice(0, 300),
          parentId: pIdx >= 0 ? nodeIds[pIdx] : undefined,
        };
      });

      const user = extractUser(req);
      if (user) {
        const ws = ensureWorkspace(user.id);
        ws.reviewerGuides.unshift(reviewerGuide);
        ws.customTopics.unshift(topic);
        ws.customQuestions.unshift(...questions);
        ws.flashcards.unshift(...flashcards);
        ws.chunkGroups.unshift(...chunkGroups);
        if (visualNodes.length > 0) {
          ws.visualNodes = visualNodes;
        }
        persistStore();
      }

      res.status(201).json({
        reviewerGuide,
        topic,
        questions,
        flashcards,
        chunkGroups,
        visualNodes,
      });
    } catch (err) {
      console.error('Gemini material import error:', err);
      const message = err instanceof Error ? err.message : 'Failed to process lesson material.';
      res.status(502).json({ error: `Could not process lesson material: ${message}` });
    }
  });

  // Follow-up Reviewer Tutor Explanation Endpoint
  app.post('/api/materials/reviewer/ask', async (req: AuthedRequest, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      title?: string;
      summary?: string;
      extractedContext?: string;
      question?: string;
    };

    const question = (body.question || '').trim();
    if (!question) {
      res.status(400).json({ error: 'Enter a question about your uploaded notes or photo.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const contextPrompt = [
        `Lesson / Reviewer Title: ${String(body.title || 'Student Notes').slice(0, 120)}`,
        body.summary ? `Summary: ${String(body.summary).slice(0, 1500)}` : '',
        body.extractedContext ? `Source Notes Context: ${String(body.extractedContext).slice(0, 3000)}` : '',
        `Student Question: ${question.slice(0, 800)}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await generateWithFallback(ai, {
        contents: contextPrompt,
        config: {
          systemInstruction:
            'You are a friendly, clear Grade 11 study reviewer and tutor. Answer the student question directly in plain language using step-by-step explanations and a short concrete example when helpful. Keep the response focused and easy to study from.',
        },
      });

      res.json({
        answer: (response.text || 'Could not generate an explanation. Please try rephrasing your question.').trim(),
      });
    } catch (err) {
      console.error('Gemini reviewer follow-up error:', err);
      const message = err instanceof Error ? err.message : 'Unable to answer follow-up question.';
      res.status(502).json({ error: message });
    }
  });

  // Generate Additional Multiple-Choice Practice Questions up to 30-50 Questions
  app.post('/api/materials/quiz/generate', async (req: AuthedRequest, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      topicId?: string;
      topicTitle?: string;
      contextText?: string;
      count?: number;
      existingPrompts?: string[];
    };

    const topicId = String(body.topicId || 'all').slice(0, 60);
    const topicTitle = String(body.topicTitle || 'Grade 11 Review').slice(0, 120);
    const contextText = String(body.contextText || '').trim().slice(0, 12000);
    const requestedCount = Math.min(50, Math.max(1, Number(body.count) || 20));
    const existingPrompts = Array.isArray(body.existingPrompts)
      ? body.existingPrompts.map((p) => String(p).trim().toLowerCase()).filter(Boolean)
      : [];

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const batchSizes: number[] = [];
      let remaining = requestedCount;
      while (remaining > 0) {
        const size = Math.min(18, remaining);
        batchSizes.push(size);
        remaining -= size;
      }

      const focusAngles = [
        'core definitions, key terminology, and foundational concepts',
        'applied real-world scenarios, problem solving, and cause-and-effect reasoning',
        'comparing and contrasting concepts, edge cases, and common exam traps',
      ];

      const batchResults = await Promise.all(
        batchSizes.map(async (batchCount, batchIdx) => {
          const prompt = [
            `Generate exactly ${batchCount} unique multiple-choice practice exam questions for the topic: "${topicTitle}".`,
            contextText ? `Reference study material:\n${contextText}` : '',
            `Batch focus (${batchIdx + 1}/${batchSizes.length}): emphasize ${focusAngles[batchIdx % focusAngles.length]}.`,
            existingPrompts.length > 0
              ? `Do NOT repeat or closely paraphrase any of these existing questions:\n- ${existingPrompts.slice(0, 25).join('\n- ')}`
              : '',
            'Each question must have exactly 4 distinct answer choices, correctIndex (0 to 3), and a clear 1-2 sentence explanation.',
          ]
            .filter(Boolean)
            .join('\n\n');

          const response = await generateWithFallback(ai, {
            contents: prompt,
            config: {
              systemInstruction:
                'You are an expert Grade 11 teacher and exam writer. Produce accurate, non-repetitive, exam-grade multiple-choice questions with concise explanations.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                required: ['questions'],
                properties: {
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['prompt', 'choices', 'correctIndex', 'explanation'],
                      properties: {
                        prompt: { type: Type.STRING },
                        choices: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          });

          const parsed = JSON.parse(cleanJsonResponse(response.text || '{}')) as {
            questions?: {
              prompt?: string;
              choices?: string[];
              correctIndex?: number;
              explanation?: string;
            }[];
          };
          return Array.isArray(parsed.questions) ? parsed.questions : [];
        })
      );

      const seenPrompts = new Set(existingPrompts);
      const generated: StudyQuestion[] = [];
      for (const batch of batchResults) {
        for (const q of batch) {
          const promptText = String(q.prompt || '').trim();
          const norm = promptText.toLowerCase();
          if (!promptText || seenPrompts.has(norm)) continue;
          seenPrompts.add(norm);
          const choices =
            Array.isArray(q.choices) && q.choices.length >= 2
              ? q.choices.slice(0, 4).map(String)
              : ['Option A', 'Option B', 'Option C', 'Option D'];
          const correctIdx = Math.min(choices.length - 1, Math.max(0, Number(q.correctIndex) || 0));
          generated.push({
            id: `gen_${crypto.randomUUID().slice(0, 8)}`,
            topicId,
            topicTitle,
            prompt: promptText,
            choices,
            correctIndex: correctIdx,
            explanation: String(q.explanation || 'Review the core concept from this lesson.'),
            delayedEquivalentPrompt: promptText,
            delayedChoices: choices,
            delayedCorrectIndex: correctIdx,
          });
          if (generated.length >= requestedCount) break;
        }
        if (generated.length >= requestedCount) break;
      }

      const user = extractUser(req);
      if (user && generated.length > 0) {
        const ws = ensureWorkspace(user.id);
        ws.customQuestions.unshift(...generated);
        persistStore();
      }

      res.status(201).json({ questions: generated });
    } catch (err) {
      console.error('Gemini quiz expansion error:', err);
      const message = err instanceof Error ? err.message : 'Unable to generate extra practice questions.';
      res.status(502).json({ error: message });
    }
  });

  // Ensure Express body-parser / API errors always return JSON instead of HTML
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        status === 413
          ? 'Uploaded file is too large. Please try a smaller PDF (under 8 MB) or fewer photos.'
          : err instanceof Error
          ? err.message
          : 'Unexpected server error.';
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RecallLab capstone server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
