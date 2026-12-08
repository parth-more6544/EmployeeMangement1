import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  CheckSquare,
  AlertTriangle,
  Sparkles,
  Plus,
  Search,
  ArrowRight,
  Clock,
  CheckCircle2,
  BarChart3,
  MessageSquareText,
  Award,
  Trash2,
  Pencil,
  UserPlus,
  CalendarClock,
  RefreshCw,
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

export default function ManagerWorkspace({ user, activeTab, onTabChange, onUserUpdated, onRefreshNotifications }) {
  const [dash, setDash] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [reports, setReports] = useState([]);
  const [feedbackItems, setFeedbackItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', message: '' });

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  // Assign / Edit Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assigned_to: '',
    priority: 'Medium',
    estimated_hours: '6',
    due_date: getTodayIso(),
    status: 'Pending',
  });
  const [aiCandidates, setAiCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [savingTask, setSavingTask] = useState(false);

  // Add / Edit Employee Modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [empForm, setEmpForm] = useState({
    name: '',
    email: '',
    password: 'Employee@123',
    job_title: '',
    department: 'Product Engineering',
    weekly_capacity_hours: '40',
    skills: '',
    location: '',
  });
  const [savingEmp, setSavingEmp] = useState(false);

  // Feedback / Achievement Modal
  const [fbModalEmp, setFbModalEmp] = useState(null);
  const [fbForm, setFbForm] = useState({ type: 'Feedback', title: '', message: '', badge: '' });
  const [savingFb, setSavingFb] = useState(false);

  // Update Review / Report Response state
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [reportDrafts, setReportDrafts] = useState({});
  const [actingRecKey, setActingRecKey] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [dashRes, taskRes, updRes, repRes, fbRes] = await Promise.all([
        api.get('/api/dashboard/manager'),
        api.get('/api/tasks'),
        api.get('/api/updates'),
        api.get('/api/reports'),
        api.get('/api/feedback'),
      ]);
      setDash(dashRes);
      setTasks(taskRes.tasks || []);
      setUpdates(updRes.updates || []);
      setReports(repRes.reports || []);
      setFeedbackItems(fbRes.items || []);
    } catch (err) {
      setBanner({ type: 'error', message: err.message || 'Failed to load manager data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Fetch AI assignee recommendations when form changes or requested
  const fetchAiCandidates = async (overrideForm) => {
    const f = overrideForm || taskForm;
    setLoadingCandidates(true);
    try {
      const res = await api.post('/api/ai/recommend-assignee', {
        title: f.title,
        description: f.description,
        estimatedHours: Number(f.estimated_hours || 4),
        priority: f.priority,
      });
      setAiCandidates(res.candidates || []);
      if (!f.assigned_to && res.candidates?.length > 0) {
        setTaskForm((prev) => ({ ...prev, assigned_to: String(res.candidates[0].employeeId) }));
      }
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoadingCandidates(false);
    }
  };

  const openNewTaskModal = () => {
    const defaultEmp = dash?.workloads?.[0]?.id ? String(dash.workloads[0].id) : '';
    const d = new Date();
    d.setDate(d.getDate() + 3);
    const initial = {
      title: '',
      description: '',
      assigned_to: defaultEmp,
      priority: 'Medium',
      estimated_hours: '6',
      due_date: d.toISOString().slice(0, 10),
      status: 'Pending',
    };
    setEditingTask(null);
    setTaskForm(initial);
    setAiCandidates([]);
    setTaskModalOpen(true);
    fetchAiCandidates(initial);
  };

  const openEditTaskModal = (task) => {
    const initial = {
      title: task.title,
      description: task.description || '',
      assigned_to: String(task.assigned_to),
      priority: task.priority,
      estimated_hours: String(task.estimated_hours),
      due_date: task.due_date,
      status: task.status,
    };
    setEditingTask(task);
    setTaskForm(initial);
    setAiCandidates([]);
    setTaskModalOpen(true);
    fetchAiCandidates(initial);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    setBanner({ type: '', message: '' });
    if (taskForm.title.trim().length < 3) {
      setBanner({ type: 'error', message: 'Task title must be at least 3 characters.' });
      return;
    }
    setSavingTask(true);
    try {
      const payload = {
        ...taskForm,
        assigned_to: Number(taskForm.assigned_to),
        estimated_hours: Number(taskForm.estimated_hours),
      };
      if (editingTask) {
        await api.patch(`/api/tasks/${editingTask.id}`, payload);
        setBanner({ type: 'success', message: `Task "${taskForm.title}" updated.` });
      } else {
        await api.post('/api/tasks', payload);
        setBanner({ type: 'success', message: `Task "${taskForm.title}" assigned.` });
      }
      setTaskModalOpen(false);
      await loadAll();
      onRefreshNotifications?.();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSavingTask(false);
    }
  };

  const handleQuickReassign = async (task, newEmployeeId) => {
    try {
      await api.patch(`/api/tasks/${task.id}`, { assigned_to: Number(newEmployeeId) });
      setBanner({ type: 'success', message: `Reassigned "${task.title}" successfully.` });
      await loadAll();
      onRefreshNotifications?.();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleDeleteTask = async (task) => {
    try {
      await api.delete(`/api/tasks/${task.id}`);
      setBanner({ type: 'success', message: `Deleted task "${task.title}".` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleApproveAI = async (rec) => {
    setActingRecKey(rec.recommendationKey);
    try {
      if (rec.type === 'redistribute') {
        await api.post('/api/ai/approve', {
          recommendationKey: rec.recommendationKey,
          type: 'redistribute',
          taskId: rec.taskId,
          toUserId: rec.toEmployee.id,
        });
        setBanner({
          type: 'success',
          message: `Approved: "${rec.taskTitle}" reassigned from ${rec.fromEmployee.name} to ${rec.toEmployee.name}.`,
        });
      } else if (rec.type === 'extend_deadline') {
        await api.post('/api/ai/approve', {
          recommendationKey: rec.recommendationKey,
          type: 'extend_deadline',
          taskId: rec.taskId,
          suggestedDueDate: rec.suggestedDueDate,
        });
        setBanner({
          type: 'success',
          message: `Approved: Due date extended to ${rec.suggestedDueDate}.`,
        });
      }
      await loadAll();
      onRefreshNotifications?.();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setActingRecKey('');
    }
  };

  const handleDismissAI = async (recommendationKey, type) => {
    setActingRecKey(recommendationKey);
    try {
      await api.post('/api/ai/dismiss', { recommendationKey, type });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setActingRecKey('');
    }
  };

  const openAddEmployee = () => {
    setEditingEmp(null);
    setEmpForm({
      name: '',
      email: '',
      password: 'Employee@123',
      job_title: '',
      department: 'Product Engineering',
      weekly_capacity_hours: '40',
      skills: '',
      location: '',
    });
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp) => {
    setEditingEmp(emp);
    setEmpForm({
      name: emp.name,
      email: emp.email,
      password: '',
      job_title: emp.job_title,
      department: emp.department,
      weekly_capacity_hours: String(emp.weekly_capacity_hours),
      skills: emp.skills || '',
      location: emp.location || '',
    });
    setEmpModalOpen(true);
  };

  const handleSaveEmployee = async (e) => {
    e.preventDefault();
    setSavingEmp(true);
    try {
      if (editingEmp) {
        await api.patch(`/api/employees/${editingEmp.id}`, {
          name: empForm.name,
          job_title: empForm.job_title,
          department: empForm.department,
          weekly_capacity_hours: Number(empForm.weekly_capacity_hours),
          skills: empForm.skills,
          location: empForm.location,
        });
        setBanner({ type: 'success', message: `Updated ${empForm.name}'s profile.` });
      } else {
        await api.post('/api/employees', {
          ...empForm,
          weekly_capacity_hours: Number(empForm.weekly_capacity_hours),
        });
        setBanner({ type: 'success', message: `Added ${empForm.name} to the team.` });
      }
      setEmpModalOpen(false);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSavingEmp(false);
    }
  };

  const handleDeleteEmployee = async (emp) => {
    try {
      await api.delete(`/api/employees/${emp.id}`);
      setBanner({ type: 'success', message: `Removed employee record for ${emp.name}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleSaveFeedback = async (e) => {
    e.preventDefault();
    if (!fbModalEmp) return;
    setSavingFb(true);
    try {
      await api.post('/api/feedback', {
        employee_id: fbModalEmp.id,
        ...fbForm,
      });
      setBanner({ type: 'success', message: `${fbForm.type} sent to ${fbModalEmp.name}.` });
      setFbModalEmp(null);
      setFbForm({ type: 'Feedback', title: '', message: '', badge: '' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSavingFb(false);
    }
  };

  const handleReviewUpdate = async (updateId) => {
    try {
      await api.patch(`/api/updates/${updateId}/review`, {
        manager_comment: reviewDrafts[updateId] || 'Reviewed and noted.',
      });
      setBanner({ type: 'success', message: 'Daily update marked as reviewed.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleResolveReport = async (reportId, nextStatus) => {
    try {
      await api.patch(`/api/reports/${reportId}`, {
        status: nextStatus,
        manager_response: reportDrafts[reportId] || `Marked ${nextStatus} by ${user.name}.`,
      });
      setBanner({ type: 'success', message: `Report marked as ${nextStatus}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (assigneeFilter && String(t.assigned_to) !== assigneeFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !t.title.toLowerCase().includes(q) &&
          !t.description.toLowerCase().includes(q) &&
          !t.assignee_name.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [tasks, statusFilter, priorityFilter, assigneeFilter, searchTerm]);

  if (activeTab === 'profile') {
    return <ProfilePage user={user} onUserUpdated={onUserUpdated} />;
  }

  if (loading || !dash) {
    return (
      <div className="py-12 text-center text-sm text-[#4F6865]" role="status">
        Loading manager console...
      </div>
    );
  }

  const today = getTodayIso();
  const { metrics, workloads, departmentStats, ai } = dash;

  return (
    <div className="space-y-6">
      {banner.message && (
        <AlertBanner
          type={banner.type}
          message={banner.message}
          onDismiss={() => setBanner({ type: '', message: '' })}
        />
      )}

      {/* ==================== MANAGER OVERVIEW TAB ==================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Action Header Banner */}
          <Card surface="mint" shadow="teal" className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="section-label">Executive Operations Summary</span>
              <h2 className="font-heading text-xl sm:text-2xl text-[#0B3B36] mt-1">
                Team Health &amp; Capacity Overview
              </h2>
              <p className="text-sm text-[#4F6865] mt-1">
                {metrics.overloadedEmployees > 0
                  ? `${metrics.overloadedEmployees} team member(s) are currently overloaded and ${ai.redistributions.length} AI redistribution(s) are ready for your approval.`
                  : 'All team members are operating within sustainable weekly capacity.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button type="button" onClick={openNewTaskModal} className="btn-primary">
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Assign Task</span>
                <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => onTabChange('ai')} className="btn-outline">
                <Sparkles size={15} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
                <span>Open AI Assistant</span>
              </button>
            </div>
          </Card>

          {/* Top KPI Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatTile
              label="Total Employees"
              value={metrics.totalEmployees}
              subtext={`Avg utilization: ${metrics.avgUtilization}% · ${metrics.overloadedEmployees} overloaded`}
              icon={Users}
              surface="teal"
              shadow="yellow"
            />
            <StatTile
              label="Active Tasks"
              value={metrics.activeTasks}
              subtext={`${metrics.completedTasks} completed (${metrics.completionRate}% completion rate)`}
              icon={CheckSquare}
              surface="white"
            />
            <StatTile
              label="Pending & Overdue"
              value={`${metrics.pendingTasks} / ${metrics.overdueTasks}`}
              subtext={`${metrics.blockedTasks} blocked task(s) requiring attention`}
              icon={AlertTriangle}
              surface={metrics.overdueTasks > 0 ? 'blush' : 'white'}
            />
            <StatTile
              label="AI Recommendations"
              value={ai.redistributions.length + ai.deadlineRisks.length}
              subtext={`${metrics.openReportsCount} open difficulty report(s)`}
              icon={Sparkles}
              surface="cream"
            />
          </div>

          {/* Workload Overview + AI Recommendations Split */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Employee Workload Overview */}
            <Card surface="white" className="lg:col-span-3 p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-heading text-lg text-[#0B3B36]">Employee Workload Overview</h3>
                  <p className="text-xs text-[#4F6865]">
                    Calculated live from active task hours vs. weekly capacity.
                  </p>
                </div>
                <button type="button" onClick={() => onTabChange('team')} className="btn-secondary text-xs">
                  Manage team →
                </button>
              </div>
              <div className="space-y-4">
                {workloads.map((emp) => (
                  <div
                    key={emp.id}
                    className="p-3.5 rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] hover:border-[#0E6B62] transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={emp.avatar_url || '/avatars/default.svg'}
                          alt=""
                          className="w-9 h-9 rounded-[5px] border border-[#D9E4E2] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-heading text-sm text-[#0B3B36] truncate">{emp.name}</p>
                          <p className="text-xs text-[#4F6865] truncate">
                            {emp.job_title} · {emp.department}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#0B3B36]">
                          {emp.activeHours}h / {emp.weekly_capacity_hours}h ({emp.utilizationPct}%)
                        </span>
                        <StatusBadge value={emp.workloadStatus} />
                      </div>
                    </div>
                    <WorkloadBar pct={emp.utilizationPct} label={`${emp.name} workload`} />
                    <p className="text-[11px] text-[#4F6865] mt-1.5">
                      {emp.activeTaskCount} active · {emp.completedTaskCount} completed
                      {emp.blockedTaskCount > 0 ? ` · ${emp.blockedTaskCount} blocked` : ''}
                      {emp.overdueTaskCount > 0 ? ` · ${emp.overdueTaskCount} overdue` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            {/* AI-Generated Recommendations Spotlight */}
            <Card surface="cream" shadow="coral" className="lg:col-span-2 p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles size={18} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
                    <h3 className="font-heading text-lg text-[#0B3B36]">AI Recommendations</h3>
                  </div>
                  <button type="button" onClick={() => onTabChange('ai')} className="btn-secondary text-xs">
                    Full view →
                  </button>
                </div>

                {ai.redistributions.length === 0 && ai.deadlineRisks.length === 0 ? (
                  <p className="text-sm text-[#4F6865]">
                    No urgent rebalancing or deadline actions needed right now.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {ai.redistributions.slice(0, 2).map((rec) => (
                      <div
                        key={rec.recommendationKey}
                        className="p-3.5 rounded-[5px] bg-[#FFFFFF] border border-[#D9E4E2] space-y-2"
                      >
                        <span className="section-label text-[#0E6B62]">Workload Rebalance</span>
                        <p className="font-heading text-sm text-[#0B3B36]">
                          Move &ldquo;{rec.taskTitle}&rdquo; → {rec.toEmployee.name}
                        </p>
                        <p className="text-xs text-[#4F6865]">{rec.reason}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={actingRecKey === rec.recommendationKey}
                            onClick={() => handleApproveAI(rec)}
                            className="btn-primary text-xs py-1.5 px-3"
                          >
                            Approve →
                          </button>
                          <button
                            type="button"
                            disabled={actingRecKey === rec.recommendationKey}
                            onClick={() => handleDismissAI(rec.recommendationKey, 'redistribute')}
                            className="btn-outline text-xs py-1.5 px-2.5"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}

                    {ai.productivitySuggestions.slice(0, 2).map((sug) => (
                      <div key={sug.id} className="p-3 rounded-[5px] bg-[#E9F7F5] border border-[#D9E4E2]">
                        <span className="section-label text-[#0E6B62]">{sug.category}</span>
                        <p className="text-xs font-bold text-[#0B3B36] mt-0.5">{sug.title}</p>
                        <p className="text-xs text-[#4F6865] mt-0.5">{sug.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#D9E4E2]">
                <span className="section-label block mb-1">Daily Update Digest</span>
                <p className="text-xs text-[#0B3B36]">{ai.updateSummary.executiveSummary}</p>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== AI ASSISTANT TAB ==================== */}
      {activeTab === 'ai' && (
        <div className="space-y-6">
          <Card surface="teal" shadow="yellow" className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="section-label !text-[#FFCE32]">Deterministic Data-Driven AI Engine</span>
              <h2 className="font-heading text-2xl text-[#FFFFFF] mt-1">
                FLOWOPS AI Productivity Assistant
              </h2>
              <p className="text-sm text-[#E9F7F5] mt-1 max-w-2xl">
                Analyzes live task hours, capacity limits, skill tags, deadlines, and employee difficulty reports. Approve any suggested change to apply it directly to the database.
              </p>
            </div>
            <button type="button" onClick={loadAll} className="btn-primary shrink-0">
              <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Refresh Analysis</span>
            </button>
          </Card>

          {/* 1. Workload Redistribution Suggestions */}
          <section aria-labelledby="ai-redist-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 id="ai-redist-heading" className="font-heading text-lg text-[#0B3B36]">
                1. Workload Redistribution Recommendations ({ai.redistributions.length})
              </h3>
              <span className="text-xs text-[#4F6865]">Triggered when utilization exceeds safe capacity</span>
            </div>

            {ai.redistributions.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="Team workloads are balanced"
                description="No employees currently exceed safe capacity thresholds requiring task redistribution."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ai.redistributions.map((rec) => (
                  <Card key={rec.recommendationKey} surface="white" shadow="coral" className="p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <StatusBadge value={rec.taskPriority} />
                        <span className="text-xs font-semibold text-[#0E6B62]">
                          {rec.estimatedHours}h Task · {rec.taskStatus}
                        </span>
                      </div>
                      <h4 className="font-heading text-base text-[#0B3B36]">
                        Reassign &ldquo;{rec.taskTitle}&rdquo;
                      </h4>
                      <div className="mt-2.5 p-3 rounded-[5px] bg-[#FDF7E2] border border-[#D9E4E2] text-xs space-y-1">
                        <p>
                          <strong>From:</strong> {rec.fromEmployee.name} ({rec.fromEmployee.currentPct}% →{' '}
                          <span className="text-[#0E6B62] font-bold">{rec.fromEmployee.projectedPct}%</span>)
                        </p>
                        <p>
                          <strong>To:</strong> {rec.toEmployee.name} ({rec.toEmployee.currentPct}% →{' '}
                          <span className="text-[#0E6B62] font-bold">{rec.toEmployee.projectedPct}%</span>)
                        </p>
                      </div>
                      <p className="text-xs text-[#4F6865] mt-2.5 leading-relaxed">
                        <strong className="text-[#0B3B36]">Why AI recommends this:</strong> {rec.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 pt-2 border-t border-[#D9E4E2]">
                      <button
                        type="button"
                        disabled={actingRecKey === rec.recommendationKey}
                        onClick={() => handleApproveAI(rec)}
                        className="btn-primary text-xs py-2 px-3.5"
                      >
                        Approve Redistribution →
                      </button>
                      <button
                        type="button"
                        disabled={actingRecKey === rec.recommendationKey}
                        onClick={() => handleDismissAI(rec.recommendationKey, 'redistribute')}
                        className="btn-outline text-xs py-2 px-3"
                      >
                        Dismiss
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* 2. Overdue & Deadline Risk Detection */}
          <section aria-labelledby="ai-risk-heading" className="space-y-3">
            <h3 id="ai-risk-heading" className="font-heading text-lg text-[#0B3B36]">
              2. Overdue Tasks &amp; Deadline Risk Analysis ({ai.deadlineRisks.length})
            </h3>
            {ai.deadlineRisks.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No deadline risks detected"
                description="All active tasks have healthy buffer time and no overdue items."
              />
            ) : (
              <div className="space-y-3">
                {ai.deadlineRisks.map((risk) => (
                  <Card key={risk.taskId} surface={risk.isOverdue ? 'blush' : 'white'} className="p-4 sm:p-5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge value={risk.riskLevel === 'High' ? 'High' : 'Medium'} />
                          <StatusBadge value={risk.status} />
                          <span className="text-xs font-semibold text-[#0B3B36]">
                            Assignee: {risk.assigneeName}
                          </span>
                          <span className="text-xs text-[#4F6865]">Due: {formatDate(risk.dueDate)}</span>
                        </div>
                        <h4 className="font-heading text-base text-[#0B3B36]">{risk.title}</h4>
                        <p className="text-xs text-[#4F6865]">
                          <strong className="text-[#0B3B36]">Risk Reason:</strong> {risk.reason}
                        </p>
                      </div>

                      {risk.suggestedAction && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={actingRecKey === risk.suggestedAction.recommendationKey}
                            onClick={() =>
                              handleApproveAI({
                                recommendationKey: risk.suggestedAction.recommendationKey,
                                type: 'extend_deadline',
                                taskId: risk.taskId,
                                suggestedDueDate: risk.suggestedAction.suggestedDueDate,
                              })
                            }
                            className="btn-primary text-xs py-2 px-3"
                          >
                            {risk.suggestedAction.label} →
                          </button>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* 3. Work Update Summaries & Actionable Suggestions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card surface="mint" className="p-6 space-y-4">
              <h3 className="font-heading text-lg text-[#0B3B36]">
                3. AI Summary of Employee Work Updates
              </h3>
              <p className="text-sm text-[#0B3B36] bg-[#FFFFFF] border border-[#D9E4E2] rounded-[5px] p-3.5">
                {ai.updateSummary.executiveSummary}
              </p>
              <div className="space-y-2.5">
                {ai.updateSummary.perEmployeeSummaries.map((s) => (
                  <div key={s.employeeId} className="p-3 rounded-[5px] bg-[#FFFFFF] border border-[#D9E4E2]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm text-[#0B3B36]">{s.employeeName}</span>
                      {s.latestMood && <StatusBadge value={s.latestMood} />}
                    </div>
                    <p className="text-xs text-[#4F6865] mt-1">{s.digest}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card surface="white" className="p-6 space-y-4">
              <h3 className="font-heading text-lg text-[#0B3B36]">
                4. Actionable Manager Productivity Suggestions
              </h3>
              <div className="space-y-3">
                {ai.productivitySuggestions.map((sug) => (
                  <div key={sug.id} className="p-4 rounded-[5px] bg-[#FDF7E2] border border-[#D9E4E2]">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="section-label text-[#0E6B62]">{sug.category}</span>
                      <StatusBadge value={sug.priority} />
                    </div>
                    <h4 className="font-heading text-sm text-[#0B3B36]">{sug.title}</h4>
                    <p className="text-xs text-[#4F6865] mt-1">{sug.description}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== TASKS & REDISTRIBUTION TAB ==================== */}
      {activeTab === 'tasks' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl text-[#0B3B36]">All Team Tasks ({filteredTasks.length})</h2>
              <p className="text-xs text-[#4F6865]">
                Assign new work with AI capacity recommendations or redistribute tasks immediately.
              </p>
            </div>
            <button type="button" onClick={openNewTaskModal} className="btn-primary">
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Assign New Task</span>
              <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <Card surface="mint" className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search
                size={16}
                strokeWidth={1.5}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                aria-hidden="true"
              />
              <label htmlFor="mgr-task-search" className="sr-only">
                Search tasks
              </label>
              <input
                id="mgr-task-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by task title, description, or employee..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Blocked">Blocked</option>
              <option value="Completed">Completed</option>
            </select>

            <div className="flex gap-2">
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="flex-1 px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
              >
                <option value="All">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              <select
                aria-label="Filter by employee"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="flex-1 px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
              >
                <option value="">All Staff</option>
                {workloads.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No matching tasks found"
              description="Adjust your filters or assign a new task."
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
                            Est: <strong className="text-[#0B3B36]">{task.estimated_hours}h</strong>
                          </span>
                          <span className={`text-xs ${isOverdue ? 'text-[#9E2A22] font-bold' : 'text-[#4F6865]'}`}>
                            Due: {formatDate(task.due_date)} {isOverdue ? '(Overdue)' : ''}
                          </span>
                        </div>
                        <h3 className="font-heading text-base text-[#0B3B36]">{task.title}</h3>
                        {task.description && <p className="text-xs text-[#4F6865]">{task.description}</p>}
                        {task.status === 'Blocked' && task.blocker_reason && (
                          <p className="text-xs text-[#9E2A22] bg-[#FDF2EE] border border-[#FF7F73] px-2.5 py-1 rounded mt-1">
                            <strong>Blocker:</strong> {task.blocker_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="flex flex-col">
                          <label htmlFor={`reassign-${task.id}`} className="text-[10px] uppercase font-bold text-[#4F6865]">
                            Assignee (Redistribute)
                          </label>
                          <select
                            id={`reassign-${task.id}`}
                            value={task.assigned_to}
                            onChange={(e) => handleQuickReassign(task, e.target.value)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-[4px] border border-[#D9E4E2] bg-[#E9F7F5] text-[#0B3B36]"
                          >
                            {workloads.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({w.utilizationPct}%)
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => openEditTaskModal(task)}
                          aria-label={`Edit ${task.title}`}
                          className="btn-outline text-xs py-2 px-2.5 mt-3.5"
                        >
                          <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task)}
                          aria-label={`Delete ${task.title}`}
                          className="p-2 mt-3.5 rounded-[5px] border border-[#D9E4E2] text-[#9E2A22] hover:bg-[#FDF2EE]"
                        >
                          <Trash2 size={15} strokeWidth={1.5} />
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

      {/* ==================== TEAM & WORKLOAD TAB ==================== */}
      {activeTab === 'team' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl text-[#0B3B36]">Team Directory &amp; Capacity ({workloads.length})</h2>
              <p className="text-xs text-[#4F6865]">
                Add employees, adjust weekly capacity hours, or recognize achievements.
              </p>
            </div>
            <button type="button" onClick={openAddEmployee} className="btn-primary">
              <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Add Employee</span>
              <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workloads.map((emp) => (
              <Card
                key={emp.id}
                surface={emp.workloadStatus === 'Overloaded' ? 'blush' : 'white'}
                shadow={emp.workloadStatus === 'Overloaded' ? 'coral' : 'none'}
                className="p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={emp.avatar_url || '/avatars/default.svg'}
                        alt=""
                        className="w-12 h-12 rounded-[6px] border border-[#D9E4E2] bg-[#FFFFFF] object-cover"
                      />
                      <div>
                        <h3 className="font-heading text-base text-[#0B3B36]">{emp.name}</h3>
                        <p className="text-xs text-[#4F6865]">
                          {emp.job_title} · {emp.department}
                        </p>
                        <p className="text-[11px] text-[#4F6865]">{emp.email}</p>
                      </div>
                    </div>
                    <StatusBadge value={emp.workloadStatus} />
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-[#0B3B36]">
                      <span>Weekly Load: {emp.activeHours}h / {emp.weekly_capacity_hours}h</span>
                      <span>{emp.utilizationPct}%</span>
                    </div>
                    <WorkloadBar pct={emp.utilizationPct} label={`${emp.name} weekly utilization`} />
                  </div>

                  <ul className="mt-3 space-y-1 text-xs text-[#4F6865]">
                    {emp.workloadReasons.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>

                  {emp.skills && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {emp.skills.split(',').map((s) => (
                        <span
                          key={s}
                          className="px-2 py-0.5 text-[11px] rounded bg-[#E9F7F5] text-[#0E6B62] border border-[#D9E4E2]"
                        >
                          {s.trim()}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#D9E4E2]">
                  <button
                    type="button"
                    onClick={() => {
                      setFbModalEmp(emp);
                      setFbForm({ type: 'Achievement', title: '', message: '', badge: 'Team Star' });
                    }}
                    className="btn-outline text-xs py-1.5 px-2.5"
                  >
                    <Award size={14} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
                    <span>Feedback / Badge</span>
                  </button>
                  <button type="button" onClick={() => openEditEmployee(emp)} className="btn-outline text-xs py-1.5 px-2.5">
                    <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteEmployee(emp)}
                    aria-label={`Remove ${emp.name}`}
                    className="ml-auto p-1.5 rounded-[5px] border border-[#D9E4E2] text-[#9E2A22] hover:bg-[#FDF2EE]"
                  >
                    <Trash2 size={15} strokeWidth={1.5} />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ==================== DAILY UPDATES TAB ==================== */}
      {activeTab === 'updates' && (
        <div className="space-y-5">
          <Card surface="mint" className="p-5">
            <span className="section-label">AI Update Digest</span>
            <p className="text-sm text-[#0B3B36] mt-1">{ai.updateSummary.executiveSummary}</p>
          </Card>

          <div className="space-y-3">
            {updates.map((u) => (
              <Card key={u.id} surface="white" className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <img src={u.avatar_url || '/avatars/default.svg'} alt="" className="w-9 h-9 rounded-[5px] border border-[#D9E4E2]" />
                    <div>
                      <p className="font-heading text-sm text-[#0B3B36]">{u.employee_name}</p>
                      <p className="text-xs text-[#4F6865]">
                        {u.department} · {u.hours_spent}h logged {u.task_title ? `· ${u.task_title}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={u.mood_workload} />
                    <span className="text-xs text-[#4F6865]">{formatDateTime(u.created_at)}</span>
                  </div>
                </div>

                <p className="text-sm text-[#0B3B36] mt-3">{u.summary}</p>
                {u.blockers && (
                  <p className="text-xs text-[#9E2A22] bg-[#FDF2EE] border border-[#FF7F73] rounded-[4px] px-3 py-1.5 mt-2">
                    <strong>Blocker Reported:</strong> {u.blockers}
                  </p>
                )}

                <div className="mt-3 pt-3 border-t border-[#D9E4E2]">
                  {u.reviewed_at ? (
                    <p className="text-xs text-[#0E6B62]">
                      <strong>Reviewed:</strong> {u.manager_comment}
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <label htmlFor={`rev-${u.id}`} className="sr-only">
                        Manager comment for {u.employee_name}
                      </label>
                      <input
                        id={`rev-${u.id}`}
                        type="text"
                        value={reviewDrafts[u.id] || ''}
                        onChange={(e) => setReviewDrafts((p) => ({ ...p, [u.id]: e.target.value }))}
                        placeholder="Add brief feedback or acknowledgment..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-[5px] border border-[#D9E4E2]"
                      />
                      <button
                        type="button"
                        onClick={() => handleReviewUpdate(u.id)}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        Mark Reviewed →
                      </button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ==================== DIFFICULTY REPORTS TAB ==================== */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <h2 className="font-heading text-xl text-[#0B3B36]">
            Employee Workload &amp; Difficulty Reports ({reports.length})
          </h2>
          {reports.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No difficulty reports"
              description="Employee-submitted workload and blocker alerts will appear here."
            />
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <Card key={r.id} surface={r.status === 'Open' ? 'blush' : 'white'} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <StatusBadge value={r.status} />
                      <StatusBadge value={r.severity} />
                      <span className="font-heading text-sm text-[#0B3B36]">
                        {r.employee_name} — {r.category}
                      </span>
                    </div>
                    <span className="text-xs text-[#4F6865]">{formatDateTime(r.created_at)}</span>
                  </div>
                  {r.task_title && (
                    <p className="text-xs text-[#0E6B62] mt-1 font-medium">Related Task: {r.task_title}</p>
                  )}
                  <p className="text-sm text-[#0B3B36] mt-2">{r.description}</p>

                  {r.status !== 'Resolved' ? (
                    <div className="mt-3 pt-3 border-t border-[#D9E4E2] flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        aria-label={`Response to ${r.employee_name}`}
                        value={reportDrafts[r.id] || ''}
                        onChange={(e) => setReportDrafts((p) => ({ ...p, [r.id]: e.target.value }))}
                        placeholder="Write response or action plan..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                      />
                      {r.status === 'Open' && (
                        <button
                          type="button"
                          onClick={() => handleResolveReport(r.id, 'Acknowledged')}
                          className="btn-outline text-xs py-1.5 px-3"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r.id, 'Resolved')}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        Resolve →
                      </button>
                    </div>
                  ) : (
                    <p className="mt-3 pt-2 border-t border-[#D9E4E2] text-xs text-[#0E6B62]">
                      <strong>Resolution:</strong> {r.manager_response}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TEAM ANALYTICS TAB ==================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatTile label="Team Completion Rate" value={`${metrics.completionRate}%`} subtext={`${metrics.completedTasks} of ${metrics.totalTasks} tasks finished`} icon={BarChart3} surface="teal" shadow="yellow" />
            <StatTile label="Average Capacity Used" value={`${metrics.avgUtilization}%`} subtext="Target healthy band: 60%–85%" icon={Clock} surface="cream" />
            <StatTile label="Active Blockers" value={metrics.blockedTasks} subtext={`${metrics.overdueTasks} overdue deliverable(s)`} icon={AlertTriangle} surface="blush" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card surface="white" className="p-6">
              <h3 className="font-heading text-lg text-[#0B3B36] mb-4">Capacity Utilization by Employee</h3>
              <div className="space-y-4">
                {workloads.map((w) => (
                  <div key={w.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[#0B3B36]">
                      <span>{w.name}</span>
                      <span>
                        {w.activeHours}h / {w.weekly_capacity_hours}h ({w.utilizationPct}%)
                      </span>
                    </div>
                    <WorkloadBar pct={w.utilizationPct} label={`${w.name} capacity bar`} />
                  </div>
                ))}
              </div>
            </Card>

            <Card surface="white" className="p-6 space-y-5">
              <div>
                <h3 className="font-heading text-lg text-[#0B3B36] mb-3">Task Status Distribution</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Pending', count: metrics.pendingTasks, bg: 'bg-[#FDF7E2]' },
                    { label: 'In Progress', count: metrics.inProgressTasks, bg: 'bg-[#E9F7F5]' },
                    { label: 'Blocked', count: metrics.blockedTasks, bg: 'bg-[#FDF2EE]' },
                    { label: 'Completed', count: metrics.completedTasks, bg: 'bg-[#0E6B62] text-[#FFFFFF]' },
                  ].map((b) => (
                    <div key={b.label} className={`p-3 rounded-[5px] border border-[#D9E4E2] ${b.bg}`}>
                      <span className="text-xs font-semibold block opacity-85">{b.label}</span>
                      <span className="font-heading text-2xl font-bold">{b.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-heading text-lg text-[#0B3B36] mb-3">Department Load &amp; Output</h3>
                <div className="space-y-2.5">
                  {departmentStats.map((d) => (
                    <div
                      key={d.department}
                      className="flex items-center justify-between p-3 rounded-[5px] bg-[#E9F7F5] border border-[#D9E4E2] text-xs"
                    >
                      <div>
                        <p className="font-heading text-sm text-[#0B3B36]">{d.department}</p>
                        <p className="text-[#4F6865]">{d.employees} member(s) · {d.active} active · {d.completed} done</p>
                      </div>
                      <span className="font-heading text-base font-bold text-[#0E6B62]">{d.avgUtilization}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== ASSIGN / EDIT TASK MODAL (WITH AI RECOMMENDER) ==================== */}
      <Modal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title={editingTask ? 'Edit Task & Rebalance' : 'Assign New Task with AI Capacity Check'}
        subtitle="AI ranks employees based on free weekly hours, skill match, and current blockers."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <label htmlFor="t-title" className="block text-sm font-semibold text-[#0B3B36] mb-1">
              Task Title <span className="text-[#9E2A22]">*</span>
            </label>
            <input
              id="t-title"
              type="text"
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Build React Analytics Filter Bar"
              className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
            />
          </div>

          <div>
            <label htmlFor="t-desc" className="block text-sm font-semibold text-[#0B3B36] mb-1">
              Description &amp; Acceptance Notes
            </label>
            <textarea
              id="t-desc"
              rows={2}
              value={taskForm.description}
              onChange={(e) => setTaskForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="t-prio" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Priority
              </label>
              <select
                id="t-prio"
                value={taskForm.priority}
                onChange={(e) => setTaskForm((p) => ({ ...p, priority: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="t-hours" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Estimated Hours
              </label>
              <input
                id="t-hours"
                type="number"
                min="0.5"
                max="120"
                step="0.5"
                required
                value={taskForm.estimated_hours}
                onChange={(e) => setTaskForm((p) => ({ ...p, estimated_hours: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
            <div>
              <label htmlFor="t-due" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Deadline
              </label>
              <input
                id="t-due"
                type="date"
                required
                value={taskForm.due_date}
                onChange={(e) => setTaskForm((p) => ({ ...p, due_date: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
          </div>

          {/* AI Candidate Recommender Box */}
          <div className="p-4 rounded-[5px] bg-[#E9F7F5] border border-[#D9E4E2] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles size={16} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
                <span className="font-heading text-sm text-[#0B3B36]">AI Assignee Recommendations</span>
              </div>
              <button
                type="button"
                onClick={() => fetchAiCandidates()}
                disabled={loadingCandidates}
                className="btn-secondary text-xs"
              >
                {loadingCandidates ? 'Analyzing...' : 'Refresh Fit Scores'}
              </button>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {aiCandidates.map((c) => {
                const selected = String(c.employeeId) === String(taskForm.assigned_to);
                return (
                  <button
                    key={c.employeeId}
                    type="button"
                    onClick={() => setTaskForm((p) => ({ ...p, assigned_to: String(c.employeeId) }))}
                    className={`w-full text-left p-2.5 rounded-[4px] border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#FDF7E2] border-[#0B3B36]'
                        : 'bg-[#FFFFFF] border-[#D9E4E2] hover:border-[#0E6B62]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-xs text-[#0B3B36]">
                        {c.name} · {c.job_title}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#0E6B62] text-[#FFFFFF]">
                        Fit {c.fitScore}/100
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4F6865] mt-0.5">{c.reason}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setTaskModalOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={savingTask} className="btn-primary">
              <span>{savingTask ? 'Saving...' : editingTask ? 'Save Changes' : 'Assign Task'}</span>
              <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </form>
      </Modal>

      {/* ==================== ADD / EDIT EMPLOYEE MODAL ==================== */}
      <Modal
        isOpen={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title={editingEmp ? `Edit Employee: ${editingEmp.name}` : 'Add New Employee'}
      >
        <form onSubmit={handleSaveEmployee} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="e-name" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Full Name *
              </label>
              <input
                id="e-name"
                type="text"
                required
                value={empForm.name}
                onChange={(e) => setEmpForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
            {!editingEmp && (
              <div>
                <label htmlFor="e-email" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Work Email *
                </label>
                <input
                  id="e-email"
                  type="email"
                  required
                  value={empForm.email}
                  onChange={(e) => setEmpForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                />
              </div>
            )}
            <div>
              <label htmlFor="e-title" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Job Title *
              </label>
              <input
                id="e-title"
                type="text"
                required
                value={empForm.job_title}
                onChange={(e) => setEmpForm((p) => ({ ...p, job_title: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
            <div>
              <label htmlFor="e-dept" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Department *
              </label>
              <input
                id="e-dept"
                type="text"
                required
                value={empForm.department}
                onChange={(e) => setEmpForm((p) => ({ ...p, department: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
            <div>
              <label htmlFor="e-cap" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Weekly Capacity (hours)
              </label>
              <input
                id="e-cap"
                type="number"
                min="5"
                max="80"
                required
                value={empForm.weekly_capacity_hours}
                onChange={(e) => setEmpForm((p) => ({ ...p, weekly_capacity_hours: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
            {!editingEmp && (
              <div>
                <label htmlFor="e-pw" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Initial Password *
                </label>
                <input
                  id="e-pw"
                  type="text"
                  required
                  value={empForm.password}
                  onChange={(e) => setEmpForm((p) => ({ ...p, password: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                />
              </div>
            )}
          </div>
          <div>
            <label htmlFor="e-skills" className="block text-sm font-semibold text-[#0B3B36] mb-1">
              Skills (comma-separated)
            </label>
            <input
              id="e-skills"
              type="text"
              value={empForm.skills}
              onChange={(e) => setEmpForm((p) => ({ ...p, skills: e.target.value }))}
              placeholder="React, SQL, UX Research"
              className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEmpModalOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={savingEmp} className="btn-primary">
              <span>{savingEmp ? 'Saving...' : editingEmp ? 'Save Employee' : 'Create Employee'}</span>
              <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </form>
      </Modal>

      {/* ==================== FEEDBACK / ACHIEVEMENT MODAL ==================== */}
      <Modal
        isOpen={Boolean(fbModalEmp)}
        onClose={() => setFbModalEmp(null)}
        title={fbModalEmp ? `Recognize or Coach ${fbModalEmp.name}` : ''}
      >
        <form onSubmit={handleSaveFeedback} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fb-type" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Type
              </label>
              <select
                id="fb-type"
                value={fbForm.type}
                onChange={(e) => setFbForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              >
                <option value="Achievement">Achievement</option>
                <option value="Feedback">Feedback</option>
              </select>
            </div>
            <div>
              <label htmlFor="fb-badge" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                Badge Label (optional)
              </label>
              <input
                id="fb-badge"
                type="text"
                value={fbForm.badge}
                onChange={(e) => setFbForm((p) => ({ ...p, badge: e.target.value }))}
                placeholder="Quality Star"
                className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="fb-title" className="block text-sm font-semibold text-[#0B3B36] mb-1">
              Title *
            </label>
            <input
              id="fb-title"
              type="text"
              required
              value={fbForm.title}
              onChange={(e) => setFbForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Great sprint delivery"
              className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
            />
          </div>
          <div>
            <label htmlFor="fb-msg" className="block text-sm font-semibold text-[#0B3B36] mb-1">
              Message *
            </label>
            <textarea
              id="fb-msg"
              rows={3}
              required
              value={fbForm.message}
              onChange={(e) => setFbForm((p) => ({ ...p, message: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFbModalEmp(null)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={savingFb} className="btn-primary">
              <span>{savingFb ? 'Sending...' : 'Send Recognition'}</span>
              <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
