import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CheckSquare,
  Clock,
  TrendingUp,
  AlertTriangle,
  Award,
  MessageSquareText,
  Search,
  ArrowRight,
  Flame,
  CheckCircle2,
} from 'lucide-react';
import { api, formatDate, formatDateTime, getTodayIso } from '../lib/api.js';
import {
  AlertBanner,
  Card,
  EmptyState,
  Modal,
  StatTile,
  StatusBadge,
  WorkloadBar,
} from '../components/ui.jsx';
import ProfilePage from './ProfilePage.jsx';

export default function EmployeeWorkspace({ user, activeTab, onTabChange, onUserUpdated, onRefreshNotifications }) {
  const [dash, setDash] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [reports, setReports] = useState([]);
  const [feedbackItems, setFeedbackItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', message: '' });

  // Filters for My Tasks
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');

  // Task Update Modal (for logging hours / blocker reason)
  const [editingTask, setEditingTask] = useState(null);
  const [taskPatch, setTaskPatch] = useState({ status: 'In Progress', actual_hours: 0, blocker_reason: '' });
  const [savingTask, setSavingTask] = useState(false);

  // Daily Update Form
  const [updateForm, setUpdateForm] = useState({
    task_id: '',
    summary: '',
    hours_spent: '4',
    mood_workload: 'Manageable',
    blockers: '',
  });
  const [submittingUpdate, setSubmittingUpdate] = useState(false);

  // Report Difficulty Form
  const [reportForm, setReportForm] = useState({
    task_id: '',
    category: 'Excessive Workload',
    severity: 'High',
    description: '',
  });
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [dashRes, updRes, repRes, fbRes] = await Promise.all([
        api.get('/api/dashboard/employee'),
        api.get('/api/updates'),
        api.get('/api/reports'),
        api.get('/api/feedback'),
      ]);
      setDash(dashRes);
      setUpdates(updRes.updates || []);
      setReports(repRes.reports || []);
      setFeedbackItems(fbRes.items || []);
    } catch (err) {
      setBanner({ type: 'error', message: err.message || 'Failed to load workspace data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openTaskModal = (task, presetStatus) => {
    setEditingTask(task);
    setTaskPatch({
      status: presetStatus || task.status,
      actual_hours: task.actual_hours ?? 0,
      blocker_reason: task.blocker_reason || '',
    });
  };

  const handleQuickStatusChange = async (task, newStatus) => {
    if (newStatus === 'Blocked') {
      openTaskModal(task, 'Blocked');
      return;
    }
    try {
      await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
      setBanner({ type: 'success', message: `Updated "${task.title}" to ${newStatus}.` });
      await loadData();
      onRefreshNotifications?.();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleSaveTaskModal = async (e) => {
    e.preventDefault();
    if (taskPatch.status === 'Blocked' && !taskPatch.blocker_reason.trim()) {
      setBanner({ type: 'error', message: 'Please explain the blocker reason before saving.' });
      return;
    }
    setSavingTask(true);
    try {
      await api.patch(`/api/tasks/${editingTask.id}`, {
        status: taskPatch.status,
        actual_hours: Number(taskPatch.actual_hours || 0),
        blocker_reason: taskPatch.blocker_reason.trim(),
      });
      setEditingTask(null);
      setBanner({ type: 'success', message: 'Task progress saved.' });
      await loadData();
      onRefreshNotifications?.();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSavingTask(false);
    }
  };

  const handleSubmitUpdate = async (e) => {
    e.preventDefault();
    setBanner({ type: '', message: '' });
    if (updateForm.summary.trim().length < 5) {
      setBanner({ type: 'error', message: 'Please write at least 5 characters in your daily summary.' });
      return;
    }
    setSubmittingUpdate(true);
    try {
      await api.post('/api/updates', {
        task_id: updateForm.task_id ? Number(updateForm.task_id) : null,
        summary: updateForm.summary.trim(),
        hours_spent: Number(updateForm.hours_spent || 0),
        mood_workload: updateForm.mood_workload,
        blockers: updateForm.blockers.trim(),
      });
      setUpdateForm({ task_id: '', summary: '', hours_spent: '4', mood_workload: 'Manageable', blockers: '' });
      setBanner({ type: 'success', message: 'Daily work update submitted.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSubmittingUpdate(false);
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setBanner({ type: '', message: '' });
    if (reportForm.description.trim().length < 10) {
      setBanner({ type: 'error', message: 'Please describe the difficulty in at least 10 characters.' });
      return;
    }
    setSubmittingReport(true);
    try {
      await api.post('/api/reports', {
        task_id: reportForm.task_id ? Number(reportForm.task_id) : null,
        category: reportForm.category,
        severity: reportForm.severity,
        description: reportForm.description.trim(),
      });
      setReportForm({ task_id: '', category: 'Excessive Workload', severity: 'High', description: '' });
      setBanner({ type: 'success', message: 'Workload / difficulty report sent to management.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSubmittingReport(false);
    }
  };

  const filteredTasks = useMemo(() => {
    if (!dash?.tasks) return [];
    return dash.tasks.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (!t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [dash, statusFilter, priorityFilter, searchTerm]);

  if (activeTab === 'profile') {
    return <ProfilePage user={user} onUserUpdated={onUserUpdated} />;
  }

  if (loading || !dash) {
    return (
      <div className="py-12 text-center text-sm text-[#4F6865]" role="status">
        Loading your workspace...
      </div>
    );
  }

  const today = getTodayIso();
  const { metrics, todaysPriorities, recentFeedback } = dash;

  return (
    <div className="space-y-6">
      {banner.message && (
        <AlertBanner
          type={banner.type}
          message={banner.message}
          onDismiss={() => setBanner({ type: '', message: '' })}
        />
      )}

      {/* ==================== OVERVIEW TAB ==================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Welcome & Quick Report Banner */}
          <Card
            surface={metrics.workloadStatus === 'Overloaded' ? 'blush' : 'mint'}
            shadow={metrics.workloadStatus === 'Overloaded' ? 'coral' : 'teal'}
            className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <span className="section-label">Personal Capacity Check</span>
              <h2 className="font-heading text-xl sm:text-2xl text-[#0B3B36] mt-1">
                {metrics.workloadStatus === 'Overloaded'
                  ? `Heads up, ${user.name.split(' ')[0]} — your queue is at ${metrics.utilizationPct}% capacity`
                  : `Welcome back, ${user.name.split(' ')[0]}`}
              </h2>
              <p className="text-sm text-[#4F6865] mt-1 max-w-2xl">
                {metrics.workloadStatus === 'Overloaded'
                  ? 'You have more estimated work than your weekly capacity. Report workload pressure anytime so your manager can rebalance tasks.'
                  : `You have ${metrics.activeCount} active task(s) totaling ${metrics.activeHours}h out of your ${metrics.capacityHours}h weekly capacity.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button type="button" onClick={() => onTabChange('report')} className="btn-primary">
                <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Report a Problem</span>
                <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => onTabChange('updates')} className="btn-secondary">
                Submit Daily Update →
              </button>
            </div>
          </Card>

          {/* KPI Stat Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatTile
              label="Current Workload"
              value={`${metrics.utilizationPct}%`}
              subtext={`${metrics.activeHours}h assigned / ${metrics.capacityHours}h cap (${metrics.workloadStatus})`}
              icon={Clock}
              surface="teal"
              shadow="yellow"
            />
            <StatTile
              label="Assigned Tasks"
              value={metrics.activeCount}
              subtext={`${metrics.pendingCount} pending · ${metrics.inProgressCount} in progress · ${metrics.blockedCount} blocked`}
              icon={CheckSquare}
              surface="white"
            />
            <StatTile
              label="Completed Tasks"
              value={metrics.completedCount}
              subtext={`${metrics.completedHours}h delivered across completed items`}
              icon={CheckCircle2}
              surface="cream"
            />
            <StatTile
              label="Personal Progress"
              value={`${metrics.completionRate}%`}
              subtext={
                metrics.overdueCount > 0
                  ? `${metrics.overdueCount} overdue item(s) need attention`
                  : 'All active deadlines on track'
              }
              icon={TrendingUp}
              surface="white"
            />
          </div>

          {/* Workload Progress Meter */}
          <Card surface="white" className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div>
                <h3 className="font-heading text-base text-[#0B3B36]">Weekly Workload Balance</h3>
                <p className="text-xs text-[#4F6865]">
                  Sustainable target is 45%–85% of your {metrics.capacityHours}h weekly capacity.
                </p>
              </div>
              <StatusBadge value={metrics.workloadStatus} />
            </div>
            <WorkloadBar pct={metrics.utilizationPct} label="My weekly workload utilization" />
          </Card>

          {/* Today's Priorities & Feedback Split */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card surface="white" className="lg:col-span-2 p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Flame size={18} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
                  <h3 className="font-heading text-lg text-[#0B3B36]">Today&apos;s Priorities</h3>
                </div>
                <button type="button" onClick={() => onTabChange('tasks')} className="btn-secondary text-xs">
                  View all tasks →
                </button>
              </div>

              {todaysPriorities.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No urgent tasks due today"
                  description="All high-priority and today-due tasks are cleared. Check My Tasks for upcoming work."
                />
              ) : (
                <ul className="space-y-3">
                  {todaysPriorities.map((task) => {
                    const isOverdue = task.due_date < today;
                    return (
                      <li
                        key={task.id}
                        className="p-4 rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] hover:border-[#0E6B62] transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge value={task.priority} />
                              <StatusBadge value={task.status} />
                              {isOverdue && (
                                <span className="text-xs font-bold text-[#9E2A22]">
                                  Overdue ({formatDate(task.due_date)})
                                </span>
                              )}
                            </div>
                            <h4 className="font-heading text-base text-[#0B3B36] mt-1.5">{task.title}</h4>
                            <p className="text-xs text-[#4F6865] mt-0.5">
                              Est: {task.estimated_hours}h · Due {formatDate(task.due_date)} · Assigned by {task.assigner_name}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <label htmlFor={`prio-status-${task.id}`} className="sr-only">
                              Update status for {task.title}
                            </label>
                            <select
                              id={`prio-status-${task.id}`}
                              value={task.status}
                              onChange={(e) => handleQuickStatusChange(task, e.target.value)}
                              className="text-xs font-semibold px-2.5 py-1.5 rounded-[4px] border border-[#D9E4E2] bg-[#E9F7F5] text-[#0B3B36]"
                            >
                              <option value="Pending">Pending</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Blocked">Blocked</option>
                              <option value="Completed">Completed</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => openTaskModal(task)}
                              className="btn-outline text-xs py-1.5 px-2.5"
                            >
                              Log Hours
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Manager Feedback & Badges Spotlight */}
            <Card surface="cream" shadow="coral" className="p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Award size={18} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
                  <h3 className="font-heading text-lg text-[#0B3B36]">Feedback &amp; Badges</h3>
                </div>
                <button type="button" onClick={() => onTabChange('feedback')} className="btn-secondary text-xs">
                  All →
                </button>
              </div>
              {recentFeedback.length === 0 ? (
                <p className="text-sm text-[#4F6865]">No manager feedback or achievements yet.</p>
              ) : (
                <ul className="space-y-3">
                  {recentFeedback.slice(0, 4).map((fb) => (
                    <li key={fb.id} className="p-3.5 rounded-[5px] bg-[#FFFFFF] border border-[#D9E4E2]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="section-label text-[#0E6B62]">{fb.type}</span>
                        {fb.badge && (
                          <span className="px-2 py-0.5 rounded-[4px] bg-[#FFCE32] text-[#0B3B36] text-[11px] font-bold">
                            {fb.badge}
                          </span>
                        )}
                      </div>
                      <p className="font-heading text-sm text-[#0B3B36] mt-1">{fb.title}</p>
                      <p className="text-xs text-[#4F6865] mt-1">{fb.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ==================== MY TASKS TAB ==================== */}
      {activeTab === 'tasks' && (
        <div className="space-y-5">
          <Card surface="mint" className="p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search
                size={16}
                strokeWidth={1.5}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                aria-hidden="true"
              />
              <label htmlFor="emp-task-search" className="sr-only">
                Search my tasks
              </label>
              <input
                id="emp-task-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search tasks by title or description..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="emp-status-filter" className="sr-only">
                Filter by status
              </label>
              <select
                id="emp-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] text-[#0B3B36]"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Blocked">Blocked</option>
                <option value="Completed">Completed</option>
              </select>

              <label htmlFor="emp-prio-filter" className="sr-only">
                Filter by priority
              </label>
              <select
                id="emp-prio-filter"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] text-[#0B3B36]"
              >
                <option value="All">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </Card>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No matching tasks"
              description="Try clearing your search or status filter."
            />
          ) : (
            <div className="space-y-3">
              {filteredTasks.map((task) => {
                const isOverdue = task.status !== 'Completed' && task.due_date < today;
                return (
                  <Card key={task.id} surface="white" className="p-5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge value={task.status} />
                          <StatusBadge value={task.priority} />
                          <span className="text-xs text-[#4F6865]">
                            Est: <strong className="text-[#0B3B36]">{task.estimated_hours}h</strong> · Actual:{' '}
                            <strong className="text-[#0B3B36]">{task.actual_hours}h</strong>
                          </span>
                          <span className={`text-xs font-medium ${isOverdue ? 'text-[#9E2A22] font-bold' : 'text-[#4F6865]'}`}>
                            Due: {formatDate(task.due_date)} {isOverdue ? '(Overdue)' : ''}
                          </span>
                        </div>
                        <h3 className="font-heading text-lg text-[#0B3B36]">{task.title}</h3>
                        {task.description && <p className="text-sm text-[#4F6865]">{task.description}</p>}
                        {task.status === 'Blocked' && task.blocker_reason && (
                          <p className="text-xs text-[#9E2A22] bg-[#FDF2EE] border border-[#FF7F73] rounded-[4px] px-3 py-1.5 mt-2">
                            <strong>Blocker:</strong> {task.blocker_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label htmlFor={`task-sel-${task.id}`} className="sr-only">
                          Status for {task.title}
                        </label>
                        <select
                          id={`task-sel-${task.id}`}
                          value={task.status}
                          onChange={(e) => handleQuickStatusChange(task, e.target.value)}
                          className="px-3 py-2 text-sm font-semibold rounded-[5px] border border-[#D9E4E2] bg-[#E9F7F5] text-[#0B3B36]"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Blocked">Blocked</option>
                          <option value="Completed">Completed</option>
                        </select>
                        <button type="button" onClick={() => openTaskModal(task)} className="btn-outline">
                          Update Details
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== DAILY UPDATES TAB ==================== */}
      {activeTab === 'updates' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <Card surface="blush" shadow="teal" className="lg:col-span-2 p-6 h-fit">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquareText size={18} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
              <h2 className="font-heading text-lg text-[#0B3B36]">Submit Daily Work Update</h2>
            </div>
            <form onSubmit={handleSubmitUpdate} className="space-y-4">
              <div>
                <label htmlFor="upd-task" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Related Task (optional)
                </label>
                <select
                  id="upd-task"
                  value={updateForm.task_id}
                  onChange={(e) => setUpdateForm((p) => ({ ...p, task_id: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                >
                  <option value="">General daily update</option>
                  {dash.tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="upd-hours" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Hours Spent
                  </label>
                  <input
                    id="upd-hours"
                    type="number"
                    min="0"
                    max="24"
                    step="0.5"
                    value={updateForm.hours_spent}
                    onChange={(e) => setUpdateForm((p) => ({ ...p, hours_spent: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                  />
                </div>
                <div>
                  <label htmlFor="upd-mood" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Workload Feeling
                  </label>
                  <select
                    id="upd-mood"
                    value={updateForm.mood_workload}
                    onChange={(e) => setUpdateForm((p) => ({ ...p, mood_workload: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                  >
                    <option value="Manageable">Manageable</option>
                    <option value="Busy">Busy</option>
                    <option value="Heavy">Heavy</option>
                    <option value="Overloaded">Overloaded</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="upd-summary" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  What did you accomplish today?
                </label>
                <textarea
                  id="upd-summary"
                  rows={4}
                  required
                  value={updateForm.summary}
                  onChange={(e) => setUpdateForm((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="Describe completed work, milestones, and next focus..."
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                />
              </div>

              <div>
                <label htmlFor="upd-blockers" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Blockers or Slowdowns (optional)
                </label>
                <input
                  id="upd-blockers"
                  type="text"
                  value={updateForm.blockers}
                  onChange={(e) => setUpdateForm((p) => ({ ...p, blockers: e.target.value }))}
                  placeholder="Any dependency, unclear spec, or overload?"
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                />
              </div>

              <button type="submit" disabled={submittingUpdate} className="btn-primary w-full">
                <span>{submittingUpdate ? 'Submitting...' : 'Submit Daily Update'}</span>
                <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </Card>

          <div className="lg:col-span-3 space-y-3">
            <h2 className="font-heading text-lg text-[#0B3B36]">Your Recent Updates ({updates.length})</h2>
            {updates.length === 0 ? (
              <EmptyState
                icon={MessageSquareText}
                title="No updates submitted yet"
                description="Share your first daily work update using the form."
              />
            ) : (
              updates.map((u) => (
                <Card key={u.id} surface="white" className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={u.mood_workload} />
                      <span className="text-xs font-semibold text-[#0B3B36]">{u.hours_spent}h logged</span>
                      {u.task_title && (
                        <span className="text-xs text-[#0E6B62] bg-[#E9F7F5] px-2 py-0.5 rounded">
                          {u.task_title}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#4F6865]">{formatDateTime(u.created_at)}</span>
                  </div>
                  <p className="text-sm text-[#0B3B36] mt-2.5">{u.summary}</p>
                  {u.blockers && (
                    <p className="text-xs text-[#9E2A22] mt-2 bg-[#FDF2EE] px-3 py-1.5 rounded border border-[#FF7F73]">
                      <strong>Blocker:</strong> {u.blockers}
                    </p>
                  )}
                  {u.manager_comment && (
                    <div className="mt-3 pt-3 border-t border-[#D9E4E2] text-xs text-[#0E6B62]">
                      <strong>Manager Review:</strong> {u.manager_comment}
                    </div>
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== REPORT DIFFICULTY TAB ==================== */}
      {activeTab === 'report' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <Card surface="blush" shadow="coral" className="lg:col-span-2 p-6 h-fit">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={18} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
              <h2 className="font-heading text-lg text-[#0B3B36]">Report Excessive Workload or Difficulty</h2>
            </div>
            <p className="text-xs text-[#4F6865] mb-4">
              Your report alerts management immediately and feeds into the AI rebalancing engine so work can be redistributed fairly.
            </p>
            <form onSubmit={handleSubmitReport} className="space-y-4">
              <div>
                <label htmlFor="rep-cat" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Difficulty Category
                </label>
                <select
                  id="rep-cat"
                  value={reportForm.category}
                  onChange={(e) => setReportForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                >
                  <option value="Excessive Workload">Excessive Workload</option>
                  <option value="Tight Deadline">Tight Deadline</option>
                  <option value="Technical Blocker">Technical Blocker</option>
                  <option value="Unclear Requirements">Unclear Requirements</option>
                  <option value="Resource Constraint">Resource Constraint</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rep-sev" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Severity
                  </label>
                  <select
                    id="rep-sev"
                    value={reportForm.severity}
                    onChange={(e) => setReportForm((p) => ({ ...p, severity: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rep-task" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Related Task
                  </label>
                  <select
                    id="rep-task"
                    value={reportForm.task_id}
                    onChange={(e) => setReportForm((p) => ({ ...p, task_id: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                  >
                    <option value="">General workload</option>
                    {dash.tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="rep-desc" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Describe the issue &amp; what help you need
                </label>
                <textarea
                  id="rep-desc"
                  rows={4}
                  required
                  value={reportForm.description}
                  onChange={(e) => setReportForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="E.g., Carrying 46h across 4 urgent items; need help reassigning or extending deadline..."
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                />
              </div>

              <button type="submit" disabled={submittingReport} className="btn-primary w-full">
                <span>{submittingReport ? 'Sending...' : 'Submit Report to Manager'}</span>
                <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </Card>

          <div className="lg:col-span-3 space-y-3">
            <h2 className="font-heading text-lg text-[#0B3B36]">Your Submitted Reports ({reports.length})</h2>
            {reports.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="No workload or difficulty reports"
                description="Use the form on the left whenever your workload feels unsustainable or a blocker slows you down."
              />
            ) : (
              reports.map((r) => (
                <Card key={r.id} surface="white" className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={r.status} />
                      <StatusBadge value={r.severity} />
                      <span className="text-xs font-bold text-[#0B3B36]">{r.category}</span>
                    </div>
                    <span className="text-xs text-[#4F6865]">{formatDateTime(r.created_at)}</span>
                  </div>
                  {r.task_title && (
                    <p className="text-xs text-[#0E6B62] mt-1.5 font-medium">Task: {r.task_title}</p>
                  )}
                  <p className="text-sm text-[#0B3B36] mt-2">{r.description}</p>
                  {r.manager_response && (
                    <div className="mt-3 p-3 rounded-[5px] bg-[#E9F7F5] border border-[#26C2B3] text-xs text-[#0B3B36]">
                      <strong>Manager Response:</strong> {r.manager_response}
                    </div>
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== FEEDBACK & ACHIEVEMENTS TAB ==================== */}
      {activeTab === 'feedback' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-xl text-[#0B3B36]">Manager Feedback &amp; Achievements</h2>
            <span className="text-sm text-[#4F6865]">{feedbackItems.length} record(s)</span>
          </div>
          {feedbackItems.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No feedback or achievements yet"
              description="Recognition badges and coaching notes from your manager will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {feedbackItems.map((item) => (
                <Card
                  key={item.id}
                  surface={item.type === 'Achievement' ? 'cream' : 'white'}
                  shadow={item.type === 'Achievement' ? 'coral' : 'none'}
                  className="p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="section-label text-[#0E6B62]">{item.type}</span>
                    {item.badge && (
                      <span className="px-2.5 py-0.5 rounded-[4px] bg-[#FFCE32] border border-[#0B3B36] text-[#0B3B36] text-xs font-bold">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <h3 className="font-heading text-lg text-[#0B3B36] mt-2">{item.title}</h3>
                  <p className="text-sm text-[#4F6865] mt-1.5">{item.message}</p>
                  <p className="text-xs text-[#4F6865] mt-3 pt-2 border-t border-[#D9E4E2]">
                    From <strong className="text-[#0B3B36]">{item.manager_name}</strong> · {formatDate(item.created_at)}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== LOG HOURS / BLOCKER MODAL ==================== */}
      <Modal
        isOpen={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        title={editingTask ? `Update Task: ${editingTask.title}` : ''}
        subtitle="Update status, record actual hours spent, or document a blocker."
      >
        <form onSubmit={handleSaveTaskModal} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="modal-status" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Status
              </label>
              <select
                id="modal-status"
                value={taskPatch.status}
                onChange={(e) => setTaskPatch((p) => ({ ...p, status: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Blocked">Blocked</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div>
              <label htmlFor="modal-hours" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Actual Hours Logged
              </label>
              <input
                id="modal-hours"
                type="number"
                min="0"
                max="500"
                step="0.5"
                value={taskPatch.actual_hours}
                onChange={(e) => setTaskPatch((p) => ({ ...p, actual_hours: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
          </div>

          {taskPatch.status === 'Blocked' && (
            <div>
              <label htmlFor="modal-blocker" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Blocker Reason <span className="text-[#9E2A22]">*</span>
              </label>
              <textarea
                id="modal-blocker"
                rows={3}
                required
                value={taskPatch.blocker_reason}
                onChange={(e) => setTaskPatch((p) => ({ ...p, blocker_reason: e.target.value }))}
                placeholder="Explain what is blocking this task so your manager can help..."
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#FF7F73] bg-[#FDF2EE]"
              />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEditingTask(null)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={savingTask} className="btn-primary">
              <span>{savingTask ? 'Saving...' : 'Save Progress'}</span>
              <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
