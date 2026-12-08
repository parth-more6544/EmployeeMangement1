import { db } from './server-db.js';
import { sanitizeUser } from './server-security.js';

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIsoDate(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(startDateStr, endDateStr) {
  const start = new Date(`${startDateStr}T00:00:00Z`).getTime();
  const end = new Date(`${endDateStr}T00:00:00Z`).getTime();
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}

function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

export function computeEmployeeWorkloads() {
  const today = getTodayIsoDate();
  const employees = db
    .prepare("SELECT * FROM users WHERE role = 'employee' AND is_active = 1 ORDER BY name ASC")
    .all()
    .map(sanitizeUser);

  const tasks = db.prepare('SELECT * FROM tasks').all();
  const openReports = db.prepare("SELECT * FROM workload_reports WHERE status != 'Resolved'").all();
  const latestUpdates = db
    .prepare(`
      SELECT wu.* FROM work_updates wu
      INNER JOIN (
        SELECT user_id, MAX(created_at) AS max_created
        FROM work_updates
        GROUP BY user_id
      ) latest ON wu.user_id = latest.user_id AND wu.created_at = latest.max_created
    `)
    .all();

  const reportByUser = new Map();
  for (const r of openReports) {
    if (!reportByUser.has(r.user_id)) reportByUser.set(r.user_id, []);
    reportByUser.get(r.user_id).push(r);
  }

  const updateByUser = new Map();
  for (const u of latestUpdates) {
    updateByUser.set(u.user_id, u);
  }

  return employees.map((emp) => {
    const empTasks = tasks.filter((t) => t.assigned_to === emp.id);
    const activeTasks = empTasks.filter((t) => t.status !== 'Completed');
    const completedTasks = empTasks.filter((t) => t.status === 'Completed');
    const blockedTasks = activeTasks.filter((t) => t.status === 'Blocked');
    const overdueTasks = activeTasks.filter((t) => t.due_date < today);

    const activeHours = Number(
      activeTasks.reduce((sum, t) => sum + Number(t.estimated_hours || 0), 0).toFixed(1)
    );
    const completedHours = Number(
      completedTasks.reduce((sum, t) => sum + Number(t.actual_hours || t.estimated_hours || 0), 0).toFixed(1)
    );
    const capacity = Number(emp.weekly_capacity_hours || 40);
    const utilizationPct = capacity > 0 ? Math.round((activeHours / capacity) * 100) : 0;
    const freeHours = Number(Math.max(0, capacity - activeHours).toFixed(1));

    const userOpenReports = reportByUser.get(emp.id) || [];
    const hasOverloadReport = userOpenReports.some(
      (r) => r.category === 'Excessive Workload' || r.severity === 'High' || r.severity === 'Critical'
    );
    const latestUpdate = updateByUser.get(emp.id) || null;
    const reportedOverloaded = latestUpdate && latestUpdate.mood_workload === 'Overloaded';

    let workloadStatus = 'Optimal';
    if (utilizationPct > 100 || (utilizationPct >= 85 && (hasOverloadReport || reportedOverloaded))) {
      workloadStatus = 'Overloaded';
    } else if (utilizationPct >= 80) {
      workloadStatus = 'High';
    } else if (utilizationPct < 45) {
      workloadStatus = 'Available';
    }

    const reasons = [];
    if (utilizationPct > 100) {
      reasons.push(`${activeHours}h assigned exceeds ${capacity}h weekly capacity (${utilizationPct}%)`);
    } else if (utilizationPct >= 80) {
      reasons.push(`Utilizing ${utilizationPct}% of ${capacity}h capacity (${activeTasks.length} active tasks)`);
    } else {
      reasons.push(`${freeHours}h available out of ${capacity}h weekly capacity (${utilizationPct}%)`);
    }
    if (hasOverloadReport) reasons.push('Submitted open workload/difficulty report');
    if (overdueTasks.length > 0) reasons.push(`${overdueTasks.length} overdue task(s)`);
    if (blockedTasks.length > 0) reasons.push(`${blockedTasks.length} blocked task(s)`);

    return {
      ...emp,
      activeTaskCount: activeTasks.length,
      completedTaskCount: completedTasks.length,
      blockedTaskCount: blockedTasks.length,
      overdueTaskCount: overdueTasks.length,
      activeHours,
      completedHours,
      freeHours,
      utilizationPct,
      workloadStatus,
      openReportCount: userOpenReports.length,
      latestMood: latestUpdate?.mood_workload || null,
      workloadReasons: reasons,
    };
  });
}

export function recommendAssigneesForTask({ title = '', description = '', estimatedHours = 4, priority = 'Medium', excludeUserId = null }) {
  const workloads = computeEmployeeWorkloads().filter((w) => w.id !== excludeUserId);
  const taskTokens = new Set([...tokenize(title), ...tokenize(description)]);
  const est = Number(estimatedHours || 0);

  const ranked = workloads.map((emp) => {
    const newHours = emp.activeHours + est;
    const projectedPct = emp.weekly_capacity_hours > 0
      ? Math.round((newHours / emp.weekly_capacity_hours) * 100)
      : 100;

    // Capacity score (max 60 pts): strongly prefer keeping employee <= 85%
    let capacityScore = 0;
    if (projectedPct <= 75) capacityScore = 60;
    else if (projectedPct <= 85) capacityScore = 50;
    else if (projectedPct <= 100) capacityScore = 30;
    else capacityScore = Math.max(0, 15 - (projectedPct - 100) * 0.5);

    // Skill & title match score (max 25 pts)
    const empTokens = new Set([...tokenize(emp.skills), ...tokenize(emp.job_title), ...tokenize(emp.department)]);
    const matchedSkills = [];
    for (const token of taskTokens) {
      if (empTokens.has(token)) matchedSkills.push(token);
    }
    const skillScore = Math.min(25, matchedSkills.length * 8);

    // Reliability / low-risk bonus (max 15 pts)
    let riskDeduction = emp.blockedTaskCount * 5 + emp.overdueTaskCount * 6 + emp.openReportCount * 5;
    if (emp.workloadStatus === 'Overloaded') riskDeduction += 20;
    const stabilityScore = Math.max(0, 15 - riskDeduction);

    const totalScore = Math.round(capacityScore + skillScore + stabilityScore);

    const reasons = [];
    reasons.push(
      `${emp.freeHours}h free capacity (${emp.utilizationPct}% → ${projectedPct}% if assigned)`
    );
    if (matchedSkills.length > 0) {
      reasons.push(`Skill alignment: ${matchedSkills.slice(0, 4).join(', ')}`);
    } else {
      reasons.push(`Department: ${emp.department}`);
    }
    if (emp.blockedTaskCount > 0 || emp.overdueTaskCount > 0) {
      reasons.push(`Caution: ${emp.overdueTaskCount} overdue, ${emp.blockedTaskCount} blocked`);
    } else {
      reasons.push('No current blockers or overdue items');
    }

    return {
      employeeId: emp.id,
      name: emp.name,
      job_title: emp.job_title,
      department: emp.department,
      avatar_url: emp.avatar_url,
      currentUtilizationPct: emp.utilizationPct,
      projectedUtilizationPct: projectedPct,
      freeHours: emp.freeHours,
      workloadStatus: emp.workloadStatus,
      fitScore: totalScore,
      matchedSkills,
      reason: reasons.join(' · '),
      recommended: projectedPct <= 95 && emp.workloadStatus !== 'Overloaded',
    };
  });

  ranked.sort((a, b) => b.fitScore - a.fitScore);
  return ranked;
}

export function generateAIInsights() {
  const today = getTodayIsoDate();
  const soonDate = addDaysIsoDate(today, 2);
  const workloads = computeEmployeeWorkloads();
  const tasks = db.prepare(`
    SELECT t.*, u.name AS assignee_name, u.job_title AS assignee_title, u.avatar_url AS assignee_avatar
    FROM tasks t
    JOIN users u ON u.id = t.assigned_to
    WHERE u.is_active = 1
  `).all();

  const actedLogs = db.prepare('SELECT recommendation_key, status FROM ai_action_logs').all();
  const actedSet = new Set(actedLogs.map((l) => l.recommendation_key));

  // 1. Overloaded employees
  const overloadedEmployees = workloads.filter(
    (w) => w.workloadStatus === 'Overloaded' || w.workloadStatus === 'High'
  );

  // 2. Workload redistribution suggestions (only for truly Overloaded employees)
  const redistributions = [];
  const simulatedHours = new Map(workloads.map((w) => [w.id, w.activeHours]));

  for (const emp of workloads.filter((w) => w.workloadStatus === 'Overloaded')) {
    const candidateTasks = tasks
      .filter((t) => t.assigned_to === emp.id && t.status !== 'Completed')
      // Prefer reassigning Pending tasks first, then non-urgent In Progress, then Blocked
      .sort((a, b) => {
        const statusRank = { Pending: 0, 'In Progress': 1, Blocked: 2 };
        const prioRank = { Low: 0, Medium: 1, High: 2, Urgent: 3 };
        if (statusRank[a.status] !== statusRank[b.status]) {
          return statusRank[a.status] - statusRank[b.status];
        }
        return prioRank[a.priority] - prioRank[b.priority];
      });

    for (const task of candidateTasks) {
      const currentFromHours = simulatedHours.get(emp.id) ?? emp.activeHours;
      const currentFromPct = Math.round((currentFromHours / emp.weekly_capacity_hours) * 100);
      if (currentFromPct <= 85) break;

      const taskTokens = new Set([...tokenize(task.title), ...tokenize(task.description)]);
      // Find best receiver with available capacity
      const receivers = workloads
        .filter((r) => r.id !== emp.id && r.workloadStatus !== 'Overloaded')
        .map((r) => {
          const rHours = simulatedHours.get(r.id) ?? r.activeHours;
          const free = r.weekly_capacity_hours - rHours;
          const newPct = Math.round(((rHours + task.estimated_hours) / r.weekly_capacity_hours) * 100);
          const empTokens = new Set([...tokenize(r.skills), ...tokenize(r.job_title), ...tokenize(r.department)]);
          const matches = [...taskTokens].filter((tok) => empTokens.has(tok));
          return { ...r, rHours, free, newPct, matches };
        })
        .filter((r) => r.free >= task.estimated_hours && r.newPct <= 90)
        .sort((a, b) => {
          if (b.matches.length !== a.matches.length) return b.matches.length - a.matches.length;
          return a.newPct - b.newPct;
        });

      if (receivers.length === 0) continue;
      const target = receivers[0];
      const recKey = `redistribute:task:${task.id}:to:${target.id}`;
      if (actedSet.has(recKey)) continue;

      const newFromHours = Number(Math.max(0, currentFromHours - task.estimated_hours).toFixed(1));
      const newFromPct = Math.round((newFromHours / emp.weekly_capacity_hours) * 100);
      const targetCurrentPct = Math.round((target.rHours / target.weekly_capacity_hours) * 100);

      const skillNote =
        target.matches.length > 0
          ? ` Skill match on ${target.matches.slice(0, 3).join(', ')}.`
          : ` Available cross-functional capacity in ${target.department}.`;

      redistributions.push({
        recommendationKey: recKey,
        type: 'redistribute',
        taskId: task.id,
        taskTitle: task.title,
        taskPriority: task.priority,
        taskStatus: task.status,
        estimatedHours: task.estimated_hours,
        fromEmployee: { id: emp.id, name: emp.name, currentPct: currentFromPct, projectedPct: newFromPct },
        toEmployee: { id: target.id, name: target.name, currentPct: targetCurrentPct, projectedPct: target.newPct },
        reason: `${emp.name} is at ${currentFromPct}% capacity (${currentFromHours}h / ${emp.weekly_capacity_hours}h). Moving "${task.title}" (${task.estimated_hours}h) reduces ${emp.name}'s load to ${newFromPct}% while keeping ${target.name} at ${target.newPct}% capacity.${skillNote}`,
      });

      simulatedHours.set(emp.id, newFromHours);
      simulatedHours.set(target.id, target.rHours + task.estimated_hours);
    }
  }

  // 3. Overdue & Deadline Risks
  const workloadMap = new Map(workloads.map((w) => [w.id, w]));
  const deadlineRisks = [];

  for (const task of tasks) {
    if (task.status === 'Completed') continue;
    const assignee = workloadMap.get(task.assigned_to);
    const isOverdue = task.due_date < today;
    const isDueSoon = task.due_date >= today && task.due_date <= soonDate;
    const daysDelta = daysBetween(today, task.due_date);

    let riskLevel = null;
    const reasons = [];

    if (isOverdue) {
      riskLevel = 'High';
      reasons.push(`${Math.abs(daysDelta)} day(s) past due date (${task.due_date})`);
    } else if (isDueSoon && task.status === 'Blocked') {
      riskLevel = 'High';
      reasons.push(`Due in ${daysDelta} day(s) while status is Blocked`);
    } else if (isDueSoon && assignee?.workloadStatus === 'Overloaded') {
      riskLevel = 'Medium';
      reasons.push(`Due in ${daysDelta} day(s) and assignee ${assignee.name} is overloaded (${assignee.utilizationPct}%)`);
    } else if (isDueSoon && task.status === 'Pending' && task.estimated_hours >= 6) {
      riskLevel = 'Medium';
      reasons.push(`Not yet started (${task.estimated_hours}h estimated) with deadline in ${daysDelta} day(s)`);
    }

    if (task.status === 'Blocked' && !isOverdue && !isDueSoon) {
      riskLevel = 'Medium';
      reasons.push(`Currently blocked${task.blocker_reason ? `: ${task.blocker_reason}` : ''}`);
    }

    if (!riskLevel) continue;

    const suggestedDueDate = addDaysIsoDate(isOverdue ? today : task.due_date, 3);
    const recKey = `extend_deadline:task:${task.id}:${suggestedDueDate}`;
    const alreadyActed = actedSet.has(recKey);

    deadlineRisks.push({
      taskId: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.due_date,
      estimatedHours: task.estimated_hours,
      assigneeId: task.assigned_to,
      assigneeName: task.assignee_name,
      riskLevel,
      isOverdue,
      reason: reasons.join('. '),
      suggestedAction: !alreadyActed
        ? {
            recommendationKey: recKey,
            type: 'extend_deadline',
            label: `Extend due date to ${suggestedDueDate}`,
            suggestedDueDate,
          }
        : null,
    });
  }

  deadlineRisks.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    return a.dueDate.localeCompare(b.dueDate);
  });

  // 4. Work Update Summaries (Real aggregation of latest updates)
  const recentUpdates = db
    .prepare(`
      SELECT wu.*, u.name AS employee_name, u.department, t.title AS task_title
      FROM work_updates wu
      JOIN users u ON u.id = wu.user_id
      LEFT JOIN tasks t ON t.id = wu.task_id
      ORDER BY wu.created_at DESC
      LIMIT 25
    `)
    .all();

  const totalHoursLogged = Number(
    recentUpdates.reduce((s, u) => s + Number(u.hours_spent || 0), 0).toFixed(1)
  );
  const moodCounts = { Manageable: 0, Busy: 0, Heavy: 0, Overloaded: 0 };
  const blockersMentioned = [];
  const unreviewedCount = recentUpdates.filter((u) => !u.reviewed_at).length;

  for (const u of recentUpdates) {
    if (moodCounts[u.mood_workload] !== undefined) moodCounts[u.mood_workload] += 1;
    if (u.blockers && u.blockers.trim()) {
      blockersMentioned.push({
        employeeName: u.employee_name,
        blocker: u.blockers.trim(),
        updateId: u.id,
      });
    }
  }

  // Per-employee concise digest
  const perEmployeeSummaries = workloads.map((emp) => {
    const empUpdates = recentUpdates.filter((u) => u.user_id === emp.id);
    if (empUpdates.length === 0) {
      return {
        employeeId: emp.id,
        employeeName: emp.name,
        department: emp.department,
        updateCount: 0,
        hoursLogged: 0,
        latestMood: null,
        digest: 'No recent daily updates submitted yet.',
      };
    }
    const hrs = Number(empUpdates.reduce((s, u) => s + Number(u.hours_spent || 0), 0).toFixed(1));
    const latest = empUpdates[0];
    const blockerText = latest.blockers ? ` Blocker flagged: "${latest.blockers}".` : '';
    return {
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      updateCount: empUpdates.length,
      hoursLogged: hrs,
      latestMood: latest.mood_workload,
      digest: `Logged ${hrs}h across ${empUpdates.length} update(s). Latest (${latest.mood_workload}): ${latest.summary}${blockerText}`,
    };
  });

  const updateSummary = {
    totalUpdates: recentUpdates.length,
    totalHoursLogged,
    unreviewedCount,
    moodCounts,
    blockersMentioned,
    executiveSummary:
      recentUpdates.length === 0
        ? 'No daily work updates have been submitted yet.'
        : `Across ${recentUpdates.length} recent daily update(s), the team logged ${totalHoursLogged}h. ${
            moodCounts.Overloaded + moodCounts.Heavy > 0
              ? `${moodCounts.Overloaded + moodCounts.Heavy} update(s) signaled Heavy or Overloaded capacity.`
              : 'All recent updates reported Manageable or Busy workload levels.'
          } ${
            blockersMentioned.length > 0
              ? `${blockersMentioned.length} active blocker(s) were reported in updates.`
              : 'No blockers were reported in updates.'
          }`,
    perEmployeeSummaries,
  };

  // 5. Actionable Manager Productivity Suggestions
  const productivitySuggestions = [];
  const utils = workloads.map((w) => w.utilizationPct);
  const maxUtil = utils.length ? Math.max(...utils) : 0;
  const minUtil = utils.length ? Math.min(...utils) : 0;
  const spread = maxUtil - minUtil;

  if (redistributions.length > 0) {
    productivitySuggestions.push({
      id: 'sug-balance',
      category: 'Workload Balance',
      priority: 'High',
      title: `Approve ${redistributions.length} AI workload redistribution(s)`,
      description: `Team utilization currently spans from ${minUtil}% to ${maxUtil}% (${spread}% spread). Reassigning queued tasks relieves overloaded contributors without delaying delivery.`,
    });
  }

  const openReportsCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM workload_reports WHERE status = 'Open'")
    .get().cnt;
  if (openReportsCount > 0) {
    productivitySuggestions.push({
      id: 'sug-reports',
      category: 'Employee Wellbeing',
      priority: 'High',
      title: `Review ${openReportsCount} open difficulty/workload report(s)`,
      description: 'Employees flagged workload pressure or technical blockers. Responding promptly prevents burnout and builds trust.',
    });
  }

  const blockedCount = tasks.filter((t) => t.status === 'Blocked').length;
  if (blockedCount > 0) {
    productivitySuggestions.push({
      id: 'sug-blockers',
      category: 'Flow Efficiency',
      priority: 'High',
      title: `Unblock ${blockedCount} stalled task(s)`,
      description: 'Blocked tasks freeze active capacity. Resolve external dependencies or temporarily park blocked items so assignees can focus on clear deliverables.',
    });
  }

  if (unreviewedCount > 0) {
    productivitySuggestions.push({
      id: 'sug-updates',
      category: 'Feedback Loop',
      priority: 'Medium',
      title: `Acknowledge ${unreviewedCount} unreviewed daily update(s)`,
      description: 'Leaving brief manager comments on daily updates keeps alignment high and surfaces hidden risks early.',
    });
  }

  const availableStaff = workloads.filter((w) => w.workloadStatus === 'Available');
  if (availableStaff.length > 0) {
    productivitySuggestions.push({
      id: 'sug-capacity',
      category: 'Capacity Planning',
      priority: 'Low',
      title: `${availableStaff.map((s) => s.name).join(' & ')} have available bandwidth`,
      description: `Combined ${availableStaff.reduce((s, a) => s + a.freeHours, 0)}h of open weekly capacity ready for upcoming priority tasks or cross-training.`,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    workloads,
    overloadedCount: workloads.filter((w) => w.workloadStatus === 'Overloaded').length,
    redistributions,
    deadlineRisks,
    updateSummary,
    productivitySuggestions,
  };
}
