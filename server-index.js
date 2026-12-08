import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { db, initializeDatabase } from './server-db.js';
import {
  SESSION_COOKIE_NAME,
  authRateLimiter,
  createSessionToken,
  hashPassword,
  sanitizeUser,
  securityHeaders,
  verifyPassword,
  verifySessionToken,
} from './server-security.js';
import {
  computeEmployeeWorkloads,
  generateAIInsights,
  recommendAssigneesForTask,
} from './server-aiEngine.js';

initializeDatabase();

export const app = express();
const PORT = Number(process.env.PORT || 3001);
const IS_PROD = process.env.NODE_ENV === 'production';

app.use(securityHeaders);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Helper: create notification
function notifyUser(userId, title, message, type = 'task') {
  db.prepare(
    'INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(userId, title, message, type, new Date().toISOString());
}

function notifyManagers(title, message, type = 'report') {
  const managers = db.prepare("SELECT id FROM users WHERE role = 'manager' AND is_active = 1").all();
  for (const m of managers) {
    notifyUser(m.id, title, message, type);
  }
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidIsoDate(val) {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

// Auth Middleware
function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').get(payload.uid);
  if (!user) {
    return res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
  }
  req.user = sanitizeUser(user);
  return next();
}

function requireManager(req, res, next) {
  if (!req.user || req.user.role !== 'manager') {
    return res.status(403).json({ error: 'Access denied. Manager permissions required.' });
  }
  return next();
}

function setAuthCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD && process.env.ALLOW_INSECURE_COOKIE !== 'true',
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

// ==================== AUTH ROUTES ====================
const loginLimiter = authRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 30 });

app.post('/api/auth/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  if (!isValidEmail(email) || typeof password !== 'string' || password.length < 1) {
    return res.status(400).json({ error: 'Please provide a valid email address and password.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = createSessionToken(user);
  setAuthCookie(res, token);
  return res.json({ user: sanitizeUser(user) });
});

app.post('/api/auth/register', loginLimiter, (req, res) => {
  const {
    name,
    email,
    password,
    role = 'employee',
    job_title = 'Team Member',
    department = 'Operations',
    skills = '',
  } = req.body || {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }
  if (!['employee', 'manager'].includes(role)) {
    return res.status(400).json({ error: 'Role must be employee or manager.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = hashPassword(password);
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO users (email, password_hash, role, name, job_title, department, avatar_url, weekly_capacity_hours, skills, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      email.trim().toLowerCase(),
      passwordHash,
      role,
      name.trim(),
      String(job_title).trim() || (role === 'manager' ? 'Team Manager' : 'Team Specialist'),
      String(department).trim() || 'Operations',
      '/avatar-default.svg',
      40,
      String(skills).trim(),
      createdAt
    );

  const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
  notifyUser(
    newUser.id,
    'Welcome to FLOWOPS',
    'Your workspace is ready. Check your dashboard to review priorities and update your profile.',
    'task'
  );

  const token = createSessionToken(newUser);
  setAuthCookie(res, token);
  return res.status(201).json({ user: sanitizeUser(newUser) });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

// ==================== PROFILE ROUTE ====================
app.patch('/api/profile', requireAuth, (req, res) => {
  const { name, job_title, department, bio, skills, phone, location, avatar_url, currentPassword, newPassword } =
    req.body || {};

  if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2)) {
    return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  }

  const currentUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  let nextPasswordHash = currentUser.password_hash;

  if (newPassword) {
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    if (!currentPassword || !verifyPassword(currentPassword, currentUser.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    nextPasswordHash = hashPassword(newPassword);
  }

  db.prepare(`
    UPDATE users
    SET name = ?, job_title = ?, department = ?, bio = ?, skills = ?, phone = ?, location = ?, avatar_url = ?, password_hash = ?
    WHERE id = ?
  `).run(
    name !== undefined ? name.trim() : currentUser.name,
    job_title !== undefined ? String(job_title).trim() : currentUser.job_title,
    department !== undefined ? String(department).trim() : currentUser.department,
    bio !== undefined ? String(bio).trim() : currentUser.bio,
    skills !== undefined ? String(skills).trim() : currentUser.skills,
    phone !== undefined ? String(phone).trim() : currentUser.phone,
    location !== undefined ? String(location).trim() : currentUser.location,
    avatar_url !== undefined ? String(avatar_url).trim() : currentUser.avatar_url,
    nextPasswordHash,
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  return res.json({ user: sanitizeUser(updated) });
});

// ==================== EMPLOYEES (MANAGER ONLY) ====================
app.get('/api/employees', requireAuth, requireManager, (req, res) => {
  const workloads = computeEmployeeWorkloads();
  return res.json({ employees: workloads });
});

app.post('/api/employees', requireAuth, requireManager, (req, res) => {
  const {
    name,
    email,
    password = 'Employee@123',
    job_title,
    department,
    weekly_capacity_hours = 40,
    skills = '',
    location = '',
    phone = '',
  } = req.body || {};

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Employee name is required (at least 2 characters).' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'A valid employee email is required.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Initial password must be at least 8 characters.' });
  }
  if (!job_title || !department) {
    return res.status(400).json({ error: 'Job title and department are required.' });
  }
  const capacity = Number(weekly_capacity_hours);
  if (Number.isNaN(capacity) || capacity < 5 || capacity > 80) {
    return res.status(400).json({ error: 'Weekly capacity must be between 5 and 80 hours.' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (exists) {
    return res.status(409).json({ error: 'An employee with this email already exists.' });
  }

  const result = db
    .prepare(`
      INSERT INTO users (email, password_hash, role, name, job_title, department, avatar_url, weekly_capacity_hours, skills, location, phone, created_at)
      VALUES (?, ?, 'employee', ?, ?, ?, '/avatar-default.svg', ?, ?, ?, ?, ?)
    `)
    .run(
      email.trim().toLowerCase(),
      hashPassword(password),
      name.trim(),
      String(job_title).trim(),
      String(department).trim(),
      capacity,
      String(skills).trim(),
      String(location).trim(),
      String(phone).trim(),
      new Date().toISOString()
    );

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
  notifyUser(
    created.id,
    'Added to FLOWOPS Team',
    `Manager ${req.user.name} added you to ${created.department} (${created.weekly_capacity_hours}h/week capacity).`,
    'task'
  );

  return res.status(201).json({ employee: sanitizeUser(created) });
});

app.patch('/api/employees/:id', requireAuth, requireManager, (req, res) => {
  const targetId = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'employee'").get(targetId);
  if (!existing) {
    return res.status(404).json({ error: 'Employee record not found.' });
  }

  const { name, job_title, department, weekly_capacity_hours, skills, location, phone, is_active } = req.body || {};
  const nextCap =
    weekly_capacity_hours !== undefined ? Number(weekly_capacity_hours) : existing.weekly_capacity_hours;
  if (Number.isNaN(nextCap) || nextCap < 5 || nextCap > 80) {
    return res.status(400).json({ error: 'Weekly capacity must be between 5 and 80 hours.' });
  }

  db.prepare(`
    UPDATE users
    SET name = ?, job_title = ?, department = ?, weekly_capacity_hours = ?, skills = ?, location = ?, phone = ?, is_active = ?
    WHERE id = ?
  `).run(
    name !== undefined ? String(name).trim() : existing.name,
    job_title !== undefined ? String(job_title).trim() : existing.job_title,
    department !== undefined ? String(department).trim() : existing.department,
    nextCap,
    skills !== undefined ? String(skills).trim() : existing.skills,
    location !== undefined ? String(location).trim() : existing.location,
    phone !== undefined ? String(phone).trim() : existing.phone,
    is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
    targetId
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  return res.json({ employee: sanitizeUser(updated) });
});

app.delete('/api/employees/:id', requireAuth, requireManager, (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' });
  }
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'employee'").get(targetId);
  if (!existing) {
    return res.status(404).json({ error: 'Employee record not found.' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  return res.json({ ok: true });
});

// ==================== TASKS ====================
app.get('/api/tasks', requireAuth, (req, res) => {
  const { status, priority, assigneeId, search } = req.query;
  let query = `
    SELECT t.*,
           u.name AS assignee_name, u.job_title AS assignee_title, u.department AS assignee_department, u.avatar_url AS assignee_avatar,
           m.name AS assigner_name
    FROM tasks t
    JOIN users u ON u.id = t.assigned_to
    JOIN users m ON m.id = t.assigned_by
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'employee') {
    query += ' AND t.assigned_to = ?';
    params.push(req.user.id);
  } else if (assigneeId) {
    query += ' AND t.assigned_to = ?';
    params.push(Number(assigneeId));
  }

  if (status && status !== 'All') {
    query += ' AND t.status = ?';
    params.push(status);
  }
  if (priority && priority !== 'All') {
    query += ' AND t.priority = ?';
    params.push(priority);
  }
  if (search && typeof search === 'string' && search.trim()) {
    query += ' AND (LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ? OR LOWER(u.name) LIKE ?)';
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term, term);
  }

  query += " ORDER BY CASE t.status WHEN 'Blocked' THEN 0 WHEN 'In Progress' THEN 1 WHEN 'Pending' THEN 2 ELSE 3 END, t.due_date ASC";

  const tasks = db.prepare(query).all(...params);
  return res.json({ tasks });
});

app.post('/api/tasks', requireAuth, requireManager, (req, res) => {
  const { title, description = '', assigned_to, priority = 'Medium', estimated_hours = 4, due_date } = req.body || {};

  if (!title || typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({ error: 'Task title must be at least 3 characters.' });
  }
  const assignee = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'employee' AND is_active = 1").get(Number(assigned_to));
  if (!assignee) {
    return res.status(400).json({ error: 'Please select a valid active employee.' });
  }
  if (!['Low', 'Medium', 'High', 'Urgent'].includes(priority)) {
    return res.status(400).json({ error: 'Invalid priority value.' });
  }
  const est = Number(estimated_hours);
  if (Number.isNaN(est) || est <= 0 || est > 120) {
    return res.status(400).json({ error: 'Estimated hours must be between 0.5 and 120.' });
  }
  if (!isValidIsoDate(due_date)) {
    return res.status(400).json({ error: 'Valid due date (YYYY-MM-DD) is required.' });
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO tasks (title, description, assigned_to, assigned_by, status, priority, estimated_hours, actual_hours, due_date, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'Pending', ?, ?, 0, ?, ?, ?)
    `)
    .run(title.trim(), String(description).trim(), assignee.id, req.user.id, priority, est, due_date, now, now);

  const created = db
    .prepare(`
      SELECT t.*, u.name AS assignee_name, u.job_title AS assignee_title, u.department AS assignee_department, u.avatar_url AS assignee_avatar
      FROM tasks t JOIN users u ON u.id = t.assigned_to WHERE t.id = ?
    `)
    .get(Number(result.lastInsertRowid));

  notifyUser(
    assignee.id,
    `New Task Assigned: ${created.title}`,
    `Priority: ${priority} · Est: ${est}h · Due: ${due_date}`,
    'task'
  );

  return res.status(201).json({ task: created });
});

app.patch('/api/tasks/:id', requireAuth, (req, res) => {
  const taskId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!existing) {
    return res.status(404).json({ error: 'Task not found.' });
  }

  if (req.user.role === 'employee' && existing.assigned_to !== req.user.id) {
    return res.status(403).json({ error: 'You can only update tasks assigned to you.' });
  }

  const { title, description, assigned_to, status, priority, estimated_hours, actual_hours, due_date, blocker_reason } =
    req.body || {};

  const validStatuses = ['Pending', 'In Progress', 'Blocked', 'Completed'];
  const nextStatus = status !== undefined ? status : existing.status;
  if (!validStatuses.includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid task status.' });
  }

  if (nextStatus === 'Blocked' && blocker_reason !== undefined && !String(blocker_reason).trim()) {
    return res.status(400).json({ error: 'Please specify a brief blocker reason when marking a task Blocked.' });
  }

  const now = new Date().toISOString();
  const completedAt =
    nextStatus === 'Completed' ? existing.completed_at || now : null;

  if (req.user.role === 'employee') {
    const nextActual = actual_hours !== undefined ? Number(actual_hours) : existing.actual_hours;
    if (Number.isNaN(nextActual) || nextActual < 0 || nextActual > 500) {
      return res.status(400).json({ error: 'Actual hours must be a non-negative number.' });
    }
    db.prepare(`
      UPDATE tasks
      SET status = ?, actual_hours = ?, blocker_reason = ?, completed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextStatus,
      nextActual,
      nextStatus === 'Blocked'
        ? String(blocker_reason ?? existing.blocker_reason).trim()
        : blocker_reason !== undefined
        ? String(blocker_reason).trim()
        : '',
      completedAt,
      now,
      taskId
    );

    if (nextStatus !== existing.status) {
      if (nextStatus === 'Blocked') {
        notifyManagers(
          `Task Blocked: ${existing.title}`,
          `${req.user.name} marked this task as Blocked${blocker_reason ? `: ${blocker_reason}` : '.'}`,
          'warning'
        );
      } else if (nextStatus === 'Completed') {
        notifyManagers(
          `Task Completed: ${existing.title}`,
          `${req.user.name} completed "${existing.title}".`,
          'task'
        );
      }
    }
  } else {
    // Manager full update (including redistribution)
    let nextAssignee = existing.assigned_to;
    if (assigned_to !== undefined && Number(assigned_to) !== existing.assigned_to) {
      const targetUser = db
        .prepare("SELECT * FROM users WHERE id = ? AND role = 'employee' AND is_active = 1")
        .get(Number(assigned_to));
      if (!targetUser) {
        return res.status(400).json({ error: 'Invalid target employee for reassignment.' });
      }
      nextAssignee = targetUser.id;
    }

    const nextPriority = priority !== undefined ? priority : existing.priority;
    if (!['Low', 'Medium', 'High', 'Urgent'].includes(nextPriority)) {
      return res.status(400).json({ error: 'Invalid priority.' });
    }
    const nextEst = estimated_hours !== undefined ? Number(estimated_hours) : existing.estimated_hours;
    if (Number.isNaN(nextEst) || nextEst <= 0 || nextEst > 120) {
      return res.status(400).json({ error: 'Estimated hours must be between 0.5 and 120.' });
    }
    const nextDue = due_date !== undefined ? due_date : existing.due_date;
    if (!isValidIsoDate(nextDue)) {
      return res.status(400).json({ error: 'Valid due date (YYYY-MM-DD) is required.' });
    }

    db.prepare(`
      UPDATE tasks
      SET title = ?, description = ?, assigned_to = ?, status = ?, priority = ?, estimated_hours = ?, actual_hours = ?, due_date = ?, blocker_reason = ?, completed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      title !== undefined ? String(title).trim() : existing.title,
      description !== undefined ? String(description).trim() : existing.description,
      nextAssignee,
      nextStatus,
      nextPriority,
      nextEst,
      actual_hours !== undefined ? Number(actual_hours) : existing.actual_hours,
      nextDue,
      blocker_reason !== undefined ? String(blocker_reason).trim() : existing.blocker_reason,
      completedAt,
      now,
      taskId
    );

    if (nextAssignee !== existing.assigned_to) {
      notifyUser(
        nextAssignee,
        `Task Reassigned to You: ${title || existing.title}`,
        `${req.user.name} assigned this ${nextEst}h task to you (due ${nextDue}).`,
        'task'
      );
      notifyUser(
        existing.assigned_to,
        `Workload Rebalanced: ${existing.title}`,
        `"${existing.title}" has been reassigned to help balance team capacity.`,
        'ai'
      );
    }
  }

  const updated = db
    .prepare(`
      SELECT t.*, u.name AS assignee_name, u.job_title AS assignee_title, u.department AS assignee_department, u.avatar_url AS assignee_avatar
      FROM tasks t JOIN users u ON u.id = t.assigned_to WHERE t.id = ?
    `)
    .get(taskId);
  return res.json({ task: updated });
});

app.delete('/api/tasks/:id', requireAuth, requireManager, (req, res) => {
  const taskId = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM tasks WHERE id = ?').get(taskId);
  if (!existing) return res.status(404).json({ error: 'Task not found.' });
  db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  return res.json({ ok: true });
});

// ==================== DAILY WORK UPDATES ====================
app.get('/api/updates', requireAuth, (req, res) => {
  let sql = `
    SELECT wu.*, u.name AS employee_name, u.job_title, u.department, u.avatar_url, t.title AS task_title
    FROM work_updates wu
    JOIN users u ON u.id = wu.user_id
    LEFT JOIN tasks t ON t.id = wu.task_id
  `;
  const params = [];
  if (req.user.role === 'employee') {
    sql += ' WHERE wu.user_id = ?';
    params.push(req.user.id);
  }
  sql += ' ORDER BY wu.created_at DESC';
  const updates = db.prepare(sql).all(...params);
  return res.json({ updates });
});

app.post('/api/updates', requireAuth, (req, res) => {
  const { task_id = null, summary, hours_spent = 0, mood_workload = 'Manageable', blockers = '' } = req.body || {};

  if (!summary || typeof summary !== 'string' || summary.trim().length < 5) {
    return res.status(400).json({ error: 'Work update summary must be at least 5 characters.' });
  }
  if (!['Manageable', 'Busy', 'Heavy', 'Overloaded'].includes(mood_workload)) {
    return res.status(400).json({ error: 'Invalid workload feeling selection.' });
  }
  const hrs = Number(hours_spent);
  if (Number.isNaN(hrs) || hrs < 0 || hrs > 24) {
    return res.status(400).json({ error: 'Hours spent must be between 0 and 24.' });
  }

  let validTaskId = null;
  if (task_id) {
    const task = db.prepare('SELECT id, assigned_to FROM tasks WHERE id = ?').get(Number(task_id));
    if (!task || (req.user.role === 'employee' && task.assigned_to !== req.user.id)) {
      return res.status(400).json({ error: 'Invalid related task selected.' });
    }
    validTaskId = task.id;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO work_updates (user_id, task_id, summary, hours_spent, mood_workload, blockers, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(req.user.id, validTaskId, summary.trim(), hrs, mood_workload, String(blockers).trim(), now);

  if (mood_workload === 'Overloaded' || String(blockers).trim()) {
    notifyManagers(
      `Work Update Alert from ${req.user.name}`,
      `Workload: ${mood_workload}${blockers ? ` · Blocker: ${blockers}` : ''}`,
      'warning'
    );
  }

  const created = db
    .prepare(`
      SELECT wu.*, u.name AS employee_name, u.job_title, u.department, u.avatar_url, t.title AS task_title
      FROM work_updates wu
      JOIN users u ON u.id = wu.user_id
      LEFT JOIN tasks t ON t.id = wu.task_id
      WHERE wu.id = ?
    `)
    .get(Number(result.lastInsertRowid));
  return res.status(201).json({ update: created });
});

app.patch('/api/updates/:id/review', requireAuth, requireManager, (req, res) => {
  const updateId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM work_updates WHERE id = ?').get(updateId);
  if (!existing) return res.status(404).json({ error: 'Work update not found.' });

  const { manager_comment = '' } = req.body || {};
  const now = new Date().toISOString();
  db.prepare('UPDATE work_updates SET manager_comment = ?, reviewed_at = ? WHERE id = ?').run(
    String(manager_comment).trim() || 'Reviewed by manager.',
    now,
    updateId
  );

  notifyUser(
    existing.user_id,
    'Manager Reviewed Your Daily Update',
    manager_comment ? `${req.user.name}: "${manager_comment}"` : `${req.user.name} acknowledged your daily update.`,
    'feedback'
  );

  const updated = db
    .prepare(`
      SELECT wu.*, u.name AS employee_name, u.job_title, u.department, u.avatar_url, t.title AS task_title
      FROM work_updates wu
      JOIN users u ON u.id = wu.user_id
      LEFT JOIN tasks t ON t.id = wu.task_id
      WHERE wu.id = ?
    `)
    .get(updateId);
  return res.json({ update: updated });
});

// ==================== WORKLOAD & DIFFICULTY REPORTS ====================
app.get('/api/reports', requireAuth, (req, res) => {
  let sql = `
    SELECT r.*, u.name AS employee_name, u.job_title, u.department, u.avatar_url, t.title AS task_title
    FROM workload_reports r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN tasks t ON t.id = r.task_id
  `;
  const params = [];
  if (req.user.role === 'employee') {
    sql += ' WHERE r.user_id = ?';
    params.push(req.user.id);
  }
  sql += " ORDER BY CASE r.status WHEN 'Open' THEN 0 WHEN 'Acknowledged' THEN 1 ELSE 2 END, r.created_at DESC";
  const reports = db.prepare(sql).all(...params);
  return res.json({ reports });
});

app.post('/api/reports', requireAuth, (req, res) => {
  const { task_id = null, category, severity = 'Medium', description } = req.body || {};
  const validCategories = [
    'Excessive Workload',
    'Unclear Requirements',
    'Technical Blocker',
    'Tight Deadline',
    'Resource Constraint',
    'Other',
  ];
  if (!validCategories.includes(category)) {
    return res.status(400).json({ error: 'Please select a valid difficulty category.' });
  }
  if (!['Low', 'Medium', 'High', 'Critical'].includes(severity)) {
    return res.status(400).json({ error: 'Please select a valid severity level.' });
  }
  if (!description || typeof description !== 'string' || description.trim().length < 10) {
    return res.status(400).json({ error: 'Please provide at least 10 characters explaining the difficulty.' });
  }

  let validTaskId = null;
  if (task_id) {
    const task = db.prepare('SELECT id, assigned_to FROM tasks WHERE id = ?').get(Number(task_id));
    if (!task || (req.user.role === 'employee' && task.assigned_to !== req.user.id)) {
      return res.status(400).json({ error: 'Invalid related task.' });
    }
    validTaskId = task.id;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO workload_reports (user_id, task_id, category, severity, description, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'Open', ?)
    `)
    .run(req.user.id, validTaskId, category, severity, description.trim(), now);

  notifyManagers(
    `${severity} Report: ${category}`,
    `${req.user.name} reported: ${description.trim().slice(0, 110)}`,
    'report'
  );

  const created = db
    .prepare(`
      SELECT r.*, u.name AS employee_name, u.job_title, u.department, u.avatar_url, t.title AS task_title
      FROM workload_reports r
      JOIN users u ON u.id = r.user_id
      LEFT JOIN tasks t ON t.id = r.task_id
      WHERE r.id = ?
    `)
    .get(Number(result.lastInsertRowid));
  return res.status(201).json({ report: created });
});

app.patch('/api/reports/:id', requireAuth, requireManager, (req, res) => {
  const reportId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM workload_reports WHERE id = ?').get(reportId);
  if (!existing) return res.status(404).json({ error: 'Report not found.' });

  const { status, manager_response = '' } = req.body || {};
  if (!['Open', 'Acknowledged', 'Resolved'].includes(status)) {
    return res.status(400).json({ error: 'Invalid report status.' });
  }
  const now = new Date().toISOString();
  const resolvedAt = status === 'Resolved' ? existing.resolved_at || now : null;

  db.prepare(`
    UPDATE workload_reports SET status = ?, manager_response = ?, resolved_at = ? WHERE id = ?
  `).run(status, String(manager_response).trim(), resolvedAt, reportId);

  notifyUser(
    existing.user_id,
    `Difficulty Report ${status}`,
    manager_response
      ? `${req.user.name}: "${manager_response}"`
      : `Your ${existing.category} report was marked ${status}.`,
    'report'
  );

  const updated = db
    .prepare(`
      SELECT r.*, u.name AS employee_name, u.job_title, u.department, u.avatar_url, t.title AS task_title
      FROM workload_reports r
      JOIN users u ON u.id = r.user_id
      LEFT JOIN tasks t ON t.id = r.task_id
      WHERE r.id = ?
    `)
    .get(reportId);
  return res.json({ report: updated });
});

// ==================== FEEDBACK & ACHIEVEMENTS ====================
app.get('/api/feedback', requireAuth, (req, res) => {
  let sql = `
    SELECT f.*, e.name AS employee_name, e.job_title AS employee_title, m.name AS manager_name
    FROM feedback_achievements f
    JOIN users e ON e.id = f.employee_id
    JOIN users m ON m.id = f.manager_id
  `;
  const params = [];
  if (req.user.role === 'employee') {
    sql += ' WHERE f.employee_id = ?';
    params.push(req.user.id);
  }
  sql += ' ORDER BY f.created_at DESC';
  const items = db.prepare(sql).all(...params);
  return res.json({ items });
});

app.post('/api/feedback', requireAuth, requireManager, (req, res) => {
  const { employee_id, type = 'Feedback', title, message, badge = '' } = req.body || {};
  const emp = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'employee'").get(Number(employee_id));
  if (!emp) return res.status(400).json({ error: 'Valid employee is required.' });
  if (!['Feedback', 'Achievement'].includes(type)) {
    return res.status(400).json({ error: 'Type must be Feedback or Achievement.' });
  }
  if (!title || String(title).trim().length < 2 || !message || String(message).trim().length < 4) {
    return res.status(400).json({ error: 'Title and message are required.' });
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO feedback_achievements (employee_id, manager_id, type, title, message, badge, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(emp.id, req.user.id, type, String(title).trim(), String(message).trim(), String(badge).trim(), now);

  notifyUser(
    emp.id,
    type === 'Achievement' ? `New Achievement: ${title}` : `New Manager Feedback: ${title}`,
    `${req.user.name}: ${String(message).trim().slice(0, 120)}`,
    'feedback'
  );

  const created = db
    .prepare(`
      SELECT f.*, e.name AS employee_name, e.job_title AS employee_title, m.name AS manager_name
      FROM feedback_achievements f
      JOIN users e ON e.id = f.employee_id
      JOIN users m ON m.id = f.manager_id
      WHERE f.id = ?
    `)
    .get(Number(result.lastInsertRowid));
  return res.status(201).json({ item: created });
});

// ==================== NOTIFICATIONS ====================
app.get('/api/notifications', requireAuth, (req, res) => {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(req.user.id);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  return res.json({ notifications, unreadCount });
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Notification not found.' });
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  return res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  return res.json({ ok: true });
});

// ==================== DASHBOARDS ====================
app.get('/api/dashboard/manager', requireAuth, requireManager, (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const workloads = computeEmployeeWorkloads();
  const tasks = db.prepare('SELECT * FROM tasks').all();

  const totalEmployees = workloads.length;
  const activeTasks = tasks.filter((t) => t.status !== 'Completed').length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = tasks.filter((t) => t.status === 'Pending').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'In Progress').length;
  const blockedTasks = tasks.filter((t) => t.status === 'Blocked').length;
  const overdueTasks = tasks.filter((t) => t.status !== 'Completed' && t.due_date < today).length;
  const completionRate = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

  const avgUtilization =
    workloads.length > 0
      ? Math.round(workloads.reduce((sum, w) => sum + w.utilizationPct, 0) / workloads.length)
      : 0;

  const departmentMap = new Map();
  for (const w of workloads) {
    if (!departmentMap.has(w.department)) {
      departmentMap.set(w.department, { department: w.department, employees: 0, totalPct: 0, completed: 0, active: 0 });
    }
    const entry = departmentMap.get(w.department);
    entry.employees += 1;
    entry.totalPct += w.utilizationPct;
    entry.completed += w.completedTaskCount;
    entry.active += w.activeTaskCount;
  }
  const departmentStats = [...departmentMap.values()].map((d) => ({
    ...d,
    avgUtilization: Math.round(d.totalPct / d.employees),
  }));

  const openReportsCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM workload_reports WHERE status != 'Resolved'")
    .get().cnt;

  const ai = generateAIInsights();

  return res.json({
    metrics: {
      totalEmployees,
      totalTasks: tasks.length,
      activeTasks,
      completedTasks,
      pendingTasks,
      inProgressTasks,
      blockedTasks,
      overdueTasks,
      completionRate,
      avgUtilization,
      overloadedEmployees: workloads.filter((w) => w.workloadStatus === 'Overloaded').length,
      openReportsCount,
    },
    workloads,
    departmentStats,
    ai,
  });
});

app.get('/api/dashboard/employee', requireAuth, (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const myTasks = db
    .prepare(`
      SELECT t.*, m.name AS assigner_name
      FROM tasks t
      JOIN users m ON m.id = t.assigned_by
      WHERE t.assigned_to = ?
      ORDER BY CASE t.status WHEN 'Blocked' THEN 0 WHEN 'In Progress' THEN 1 WHEN 'Pending' THEN 2 ELSE 3 END, t.due_date ASC
    `)
    .all(req.user.id);

  const activeTasks = myTasks.filter((t) => t.status !== 'Completed');
  const completedTasks = myTasks.filter((t) => t.status === 'Completed');
  const pendingTasks = myTasks.filter((t) => t.status === 'Pending');
  const inProgressTasks = myTasks.filter((t) => t.status === 'In Progress');
  const blockedTasks = myTasks.filter((t) => t.status === 'Blocked');
  const overdueTasks = activeTasks.filter((t) => t.due_date < today);

  const activeHours = Number(activeTasks.reduce((s, t) => s + Number(t.estimated_hours || 0), 0).toFixed(1));
  const completedHours = Number(
    completedTasks.reduce((s, t) => s + Number(t.actual_hours || t.estimated_hours || 0), 0).toFixed(1)
  );
  const capacity = Number(req.user.weekly_capacity_hours || 40);
  const utilizationPct = capacity > 0 ? Math.round((activeHours / capacity) * 100) : 0;

  let workloadStatus = 'Optimal';
  if (utilizationPct > 100) workloadStatus = 'Overloaded';
  else if (utilizationPct >= 80) workloadStatus = 'High';
  else if (utilizationPct < 45) workloadStatus = 'Available';

  // Today's priorities: Urgent/High active tasks or due today/overdue
  const todaysPriorities = activeTasks
    .filter((t) => t.due_date <= today || t.priority === 'Urgent' || t.priority === 'High')
    .slice(0, 5);

  const completionRate = myTasks.length > 0 ? Math.round((completedTasks.length / myTasks.length) * 100) : 0;

  const recentFeedback = db
    .prepare(`
      SELECT f.*, m.name AS manager_name
      FROM feedback_achievements f
      JOIN users m ON m.id = f.manager_id
      WHERE f.employee_id = ?
      ORDER BY f.created_at DESC
      LIMIT 6
    `)
    .all(req.user.id);

  const recentUpdates = db
    .prepare(`
      SELECT wu.*, t.title AS task_title
      FROM work_updates wu
      LEFT JOIN tasks t ON t.id = wu.task_id
      WHERE wu.user_id = ?
      ORDER BY wu.created_at DESC
      LIMIT 5
    `)
    .all(req.user.id);

  const openReports = db
    .prepare("SELECT * FROM workload_reports WHERE user_id = ? AND status != 'Resolved' ORDER BY created_at DESC")
    .all(req.user.id);

  return res.json({
    metrics: {
      totalTasks: myTasks.length,
      activeCount: activeTasks.length,
      completedCount: completedTasks.length,
      pendingCount: pendingTasks.length,
      inProgressCount: inProgressTasks.length,
      blockedCount: blockedTasks.length,
      overdueCount: overdueTasks.length,
      activeHours,
      completedHours,
      capacityHours: capacity,
      utilizationPct,
      workloadStatus,
      completionRate,
    },
    tasks: myTasks,
    todaysPriorities,
    recentFeedback,
    recentUpdates,
    openReports,
  });
});

// ==================== AI ASSISTANT ROUTES (MANAGER ONLY) ====================
app.get('/api/ai/insights', requireAuth, requireManager, (req, res) => {
  return res.json(generateAIInsights());
});

app.post('/api/ai/recommend-assignee', requireAuth, requireManager, (req, res) => {
  const { title = '', description = '', estimatedHours = 4, priority = 'Medium', excludeUserId = null } = req.body || {};
  const candidates = recommendAssigneesForTask({ title, description, estimatedHours, priority, excludeUserId });
  return res.json({ candidates });
});

app.post('/api/ai/approve', requireAuth, requireManager, (req, res) => {
  const { recommendationKey, type, taskId, toUserId, suggestedDueDate } = req.body || {};
  if (!recommendationKey || !type) {
    return res.status(400).json({ error: 'Recommendation key and action type are required.' });
  }

  const already = db.prepare('SELECT id FROM ai_action_logs WHERE recommendation_key = ?').get(recommendationKey);
  if (already) {
    return res.status(409).json({ error: 'This recommendation has already been processed.' });
  }

  const now = new Date().toISOString();

  if (type === 'redistribute') {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(taskId));
    const target = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'employee' AND is_active = 1").get(Number(toUserId));
    if (!task || !target) {
      return res.status(400).json({ error: 'Task or target employee no longer exists.' });
    }
    const previousAssigneeId = task.assigned_to;

    db.prepare('UPDATE tasks SET assigned_to = ?, updated_at = ? WHERE id = ?').run(target.id, now, task.id);
    db.prepare(`
      INSERT INTO ai_action_logs (recommendation_key, action_type, status, acted_by, details, created_at)
      VALUES (?, 'redistribute', 'approved', ?, ?, ?)
    `).run(
      recommendationKey,
      req.user.id,
      JSON.stringify({ taskId: task.id, from: previousAssigneeId, to: target.id }),
      now
    );

    notifyUser(
      target.id,
      `AI-Balanced Task Assigned: ${task.title}`,
      `${req.user.name} approved reassigning "${task.title}" (${task.estimated_hours}h) to you based on available capacity.`,
      'ai'
    );
    notifyUser(
      previousAssigneeId,
      `Workload Reduced: ${task.title}`,
      `To protect your bandwidth, "${task.title}" (${task.estimated_hours}h) was reassigned to ${target.name}.`,
      'ai'
    );
  } else if (type === 'extend_deadline') {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(taskId));
    if (!task || !isValidIsoDate(suggestedDueDate)) {
      return res.status(400).json({ error: 'Valid task and suggested due date are required.' });
    }
    db.prepare('UPDATE tasks SET due_date = ?, updated_at = ? WHERE id = ?').run(suggestedDueDate, now, task.id);
    db.prepare(`
      INSERT INTO ai_action_logs (recommendation_key, action_type, status, acted_by, details, created_at)
      VALUES (?, 'extend_deadline', 'approved', ?, ?, ?)
    `).run(
      recommendationKey,
      req.user.id,
      JSON.stringify({ taskId: task.id, oldDueDate: task.due_date, newDueDate: suggestedDueDate }),
      now
    );

    notifyUser(
      task.assigned_to,
      `Deadline Adjusted: ${task.title}`,
      `${req.user.name} extended the due date for "${task.title}" to ${suggestedDueDate} based on AI risk analysis.`,
      'ai'
    );
  } else {
    return res.status(400).json({ error: 'Unsupported recommendation action type.' });
  }

  return res.json({ ok: true, insights: generateAIInsights() });
});

app.post('/api/ai/dismiss', requireAuth, requireManager, (req, res) => {
  const { recommendationKey, type = 'general' } = req.body || {};
  if (!recommendationKey) {
    return res.status(400).json({ error: 'recommendationKey is required.' });
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO ai_action_logs (recommendation_key, action_type, status, acted_by, details, created_at)
    VALUES (?, ?, 'dismissed', ?, '{}', ?)
  `).run(recommendationKey, type, req.user.id, now);
  return res.json({ ok: true, insights: generateAIInsights() });
});

// Serve static frontend in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use((err, req, res, _next) => {
  console.error('[FLOWOPS API Error]', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  app.listen(PORT, () => {
    console.log(`FLOWOPS API server listening on http://localhost:${PORT}`);
  });
}
