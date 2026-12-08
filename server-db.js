import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './server-security.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.FLOWOPS_DB_PATH || path.join(DATA_DIR, 'flowops.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('manager', 'employee')),
      name TEXT NOT NULL,
      job_title TEXT NOT NULL,
      department TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      weekly_capacity_hours REAL NOT NULL DEFAULT 40,
      bio TEXT DEFAULT '',
      skills TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      location TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      assigned_to INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_by INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'In Progress', 'Blocked', 'Completed')),
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low', 'Medium', 'High', 'Urgent')),
      estimated_hours REAL NOT NULL DEFAULT 4,
      actual_hours REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      blocker_reason TEXT DEFAULT '',
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
      summary TEXT NOT NULL,
      hours_spent REAL NOT NULL DEFAULT 0,
      mood_workload TEXT NOT NULL DEFAULT 'Manageable' CHECK(mood_workload IN ('Manageable', 'Busy', 'Heavy', 'Overloaded')),
      blockers TEXT DEFAULT '',
      manager_comment TEXT DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workload_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
      category TEXT NOT NULL CHECK(category IN ('Excessive Workload', 'Unclear Requirements', 'Technical Blocker', 'Tight Deadline', 'Resource Constraint', 'Other')),
      severity TEXT NOT NULL CHECK(severity IN ('Low', 'Medium', 'High', 'Critical')),
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'Acknowledged', 'Resolved')),
      manager_response TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS feedback_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      manager_id INTEGER NOT NULL REFERENCES users(id),
      type TEXT NOT NULL CHECK(type IN ('Feedback', 'Achievement')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      badge TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'task' CHECK(type IN ('task', 'warning', 'ai', 'feedback', 'report')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_action_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recommendation_key TEXT UNIQUE NOT NULL,
      action_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('approved', 'dismissed')),
      acted_by INTEGER NOT NULL REFERENCES users(id),
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  seedInitialData();
}

function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoOffset(hoursOffset) {
  const d = new Date(Date.now() + hoursOffset * 3600 * 1000);
  return d.toISOString();
}

function seedInitialData() {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (countRow && countRow.cnt > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (email, password_hash, role, name, job_title, department, avatar_url, weekly_capacity_hours, bio, skills, phone, location, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const managerHash = hashPassword('Manager@123');
  const employeeHash = hashPassword('Employee@123');

  const manager = insertUser.run(
    'manager@flowops.io',
    managerHash,
    'manager',
    'Elena Vance',
    'Operations & Delivery Manager',
    'Operations',
    '/avatar-elena.svg',
    40,
    'Focused on sustainable sprint pacing, cross-functional clarity, and equitable workload distribution.',
    'Resource Planning, Agile Delivery, Stakeholder Alignment, Risk Mitigation',
    '+1 (415) 890-2140',
    'San Francisco, CA',
    isoOffset(-720)
  );
  const managerId = Number(manager.lastInsertRowid);

  // Seed 5 employees with realistic varied workloads so AI engine detects real patterns
  const priya = insertUser.run(
    'priya@flowops.io',
    employeeHash,
    'employee',
    'Priya Nair',
    'Senior Frontend Engineer',
    'Product Engineering',
    '/avatar-priya.svg',
    40,
    'Design systems specialist building accessible interfaces and client-side analytics.',
    'React, TypeScript, Accessibility, UI Architecture, CSS',
    '+1 (415) 890-3301',
    'Seattle, WA',
    isoOffset(-600)
  );
  const priyaId = Number(priya.lastInsertRowid);

  const marcus = insertUser.run(
    'marcus@flowops.io',
    employeeHash,
    'employee',
    'Marcus Cole',
    'Backend Systems Engineer',
    'Platform Infrastructure',
    '/avatar-marcus.svg',
    40,
    'API reliability, database indexing, and distributed job queues.',
    'Node.js, SQL, APIs, Security, Performance',
    '+1 (312) 554-1982',
    'Chicago, IL',
    isoOffset(-550)
  );
  const marcusId = Number(marcus.lastInsertRowid);

  const sofia = insertUser.run(
    'sofia@flowops.io',
    employeeHash,
    'employee',
    'Sofia Alvarez',
    'Product Designer',
    'Design & UX',
    '/avatar-sofia.svg',
    35,
    'Crafting intuitive user flows, research synthesis, and accessible component specs.',
    'UX Research, Figma, Prototyping, UI Design, Accessibility',
    '+1 (512) 442-8870',
    'Austin, TX',
    isoOffset(-500)
  );
  const sofiaId = Number(sofia.lastInsertRowid);

  const daniel = insertUser.run(
    'daniel@flowops.io',
    employeeHash,
    'employee',
    'Daniel Park',
    'QA & Automation Specialist',
    'Quality Engineering',
    '/avatar-daniel.svg',
    40,
    'End-to-end test automation, release readiness, and regression coverage.',
    'Testing, Automation, Playwright, APIs, Documentation',
    '+1 (206) 773-9104',
    'Denver, CO',
    isoOffset(-480)
  );
  const danielId = Number(daniel.lastInsertRowid);

  const hannah = insertUser.run(
    'hannah@flowops.io',
    employeeHash,
    'employee',
    'Hannah Brooks',
    'Data & Operations Analyst',
    'Operations',
    '/avatar-hannah.svg',
    40,
    'Turning operational metrics into clear executive dashboards and workflow forecasts.',
    'Analytics, SQL, Reporting, Documentation, React',
    '+1 (617) 330-4521',
    'Boston, MA',
    isoOffset(-450)
  );
  const hannahId = Number(hannah.lastInsertRowid);

  const insertTask = db.prepare(`
    INSERT INTO tasks (title, description, assigned_to, assigned_by, status, priority, estimated_hours, actual_hours, due_date, blocker_reason, completed_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Priya (40h cap) -> Overloaded! (14 + 12 + 10 + 10 = 46h active = 115%)
  const t1 = insertTask.run(
    'Refactor Checkout Accessibility & Keyboard Flow',
    'Ensure full WCAG 2.1 AA compliance across checkout forms, error summaries, and focus traps.',
    priyaId, managerId, 'In Progress', 'Urgent', 14, 9, dateOffset(0), '', null, isoOffset(-96), isoOffset(-6)
  );
  const t2 = insertTask.run(
    'Build Customer Onboarding Checklist Widget',
    'Create responsive UI widget for new workspace setup steps using React and design tokens.',
    priyaId, managerId, 'Pending', 'Medium', 12, 0, dateOffset(2), '', null, isoOffset(-72), isoOffset(-72)
  );
  insertTask.run(
    'Optimize Analytics Chart Rendering on Mobile',
    'Reduce layout shifts and improve touch tooltips for dashboard charts.',
    priyaId, managerId, 'Pending', 'Low', 10, 0, dateOffset(4), '', null, isoOffset(-48), isoOffset(-48)
  );
  insertTask.run(
    'Client Portal Navigation Redesign',
    'Update sidebar and breadcrumb patterns to match updated UI guidelines.',
    priyaId, managerId, 'Blocked', 'High', 10, 4, dateOffset(-1), 'Waiting on final copy approval from legal team.', null, isoOffset(-120), isoOffset(-12)
  );
  insertTask.run(
    'Design Token Contrast Audit',
    'Verify all foreground/background color pairs pass AA contrast.',
    priyaId, managerId, 'Completed', 'High', 6, 5.5, dateOffset(-3), '', isoOffset(-30), isoOffset(-160), isoOffset(-30)
  );

  // Marcus (40h cap) -> High/Overloaded (12 + 10 + 14 = 36h active = 90%, plus 1 overdue & 1 blocked)
  const t6 = insertTask.run(
    'Migrate Billing Webhook Queue to Idempotent Workers',
    'Prevent duplicate invoice events during network retries.',
    marcusId, managerId, 'In Progress', 'Urgent', 14, 8, dateOffset(1), '', null, isoOffset(-110), isoOffset(-5)
  );
  insertTask.run(
    'Database Query Indexing for Reporting API',
    'Add composite indexes on tasks and work_updates tables to keep response times under 50ms.',
    marcusId, managerId, 'Blocked', 'High', 12, 3, dateOffset(-2), 'Staging replica snapshot locked during nightly maintenance.', null, isoOffset(-140), isoOffset(-18)
  );
  insertTask.run(
    'API Rate Limiting & Audit Log Export',
    'Implement sliding-window rate limits on auth endpoints and CSV audit log export.',
    marcusId, managerId, 'Pending', 'Medium', 10, 0, dateOffset(3), '', null, isoOffset(-60), isoOffset(-60)
  );
  insertTask.run(
    'Session Cookie Rotation Hardening',
    'Enforce HMAC signature validation and HttpOnly SameSite flags.',
    marcusId, managerId, 'Completed', 'Urgent', 8, 7.5, dateOffset(-4), '', isoOffset(-50), isoOffset(-180), isoOffset(-50)
  );

  // Sofia (35h cap) -> Optimal (10 + 8 = 18h = 51%)
  insertTask.run(
    'Design Sprint Review Deck & UX Findings',
    'Synthesize usability testing sessions into prioritized UI recommendations.',
    sofiaId, managerId, 'In Progress', 'High', 10, 6, dateOffset(1), '', null, isoOffset(-70), isoOffset(-8)
  );
  insertTask.run(
    'Mobile Drawer Navigation Prototype',
    'Prepare responsive layout specs for tablet and mobile viewports.',
    sofiaId, managerId, 'Pending', 'Medium', 8, 0, dateOffset(4), '', null, isoOffset(-40), isoOffset(-40)
  );
  insertTask.run(
    'User Interview Guide for Q4 Planning',
    'Finalize interview script for operations managers.',
    sofiaId, managerId, 'Completed', 'Medium', 5, 5, dateOffset(-2), '', isoOffset(-24), isoOffset(-120), isoOffset(-24)
  );

  // Daniel (40h cap) -> Available (8 + 6 = 14h = 35%)
  insertTask.run(
    'Automated Regression Suite for Role Permissions',
    'Verify manager vs employee access control across all API routes.',
    danielId, managerId, 'In Progress', 'High', 8, 5, dateOffset(2), '', null, isoOffset(-65), isoOffset(-10)
  );
  insertTask.run(
    'Cross-Browser Smoke Checklist',
    'Document release verification steps for desktop and mobile Safari/Chrome.',
    danielId, managerId, 'Pending', 'Low', 6, 0, dateOffset(5), '', null, isoOffset(-30), isoOffset(-30)
  );
  insertTask.run(
    'Load Test Auth Endpoint Latency',
    'Verify scrypt hashing stays responsive under concurrent logins.',
    danielId, managerId, 'Completed', 'Medium', 6, 5.5, dateOffset(-1), '', isoOffset(-16), isoOffset(-100), isoOffset(-16)
  );

  // Hannah (40h cap) -> Available (6 + 8 = 14h = 35%)
  insertTask.run(
    'Weekly SLA & Throughput Summary Report',
    'Compile cycle-time metrics across engineering and design squads.',
    hannahId, managerId, 'In Progress', 'Medium', 8, 4, dateOffset(2), '', null, isoOffset(-50), isoOffset(-4)
  );
  insertTask.run(
    'Operational Runbook Documentation Update',
    'Refresh onboarding and escalation procedures for new team leads.',
    hannahId, managerId, 'Pending', 'Low', 6, 0, dateOffset(6), '', null, isoOffset(-25), isoOffset(-25)
  );
  insertTask.run(
    'Q3 Capacity Utilization Retrospective',
    'Compare planned vs actual hours per department.',
    hannahId, managerId, 'Completed', 'High', 10, 9.5, dateOffset(-2), '', isoOffset(-20), isoOffset(-150), isoOffset(-20)
  );

  // Work updates
  const insertUpdate = db.prepare(`
    INSERT INTO work_updates (user_id, task_id, summary, hours_spent, mood_workload, blockers, manager_comment, reviewed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUpdate.run(
    priyaId, Number(t1.lastInsertRowid),
    'Completed keyboard navigation and aria-live error announcements for payment steps; still have 3 other active deliverables queued.',
    6.5, 'Overloaded', 'Legal copy approval for Client Portal Redesign is holding up sign-off.', '', null, isoOffset(-3)
  );
  insertUpdate.run(
    marcusId, Number(t6.lastInsertRowid),
    'Implemented idempotency keys for invoice webhooks and ran local stress tests. Database indexing task remains blocked on replica lock.',
    7.0, 'Heavy', 'Staging replica snapshot locked during nightly maintenance.', '', null, isoOffset(-4)
  );
  insertUpdate.run(
    sofiaId, null,
    'Wrapped up synthesis of 6 customer interviews and started refining mobile navigation specs.',
    5.5, 'Manageable', '', 'Great clarity on the interview takeaways—thank you Sofia!', isoOffset(-2), isoOffset(-8)
  );
  insertUpdate.run(
    danielId, null,
    'Added automated permission checks for 12 endpoints; ahead of schedule and ready to pick up UI or documentation tasks.',
    5.0, 'Manageable', '', '', null, isoOffset(-5)
  );
  insertUpdate.run(
    hannahId, null,
    'Built SQL cohort queries for weekly SLA report; capacity open later this week to assist with frontend or analytics tasks.',
    4.5, 'Manageable', '', '', null, isoOffset(-6)
  );

  // Workload / difficulty reports
  const insertReport = db.prepare(`
    INSERT INTO workload_reports (user_id, task_id, category, severity, description, status, manager_response, created_at, resolved_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertReport.run(
    priyaId, Number(t2.lastInsertRowid),
    'Excessive Workload', 'High',
    'Currently carrying 46 estimated hours across 4 active frontend tasks including an urgent accessibility deadline today. Requesting redistribution of the Onboarding Widget or Mobile Chart task.',
    'Open', '', isoOffset(-5), null
  );
  insertReport.run(
    marcusId, null,
    'Technical Blocker', 'High',
    'Database Query Indexing task is already past its due date because the staging replica snapshot is locked. Need DevOps intervention or adjusted deadline.',
    'Open', '', isoOffset(-10), null
  );

  // Feedback & achievements
  const insertFeedback = db.prepare(`
    INSERT INTO feedback_achievements (employee_id, manager_id, type, title, message, badge, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertFeedback.run(
    priyaId, managerId, 'Achievement',
    'Accessibility Champion',
    'Outstanding thoroughness on the Design Token Contrast Audit—zero regressions caught in QA.',
    'WCAG Star', isoOffset(-28)
  );
  insertFeedback.run(
    priyaId, managerId, 'Feedback',
    'Q4 Pacing Check-in',
    'Your attention to keyboard accessibility is setting the bar for the whole team. Let us rebalance your queue today so you are not stretched thin.',
    '', isoOffset(-14)
  );
  insertFeedback.run(
    marcusId, managerId, 'Achievement',
    'Security First',
    'Clean rollout of session cookie hardening ahead of the security review.',
    'Security Shield', isoOffset(-48)
  );
  insertFeedback.run(
    sofiaId, managerId, 'Achievement',
    'User Insight Award',
    'Customer interview synthesis directly streamlined three onboarding steps.',
    'UX Clarity', isoOffset(-22)
  );
  insertFeedback.run(
    danielId, managerId, 'Feedback',
    'Strong Automation Coverage',
    'Great work getting RBAC automated tests running smoothly.',
    '', isoOffset(-15)
  );

  // Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    managerId,
    'Workload Alert: Priya Nair at 115% capacity',
    'Priya reported excessive workload with 46h active tasks. AI Assistant has a redistribution recommendation ready.',
    'ai', 0, isoOffset(-3)
  );
  insertNotif.run(
    managerId,
    '2 Overdue / Blocked Tasks Require Attention',
    'Client Portal Navigation Redesign and Database Query Indexing are past their due dates.',
    'warning', 0, isoOffset(-4)
  );
  insertNotif.run(
    priyaId,
    'Urgent Task Due Today',
    'Refactor Checkout Accessibility & Keyboard Flow is due today.',
    'task', 0, isoOffset(-5)
  );
  insertNotif.run(
    priyaId,
    'New Achievement Unlocked: Accessibility Champion',
    'Elena Vance awarded you the WCAG Star badge.',
    'feedback', 0, isoOffset(-28)
  );
  insertNotif.run(
    marcusId,
    'Blocker Report Received',
    'Your technical blocker report on Database Query Indexing is visible to management.',
    'report', 0, isoOffset(-10)
  );
}
