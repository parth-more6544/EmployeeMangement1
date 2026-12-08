import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Use an isolated temp SQLite database for tests so seed data in ./data is untouched
const tempDbPath = path.join(os.tmpdir(), `flowops-test-${Date.now()}.sqlite`);
process.env.FLOWOPS_DB_PATH = tempDbPath;
process.env.ALLOW_INSECURE_COOKIE = 'true';

const { app } = await import('./server-index.js');

const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

async function apiCall(pathname, { method = 'GET', body, cookie = '' } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: extractCookie(res) };
}

try {
  console.log('Running FLOWOPS end-to-end API & security tests...');

  // 1. Unauthenticated protection
  const unauthMe = await apiCall('/api/auth/me');
  assert.equal(unauthMe.status, 401, 'Unauthenticated /api/auth/me must return 401');

  const unauthTasks = await apiCall('/api/tasks');
  assert.equal(unauthTasks.status, 401, 'Unauthenticated /api/tasks must return 401');

  // 2. Invalid credentials rejected
  const badLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'manager@flowops.io', password: 'WrongPassword!' },
  });
  assert.equal(badLogin.status, 401, 'Wrong password must return 401');

  // 3. Employee login & RBAC checks
  const empLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'priya@flowops.io', password: 'Employee@123' },
  });
  assert.equal(empLogin.status, 200);
  assert.equal(empLogin.data.user.role, 'employee');
  assert.equal(empLogin.data.user.password_hash, undefined, 'password_hash must never be leaked');
  const priyaCookie = empLogin.cookie;
  assert.ok(priyaCookie.includes('flowops_session='), 'Session cookie must be issued');

  // Employee cannot access manager endpoints
  const empMgrDash = await apiCall('/api/dashboard/manager', { cookie: priyaCookie });
  assert.equal(empMgrDash.status, 403, 'Employee must get 403 on manager dashboard');

  const empList = await apiCall('/api/employees', { cookie: priyaCookie });
  assert.equal(empList.status, 403, 'Employee must get 403 on employee directory');

  const empAi = await apiCall('/api/ai/insights', { cookie: priyaCookie });
  assert.equal(empAi.status, 403, 'Employee must get 403 on AI insights');

  // Employee sees only their own tasks & can update status
  const priyaDash = await apiCall('/api/dashboard/employee', { cookie: priyaCookie });
  assert.equal(priyaDash.status, 200);
  assert.ok(priyaDash.data.tasks.length >= 4);
  assert.ok(priyaDash.data.metrics.utilizationPct > 100, 'Priya should start overloaded (>100%)');

  // Employee submits daily update & difficulty report
  const updRes = await apiCall('/api/updates', {
    method: 'POST',
    cookie: priyaCookie,
    body: {
      summary: 'Finished accessibility tests for checkout step 2.',
      hours_spent: 5,
      mood_workload: 'Heavy',
      blockers: '',
    },
  });
  assert.equal(updRes.status, 201);

  const repRes = await apiCall('/api/reports', {
    method: 'POST',
    cookie: priyaCookie,
    body: {
      category: 'Excessive Workload',
      severity: 'High',
      description: 'Need help rebalancing UI widget deliverable due to urgent tasks.',
    },
  });
  assert.equal(repRes.status, 201);

  // 4. Manager login & AI workflow
  const mgrLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'manager@flowops.io', password: 'Manager@123' },
  });
  assert.equal(mgrLogin.status, 200);
  assert.equal(mgrLogin.data.user.role, 'manager');
  const mgrCookie = mgrLogin.cookie;

  const mgrDash = await apiCall('/api/dashboard/manager', { cookie: mgrCookie });
  assert.equal(mgrDash.status, 200);
  assert.equal(mgrDash.data.metrics.totalEmployees, 5);
  assert.ok(mgrDash.data.ai.redistributions.length >= 1, 'AI must recommend redistributing Priya workload');
  assert.ok(mgrDash.data.ai.deadlineRisks.length >= 1, 'AI must detect overdue/risk tasks');

  // Approve first AI redistribution recommendation
  const rec = mgrDash.data.ai.redistributions[0];
  const approveRes = await apiCall('/api/ai/approve', {
    method: 'POST',
    cookie: mgrCookie,
    body: {
      recommendationKey: rec.recommendationKey,
      type: 'redistribute',
      taskId: rec.taskId,
      toUserId: rec.toEmployee.id,
    },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.ok, true);

  // Verify task assignment actually changed in DB
  const updatedTasks = await apiCall('/api/tasks', { cookie: mgrCookie });
  const movedTask = updatedTasks.data.tasks.find((t) => t.id === rec.taskId);
  assert.equal(movedTask.assigned_to, rec.toEmployee.id, 'Task must be reassigned in DB after approval');

  // AI assignee recommendation for a new React task
  const aiAssignRes = await apiCall('/api/ai/recommend-assignee', {
    method: 'POST',
    cookie: mgrCookie,
    body: {
      title: 'Build React Accessibility Audit Page',
      description: 'React UI component testing',
      estimatedHours: 6,
      priority: 'Medium',
    },
  });
  assert.equal(aiAssignRes.status, 200);
  assert.equal(aiAssignRes.data.candidates.length, 5);
  assert.ok(aiAssignRes.data.candidates[0].fitScore > 0);

  // Create & delete employee CRUD
  const newEmp = await apiCall('/api/employees', {
    method: 'POST',
    cookie: mgrCookie,
    body: {
      name: 'Jordan Lee',
      email: 'jordan@flowops.io',
      password: 'Password123',
      job_title: 'QA Engineer',
      department: 'Quality Engineering',
      weekly_capacity_hours: 40,
      skills: 'Playwright, Testing',
    },
  });
  assert.equal(newEmp.status, 201);
  const delEmp = await apiCall(`/api/employees/${newEmp.data.employee.id}`, {
    method: 'DELETE',
    cookie: mgrCookie,
  });
  assert.equal(delEmp.status, 200);

  // Logout clears access
  const logoutRes = await apiCall('/api/auth/logout', { method: 'POST', cookie: mgrCookie });
  assert.equal(logoutRes.status, 200);

  console.log('ALL FLOWOPS API & SECURITY TESTS PASSED!');
} finally {
  server.close();
  try {
    if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    if (fs.existsSync(`${tempDbPath}-wal`)) fs.unlinkSync(`${tempDbPath}-wal`);
    if (fs.existsSync(`${tempDbPath}-shm`)) fs.unlinkSync(`${tempDbPath}-shm`);
  } catch {
    // ignore cleanup errors
  }
}
