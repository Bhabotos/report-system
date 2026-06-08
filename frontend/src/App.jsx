import { useState, useEffect, useRef } from 'react';
import {
  Bar,
  Line,
  Pie,
  Doughnut
} from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import {
  LayoutDashboard,
  FileSpreadsheet,
  PlusCircle,
  Users,
  Settings,
  Download,
  Moon,
  Sun,
  LogOut,
  Calendar,
  AlertCircle,
  TrendingUp,
  CheckCircle,
  User,
  Trash2,
  Edit2,
  RefreshCw,
  Cpu,
  Layers,
  Briefcase,
  Mail,
  Copy,
  Clock,
  Zap,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import ApprovalBadge from './components/ApprovalBadge';
import DailyManagementSummary from './components/DailyManagementSummary';
import MonthlyWorkReport from './components/MonthlyWorkReport';
import ReportActions from './components/ReportActions';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')) || null);
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');
  
  // Sidebar navigation tabs
  const [activeTab, setActiveTab] = useState('Dashboard');
  
  // Filters
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    month: new Date().toISOString().substring(0, 7),
    teamMember: 'All',
    projectName: 'All',
    taskType: 'All',
    status: 'All',
    region: 'All',
    client: 'All',
    priority: 'All',
    approvalStatus: 'All',
    search: ''
  });

  // Saved Views
  const [savedViews, setSavedViews] = useState([]);
  const [newViewName, setNewViewName] = useState('');

  // Dropdown Master Options
  const [masterLists, setMasterLists] = useState({
    projects: [],
    taskTypes: [],
    clients: [],
    regions: [],
    statuses: ['Pending', 'In Progress', 'Completed', 'On Hold', 'Cancelled'],
    priorities: ['Low', 'Medium', 'High', 'Critical']
  });

  // Data
  const [tasks, setTasks] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Login inputs
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');

  // Upgraded Task Entry form fields
  const [formTask, setFormTask] = useState({
    id: null,
    date: new Date().toISOString().split('T')[0],
    projectName: '',
    taskType: '',
    taskTitle: '',
    description: '',
    region: '',
    clientName: '',
    fiberCount: '',
    capacity: '',
    routeName: '',
    status: 'Pending',
    priority: 'Medium',
    dependency: '',
    remarks: '',
    expectedCompletionDate: '',
    actualCompletionDate: '',
    followUpRequired: 'No',
    plannerId: '',
    teamMemberName: '',
    approvalStatus: 'Submitted'
  });
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const fileInputRef = useRef(null);

  // Pagination & Sorting
  const [sortField, setSortField] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage] = useState(1);
  const tasksPerPage = 10;

  // Selected parameters for Reports
  const [reportDate, setReportDate] = useState(new Date().toISOString().split('T')[0]);
  const [reportMember, setReportMember] = useState('');
  const [reportProject, setReportProject] = useState('Robi Dark Core');
  const [reportStatus, setReportStatus] = useState('All');

  // Master Data Page State
  const [newMasterType, setNewMasterType] = useState('projects');
  const [newMasterName, setNewMasterName] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('member');
  const [newRealName, setNewRealName] = useState('');
  const [masterStatus, setMasterStatus] = useState('');

  // Auto daily summary template output
  const [autoDailyText, setAutoDailyText] = useState('');
  const [autoTeamDailyText, setAutoTeamDailyText] = useState('');

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('theme', next);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Authenticate
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Login failed');
      setToken(data.token);
      setUser(data.user);
      setReportMember(data.user.name);
      setFormTask(prev => ({
        ...prev,
        plannerId: String(data.user.id),
        teamMemberName: data.user.name
      }));
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setActiveTab('Dashboard');
  };

  const readJsonResponse = async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) {
        handleLogout();
      }
      throw new Error(data.message || `Request failed (${response.status})`);
    }
    return data;
  };

  // Load masters & saved filter views
  const loadInitialData = async () => {
    if (!token) return;
    try {
      const headers = { 'Authorization': `Bearer ${token}` };
      const [pRes, tRes, cRes, rRes, fRes, membersRes] = await Promise.all([
        fetch(`${API_BASE}/master/projects`, { headers }),
        fetch(`${API_BASE}/master/task-types`, { headers }),
        fetch(`${API_BASE}/master/clients`, { headers }),
        fetch(`${API_BASE}/master/regions`, { headers }),
        fetch(`${API_BASE}/filters`, { headers }),
        fetch(`${API_BASE}/team-members`, { headers })
      ]);

      const [projects, taskTypes, clients, regions, filtersList, members] = await Promise.all([
        readJsonResponse(pRes),
        readJsonResponse(tRes),
        readJsonResponse(cRes),
        readJsonResponse(rRes),
        readJsonResponse(fRes),
        readJsonResponse(membersRes)
      ]);

      setMasterLists({
        projects: Array.isArray(projects) ? projects : [],
        taskTypes: Array.isArray(taskTypes) ? taskTypes : [],
        clients: Array.isArray(clients) ? clients : [],
        regions: Array.isArray(regions) ? regions : [],
        statuses: ['Pending', 'In Progress', 'Completed', 'On Hold', 'Cancelled'],
        priorities: ['Low', 'Medium', 'High', 'Critical']
      });

      if (Array.isArray(filtersList)) setSavedViews(filtersList);
      if (Array.isArray(members)) {
        setTeamMembers(members);
        const selectedMember = user?.role === 'member' ? user.name : (members[0]?.name || '');
        setReportMember(selectedMember);
        setFormTask(prev => ({
          ...prev,
          plannerId: prev.plannerId || String(user?.role === 'member' ? user.id : (members[0]?.id || '')),
          teamMemberName: prev.teamMemberName || selectedMember
        }));
      }

      if (projects.length > 0) setFormTask(prev => ({ ...prev, projectName: projects[0].name }));
      if (taskTypes.length > 0) setFormTask(prev => ({ ...prev, taskType: taskTypes[0].name }));
      if (regions.length > 0) setFormTask(prev => ({ ...prev, region: regions[0].name }));
      if (clients.length > 0) setFormTask(prev => ({ ...prev, clientName: clients[0].name }));
    } catch (err) {
      setAuthError(`Unable to load application data: ${err.message}`);
    }
  };

  // Fetch core tasks and KPIs
  const fetchData = async () => {
    if (!token) return;
    try {
      const headers = { 'Authorization': `Bearer ${token}` };
      const params = new URLSearchParams();
      Object.keys(filters).forEach(key => {
        if (filters[key]) params.append(key, filters[key]);
      });

      const [statsRes, tasksRes] = await Promise.all([
        fetch(`${API_BASE}/analytics/dashboard?${params.toString()}`, { headers }),
        fetch(`${API_BASE}/tasks?${params.toString()}`, { headers })
      ]);

      const [stats, taskList] = await Promise.all([
        readJsonResponse(statsRes),
        readJsonResponse(tasksRes)
      ]);

      setDashboardData(stats);
      setTasks(taskList);
    } catch (err) {
      setAuthError(`Unable to connect to the backend: ${err.message}`);
    } finally {
      // Errors are surfaced through authError; successful requests update the data.
    }
  };

  useEffect(() => {
    if (token) {
      loadInitialData();
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchData();
    }
  }, [token, filters]);

  // AI Assistant Trigger
  const generateAiSummary = async () => {
    if (!token) return;
    setAiLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${token}` };
      const params = new URLSearchParams();
      Object.keys(filters).forEach(key => {
        if (filters[key]) params.append(key, filters[key]);
      });

      const res = await fetch(`${API_BASE}/analytics/ai-summary?${params.toString()}`, { headers });
      const data = await res.json();
      setAiSummary(data);
    } catch (err) {
      console.error(err);
    } finally {
      setAiLoading(false);
    }
  };

  const handleTaskSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!formTask.date || !formTask.projectName || !formTask.taskType || !formTask.taskTitle || !formTask.status) {
      setFormError('Required fields: Date, Project, Task Type, Task Title, Status');
      return;
    }

    try {
      const isEdit = formTask.id !== null;
      const url = isEdit ? `${API_BASE}/tasks/${formTask.id}` : `${API_BASE}/tasks`;
      const method = isEdit ? 'PUT' : 'POST';

      const formData = new FormData();
      Object.keys(formTask).forEach(key => {
        if (formTask[key] !== null && formTask[key] !== undefined) {
          formData.append(key, formTask[key]);
        }
      });

      if (fileInputRef.current && fileInputRef.current.files[0]) {
        formData.append('attachment', fileInputRef.current.files[0]);
      }

      const res = await fetch(url, {
        method,
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Operation failed');

      setFormSuccess(isEdit ? 'Task updated!' : 'Task submitted!');
      setFormTask(prev => ({
        ...prev,
        id: null,
        taskTitle: '',
        description: '',
        fiberCount: '',
        capacity: '',
        routeName: '',
        status: 'Pending',
        priority: 'Medium',
        dependency: '',
        remarks: '',
        expectedCompletionDate: '',
        actualCompletionDate: '',
        followUpRequired: 'No',
        approvalStatus: 'Submitted'
      }));

      if (fileInputRef.current) fileInputRef.current.value = '';
      fetchData();
      if (isEdit) {
        setTimeout(() => setActiveTab('All Tasks'), 800);
      }
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleEditClick = (task) => {
    setFormTask({
      id: task.id,
      date: task.date,
      projectName: task.project_name,
      taskType: task.task_type,
      taskTitle: task.task_title,
      description: task.description || '',
      region: task.region || '',
      clientName: task.client_name || '',
      fiberCount: task.fiber_count || '',
      capacity: task.capacity || '',
      routeName: task.route_name || '',
      status: task.status,
      priority: task.priority,
      dependency: task.dependency || '',
      remarks: task.remarks || '',
      expectedCompletionDate: task.expected_completion_date || '',
      actualCompletionDate: task.actual_completion_date || '',
      followUpRequired: task.follow_up_required || 'No',
      plannerId: String(task.planner_id || ''),
      approvalStatus: task.approval_status || 'Submitted',
      teamMemberName: task.team_member_name
    });
    setFormSuccess('');
    setFormError('');
    setActiveTab('Daily Task Entry');
  };

  const handleDeleteClick = async (id) => {
    if (!window.confirm('Delete this task update?')) return;
    try {
      const res = await fetch(`${API_BASE}/tasks/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchData();
      } else {
        const err = await res.json();
        alert(err.message || 'Failed');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleStatusChange = async (task, next) => {
    try {
      const res = await fetch(`${API_BASE}/tasks/${task.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...task,
          projectName: task.project_name,
          taskType: task.task_type,
          taskTitle: task.task_title,
          clientName: task.client_name,
          fiberCount: task.fiber_count,
          routeName: task.route_name,
          expectedCompletionDate: task.expected_completion_date,
          actualCompletionDate: task.actual_completion_date,
          followUpRequired: task.follow_up_required,
          plannerId: task.planner_id,
          teamMemberName: task.team_member_name,
          status: next
        })
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleApprovalChange = async (task, approvalStatus) => {
    try {
      const res = await fetch(`${API_BASE}/tasks/${task.id}/approval`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ approvalStatus })
      });
      await readJsonResponse(res);
      fetchData();
    } catch (err) {
      setAuthError(err.message);
    }
  };

  // Advanced filters preset controls
  const applyPresetFilter = (type) => {
    const today = new Date().toISOString().split('T')[0];
    if (type === 'Today') {
      setFilters(prev => ({ ...prev, startDate: today, endDate: today, month: '' }));
    } else if (type === 'This Month') {
      const monthPrefix = new Date().toISOString().substring(0, 7);
      setFilters(prev => ({ ...prev, month: monthPrefix, startDate: '', endDate: '' }));
    } else if (type === 'Last Month') {
      const prevDate = new Date();
      prevDate.setMonth(prevDate.getMonth() - 1);
      const prevMonthPrefix = prevDate.toISOString().substring(0, 7);
      setFilters(prev => ({ ...prev, month: prevMonthPrefix, startDate: '', endDate: '' }));
    }
  };

  // Save Filter view
  const saveFilterView = async (e) => {
    e.preventDefault();
    if (!newViewName.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/filters`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: newViewName,
          filtersJson: JSON.stringify(filters)
        })
      });
      if (res.ok) {
        setNewViewName('');
        loadInitialData();
        alert('Filter View Saved Successfully!');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddMaster = async (e) => {
    e.preventDefault();
    setMasterStatus('');
    try {
      const res = await fetch(`${API_BASE}/master/${newMasterType}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name: newMasterName.trim() })
      });
      await readJsonResponse(res);
      setNewMasterName('');
      setMasterStatus('Master option added.');
      await loadInitialData();
    } catch (err) {
      setMasterStatus(err.message);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    setMasterStatus('');
    try {
      const res = await fetch(`${API_BASE}/users`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPass,
          role: newUserRole,
          name: newRealName.trim()
        })
      });
      await readJsonResponse(res);
      setNewUserName('');
      setNewUserPass('');
      setNewUserEmail('');
      setNewRealName('');
      setMasterStatus('User created.');
    } catch (err) {
      setMasterStatus(err.message);
    }
  };

  const loadFilterView = (view) => {
    try {
      const parsed = JSON.parse(view.filters_json);
      setFilters(parsed);
    } catch (err) {
      console.error(err);
    }
  };

  const triggerExcelExport = async () => {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(k => {
      if (filters[k]) params.append(k, filters[k]);
    });
    try {
      const res = await fetch(`${API_BASE}/export/excel?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        await readJsonResponse(res);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Fiber_Planning_Report.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Export failed: ${err.message}`);
    }
  };

  const printReport = () => window.print();

  // Generate Daily summary block text
  const generateDailySummaryText = (memberName) => {
    const dailyTasks = tasks.filter(t => t.date === reportDate && t.team_member_name === memberName);
    if (dailyTasks.length === 0) {
      setAutoDailyText(`No task records found for ${memberName} on date ${reportDate}.`);
      return;
    }
    const completed = dailyTasks.filter(t => t.status === 'Completed').length;
    const inProg = dailyTasks.filter(t => t.status === 'In Progress').length;
    const pending = dailyTasks.filter(t => t.status === 'Pending').length;
    
    const projects = Array.from(new Set(dailyTasks.map(t => t.project_name))).join(', ');
    const activities = Array.from(new Set(dailyTasks.map(t => t.task_type))).join(', ');
    const critical = dailyTasks.filter(t => t.priority === 'Critical' || t.priority === 'High');

    const text = `On ${reportDate}, ${memberName} submitted ${dailyTasks.length} tasks under ${projects} projects. Major activities included ${activities}. ${completed} tasks were completed, ${inProg} tasks are in progress, and ${pending} remain pending. Blocker remarks: ${critical.map(t => t.dependency || t.remarks).filter(Boolean).join('; ') || 'No major blockers listed.'}`;
    setAutoDailyText(text);
  };

  // Copy helper
  const copyTextToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard!');
  };

  // KPI card clickable filters
  const filterByKpi = (statusVal) => {
    setFilters(prev => ({ ...prev, status: statusVal }));
    setActiveTab('All Tasks');
  };

  // Performance calculations
  const calculateProductivityScore = (metrics) => {
    if (!metrics || metrics.total === 0) return 'Needs Attention';
    const compRate = (metrics.completed / metrics.total) * 100;
    if (compRate >= 75 && metrics.activeDays >= 12) return 'Excellent';
    if (compRate >= 55) return 'Good';
    if (compRate >= 35) return 'Average';
    return 'Needs Attention';
  };

  // Filter Tasks list dynamically
  const sortedTasks = [...tasks].sort((a, b) => {
    let aVal = a[sortField];
    let bVal = b[sortField];
    if (typeof aVal === 'string') {
      return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    }
    return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
  });

  const indexOfLastTask = currentPage * tasksPerPage;
  const indexOfFirstTask = indexOfLastTask - tasksPerPage;
  const currentTasks = sortedTasks.slice(indexOfFirstTask, indexOfLastTask);

  const requestSort = (field) => {
    let order = 'asc';
    if (sortField === field && sortOrder === 'asc') {
      order = 'desc';
    }
    setSortField(field);
    setSortOrder(order);
  };

  // Smart Alerts logic
  const getSmartAlerts = () => {
    const alerts = [];
    const criticalTasks = tasks.filter(t => t.priority === 'Critical' && t.status !== 'Completed');
    const overdueTasks = tasks.filter(t => {
      if (!t.expected_completion_date || t.status === 'Completed') return false;
      return new Date(t.expected_completion_date) < new Date();
    });
    const followUpTasks = tasks.filter(t => t.follow_up_required === 'Yes' && t.status !== 'Completed');
    
    if (criticalTasks.length > 0) {
      alerts.push({
        type: 'error',
        message: `${criticalTasks.length} Critical tasks are currently blocked or pending attention!`
      });
    }
    if (overdueTasks.length > 0) {
      alerts.push({
        type: 'warning',
        message: `${overdueTasks.length} planning tasks have passed their expected completion dates.`
      });
    }
    if (followUpTasks.length > 0) {
      alerts.push({
        type: 'info',
        message: `${followUpTasks.length} updates require immediate planner follow-ups.`
      });
    }
    return alerts;
  };

  // --- CHART OPTIONS WITH DRILL DOWN FILTERS ---
  const handleChartClick = (elements, type, dataArray) => {
    if (!elements || elements.length === 0) return;
    const index = elements[0].index;
    const clickedLabel = dataArray[index];
    if (type === 'project') {
      setFilters(prev => ({ ...prev, projectName: clickedLabel }));
      setActiveTab('All Tasks');
    } else if (type === 'taskType') {
      setFilters(prev => ({ ...prev, taskType: clickedLabel }));
      setActiveTab('All Tasks');
    } else if (type === 'status') {
      setFilters(prev => ({ ...prev, status: clickedLabel }));
      setActiveTab('All Tasks');
    }
  };

  const getDailyTrendChartData = () => {
    if (!dashboardData || !dashboardData.dailyProductivityTrend) return { labels: [], datasets: [] };
    const trend = dashboardData.dailyProductivityTrend;
    return {
      labels: trend.map(t => t.date),
      datasets: [
        {
          label: 'Daily Task Volume',
          data: trend.map(t => t.count),
          fill: true,
          borderColor: '#1e3a8a',
          backgroundColor: 'rgba(30, 58, 138, 0.1)',
          tension: 0.3,
          pointBackgroundColor: '#dc2626'
        }
      ]
    };
  };

  const getPersonChartData = () => {
    if (!dashboardData || !dashboardData.personWiseSummary) return { labels: [], datasets: [] };
    const summary = dashboardData.personWiseSummary;
    return {
      labels: summary.map(s => s.name),
      datasets: [
        {
          label: 'Total Tasks',
          data: summary.map(s => s.total),
          backgroundColor: '#1e3a8a'
        },
        {
          label: 'Completed',
          data: summary.map(s => s.completed),
          backgroundColor: '#10b981'
        }
      ]
    };
  };

  const getProjectChartData = () => {
    if (!dashboardData || !dashboardData.projectWiseBreakdown) return { labels: [], datasets: [] };
    const breakdown = dashboardData.projectWiseBreakdown.slice(0, 5);
    return {
      labels: breakdown.map(b => b.project),
      datasets: [
        {
          data: breakdown.map(b => b.count),
          backgroundColor: ['#1e3a8a', '#dc2626', '#3b82f6', '#f59e0b', '#10b981']
        }
      ]
    };
  };

  const getTaskTypeChartData = () => {
    if (!dashboardData || !dashboardData.taskTypeWiseBreakdown) return { labels: [], datasets: [] };
    const breakdown = dashboardData.taskTypeWiseBreakdown.slice(0, 6);
    return {
      labels: breakdown.map(b => b.type),
      datasets: [
        {
          data: breakdown.map(b => b.count),
          backgroundColor: ['#1e3a8a', '#dc2626', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6']
        }
      ]
    };
  };

  const getRegionChartData = () => {
    const breakdown = dashboardData?.regionWiseBreakdown?.slice(0, 8) || [];
    return {
      labels: breakdown.map(item => item.region),
      datasets: [{ label: 'Tasks', data: breakdown.map(item => item.count), backgroundColor: '#3b82f6' }]
    };
  };

  const getClientChartData = () => {
    const breakdown = dashboardData?.clientWiseBreakdown?.slice(0, 8) || [];
    return {
      labels: breakdown.map(item => item.client),
      datasets: [{
        data: breakdown.map(item => item.count),
        backgroundColor: ['#1e3a8a', '#dc2626', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#0f766e', '#64748b']
      }]
    };
  };

  const getPendingChartData = () => {
    const pendingStatuses = dashboardData?.statusWiseSummary?.filter(item =>
      ['Pending', 'In Progress', 'On Hold'].includes(item.status)
    ) || [];
    return {
      labels: pendingStatuses.map(item => item.status),
      datasets: [{
        data: pendingStatuses.map(item => item.count),
        backgroundColor: ['#f59e0b', '#3b82f6', '#8b5cf6']
      }]
    };
  };

  if (!token) {
    return (
      <div className="login-container">
        <form className="login-card" onSubmit={handleLogin}>
          <div className="login-header">
            <div className="login-logo">
              <span>FP</span>
            </div>
            <h2>Fiber Planning Report System</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              Telecom Daily Work & Performance Tracker
            </p>
          </div>

          {authError && (
            <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#dc2626', padding: '10px 14px', borderRadius: '6px', marginBottom: '20px', fontSize: '0.88rem', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <AlertCircle size={16} />
              <span>{authError}</span>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Username or Email</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. ahsan or ahsan@example.com"
              value={usernameInput}
              onChange={e => setUsernameInput(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '28px' }}>
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-control"
              placeholder="••••••••"
              value={passwordInput}
              onChange={e => setPasswordInput(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '12px' }}>
            Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-logo-icon">FP</div>
          <div>
            <div className="sidebar-brand-text">FIBER PLANNING</div>
            <div className="sidebar-brand-sub">NTTN Report System</div>
          </div>
        </div>

        <div className="sidebar-menu">
          {[
            { name: 'Dashboard', icon: <LayoutDashboard size={18} /> },
            { name: 'Daily Task Entry', icon: <PlusCircle size={18} /> },
            { name: 'All Tasks', icon: <Layers size={18} /> },
            { name: 'Daily Management Summary', icon: <FileSpreadsheet size={18} />, adminOnly: true },
            { name: 'Daily Person-wise Report', icon: <User size={18} /> },
            { name: 'Team Daily Report', icon: <Users size={18} />, adminOnly: true },
            { name: 'Monthly Team Report', icon: <FileSpreadsheet size={18} />, adminOnly: true },
            { name: 'Person-wise Performance', icon: <TrendingUp size={18} />, adminOnly: true },
            { name: 'Project Report', icon: <Briefcase size={18} />, adminOnly: true },
            { name: 'Pending Task Report', icon: <AlertCircle size={18} />, adminOnly: true },
            { name: 'AI Report Assistant', icon: <Cpu size={18} />, adminOnly: true },
            { name: 'Export Center', icon: <Download size={18} />, adminOnly: true },
            { name: 'Settings', icon: <Settings size={18} />, adminOnly: true }
          ].map(item => {
            if (item.adminOnly && user?.role !== 'admin') return null;
            return (
              <button
                key={item.name}
                className={`sidebar-item ${activeTab === item.name ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(item.name);
                  setFormSuccess('');
                  setFormError('');
                }}
              >
                {item.icon}
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ backgroundColor: 'var(--primary-light)', color: 'white', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem', fontWeight: 600 }}>
              {user?.name.charAt(0)}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white' }}>{user?.name}</span>
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{user?.role}</span>
            </div>
          </div>
          <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* MAIN WRAPPER */}
      <main className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <h2 style={{ fontSize: '1.2rem', textTransform: 'uppercase', color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Fiber Planning Board</span>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'none', fontWeight: 'normal' }}>
                / {activeTab}
              </span>
            </h2>
          </div>

          <div className="topbar-right">
            <div className="topbar-user">
              <div className="topbar-avatar">{user?.name?.charAt(0)}</div>
              <div>
                <strong>{user?.name}</strong>
                <span>{user?.role === 'admin' ? 'Administrator' : 'Team Member'}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
              <Calendar size={16} style={{ color: 'var(--primary-light)' }} />
              <input
                type="month"
                className="form-control"
                style={{ padding: '6px 12px', width: '130px', margin: 0 }}
                value={filters.month}
                onChange={e => setFilters(prev => ({ ...prev, month: e.target.value }))}
              />
            </div>

            <button onClick={toggleTheme} className="btn btn-secondary" style={{ padding: '8px', borderRadius: '50%' }}>
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </header>

        {/* CONTENT */}
        <div className="content-body">

          {/* ADVANCED FILTER PANEL */}
          {['Dashboard', 'All Tasks', 'Pending Task Report', 'Export Center'].includes(activeTab) && (
            <div className="filter-bar fade-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Advanced Filter Dashboard Context
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {['Today', 'This Month', 'Last Month'].map(preset => (
                    <button key={preset} className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.75rem' }} onClick={() => applyPresetFilter(preset)}>
                      {preset}
                    </button>
                  ))}
                  <button className="btn btn-outline" style={{ padding: '4px 8px', fontSize: '0.75rem' }} onClick={() => setFilters(prev => ({ ...prev, status: 'Pending' }))}>
                    Show Pending
                  </button>
                  <button className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.75rem', color: '#dc2626' }} onClick={() => setFilters({
                    startDate: '', endDate: '', month: new Date().toISOString().substring(0, 7), teamMember: 'All', projectName: 'All', taskType: 'All', status: 'All', region: 'All', client: 'All', priority: 'All', approvalStatus: 'All', search: ''
                  })}>
                    Clear Filters
                  </button>
                </div>
              </div>

              <div className="filter-grid">
                {user?.role === 'admin' && <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Planner</label>
                  <select className="form-control" style={{ padding: '6px' }} value={filters.teamMember} onChange={e => setFilters(prev => ({ ...prev, teamMember: e.target.value }))}>
                    <option value="All">All Planners</option>
                    {teamMembers.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                  </select>
                </div>}

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Project</label>
                  <select className="form-control" style={{ padding: '6px' }} value={filters.projectName} onChange={e => setFilters(prev => ({ ...prev, projectName: e.target.value }))}>
                    <option value="All">All Projects</option>
                    {masterLists.projects.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Task Type</label>
                  <select className="form-control" style={{ padding: '6px' }} value={filters.taskType} onChange={e => setFilters(prev => ({ ...prev, taskType: e.target.value }))}>
                    <option value="All">All Types</option>
                    {masterLists.taskTypes.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Status</label>
                  <select className="form-control" style={{ padding: '6px' }} value={filters.status} onChange={e => setFilters(prev => ({ ...prev, status: e.target.value }))}>
                    <option value="All">All Statuses</option>
                    {masterLists.statuses.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Priority</label>
                  <select className="form-control" style={{ padding: '6px' }} value={filters.priority} onChange={e => setFilters(prev => ({ ...prev, priority: e.target.value }))}>
                    <option value="All">All Priorities</option>
                    {masterLists.priorities.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Approval</label>
                  <select className="form-control" style={{ padding: '6px' }} value={filters.approvalStatus} onChange={e => setFilters(prev => ({ ...prev, approvalStatus: e.target.value }))}>
                    <option value="All">All Approval States</option>
                    {['Draft', 'Submitted', 'Approved', 'Rejected'].map(status => <option key={status} value={status}>{status}</option>)}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Custom Search</label>
                  <input type="text" className="form-control" style={{ padding: '5px' }} placeholder="Task ID, Route..." value={filters.search} onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))} />
                </div>
              </div>

              {/* SAVE VIEW OPTION */}
              <form onSubmit={saveFilterView} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Saved Views:</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {savedViews.map(view => (
                    <button key={view.id} type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.75rem' }} onClick={() => loadFilterView(view)}>
                      {view.name}
                    </button>
                  ))}
                </div>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px' }}>
                  <input type="text" className="form-control" style={{ padding: '4px 8px', width: '160px', margin: 0 }} placeholder="View Name..." value={newViewName} onChange={e => setNewViewName(e.target.value)} />
                  <button type="submit" className="btn btn-outline" style={{ padding: '4px 12px', fontSize: '0.8rem' }}>Save Current View</button>
                </div>
              </form>
            </div>
          )}

          {/* SMART NOTIFICATIONS & ALERTS PANEL ON DASHBOARD */}
          {activeTab === 'Dashboard' && (
            <div className="fade-in" style={{ marginBottom: '24px' }}>
              {getSmartAlerts().map((alert, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 18px', borderRadius: '8px', backgroundColor: alert.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : (alert.type === 'warning' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(59, 130, 246, 0.1)'), color: alert.type === 'error' ? '#dc2626' : (alert.type === 'warning' ? '#d97706' : '#2563eb'), marginBottom: '8px', fontSize: '0.88rem', borderLeft: `4px solid ${alert.type === 'error' ? '#dc2626' : (alert.type === 'warning' ? '#f59e0b' : '#3b82f6')}` }}>
                  <AlertCircle size={16} />
                  <span><strong>System Alert:</strong> {alert.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* TAB: DASHBOARD */}
          {activeTab === 'Dashboard' && dashboardData && (
            <div className="fade-in">
              {/* UPGRADED KPI GRID WITH CLICK FILTERS */}
              <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => filterByKpi('All')}>
                  <div className="kpi-icon-wrapper"><Layers size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">Total Tasks</span>
                    <span className="kpi-value">{dashboardData.kpis.totalTasks}</span>
                  </div>
                </div>

                <div className="kpi-card success" style={{ cursor: 'pointer' }} onClick={() => filterByKpi('Completed')}>
                  <div className="kpi-icon-wrapper" style={{ color: 'var(--status-completed)' }}><CheckCircle size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">Completed</span>
                    <span className="kpi-value">{dashboardData.kpis.completedTasks}</span>
                  </div>
                </div>

                <div className="kpi-card accent" style={{ cursor: 'pointer' }} onClick={() => filterByKpi('Pending')}>
                  <div className="kpi-icon-wrapper" style={{ color: 'var(--accent-color)' }}><AlertCircle size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">Pending</span>
                    <span className="kpi-value">{dashboardData.kpis.pendingTasks}</span>
                  </div>
                </div>

                <div className="kpi-card warning" style={{ cursor: 'pointer' }} onClick={() => filterByKpi('In Progress')}>
                  <div className="kpi-icon-wrapper" style={{ color: 'var(--status-pending)' }}><RefreshCw size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">In Progress</span>
                    <span className="kpi-value">{dashboardData.kpis.inProgressTasks}</span>
                  </div>
                </div>

                <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => filterByKpi('On Hold')}>
                  <div className="kpi-icon-wrapper" style={{ color: 'var(--status-hold)' }}><Clock size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">On Hold</span>
                    <span className="kpi-value">{dashboardData.kpis.holdTasks}</span>
                  </div>
                </div>

                <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => { setFilters(prev => ({ ...prev, priority: 'Critical' })); setActiveTab('All Tasks'); }}>
                  <div className="kpi-icon-wrapper" style={{ color: '#dc2626' }}><Zap size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">Critical</span>
                    <span className="kpi-value">{dashboardData.kpis.criticalTasks}</span>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-icon-wrapper"><Users size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">Team size</span>
                    <span className="kpi-value">{dashboardData.kpis.teamSize}</span>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-icon-wrapper"><TrendingUp size={18} /></div>
                  <div className="kpi-info">
                    <span className="kpi-label">Working Days</span>
                    <span className="kpi-value">{dashboardData.kpis.activeWorkingDays}</span>
                  </div>
                </div>
              </div>

              {/* DYNAMIC DRILLDOWN PERFORMANCE SUMMARY INFO */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
                <div style={{ backgroundColor: 'var(--bg-card)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>COMPLETION RATE</span>
                  <p style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--status-completed)', marginTop: '4px' }}>{dashboardData.kpis.completionRate}%</p>
                </div>
                <div style={{ backgroundColor: 'var(--bg-card)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>TOP PERFORMER</span>
                  <p style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--primary-light)', marginTop: '4px' }}>{dashboardData.kpis.topPerformer}</p>
                </div>
                <div style={{ backgroundColor: 'var(--bg-card)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>MOST ACTIVE PROJECT</span>
                  <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dashboardData.kpis.mostActiveProject}</p>
                </div>
                <div style={{ backgroundColor: 'var(--bg-card)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>MOST PENDING PROJECT</span>
                  <p style={{ fontSize: '1.1rem', fontWeight: 700, color: '#dc2626', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dashboardData.kpis.mostPendingProject}</p>
                </div>
              </div>

              {/* CHARTS PANEL */}
              <div className="chart-grid">
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Daily Task Submission Trend</span>
                  <Line data={getDailyTrendChartData()} options={{ responsive: true, maintainAspectRatio: false }} />
                </div>
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Planner Work Share Contribution</span>
                  <Bar data={getPersonChartData()} options={{ responsive: true, maintainAspectRatio: false }} />
                </div>
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Project Task Share (Top 5) - Click segment to filter</span>
                  <Pie
                    data={getProjectChartData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      onClick: (e, elements) => handleChartClick(elements, 'project', dashboardData.projectWiseBreakdown.map(b => b.project))
                    }}
                  />
                </div>
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Task Category Share (Top 6) - Click segment to filter</span>
                  <Doughnut
                    data={getTaskTypeChartData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      onClick: (e, elements) => handleChartClick(elements, 'taskType', dashboardData.taskTypeWiseBreakdown.map(b => b.type))
                    }}
                  />
                </div>
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Region-wise Task Count</span>
                  <Bar data={getRegionChartData()} options={{ responsive: true, maintainAspectRatio: false }} />
                </div>
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Client-wise Task Count</span>
                  <Doughnut data={getClientChartData()} options={{ responsive: true, maintainAspectRatio: false }} />
                </div>
                <div className="chart-card">
                  <span className="chart-title" style={{ marginBottom: '10px' }}>Pending Workload</span>
                  <Doughnut
                    data={getPendingChartData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      onClick: (e, elements) => handleChartClick(elements, 'status', ['Pending', 'In Progress', 'On Hold'])
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB: DAILY TASK ENTRY */}
          {activeTab === 'Daily Task Entry' && (
            <div className="panel-card fade-in" style={{ maxWidth: '900px', margin: '0 auto' }}>
              <h3 style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '14px', marginBottom: '20px', color: 'var(--primary-color)' }}>
                {formTask.id ? `Edit Daily Task Entry [${formTask.id}]` : 'Add Daily Fiber Splicing & Route Planning Update'}
              </h3>
              
              {formError && <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#dc2626', padding: '10px 14px', borderRadius: '6px', marginBottom: '20px' }}>{formError}</div>}
              {formSuccess && <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '10px 14px', borderRadius: '6px', marginBottom: '20px' }}>{formSuccess}</div>}

              <form onSubmit={handleTaskSubmit}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label className="form-label">Update Date *</label>
                    <input type="date" className="form-control" value={formTask.date} onChange={e => setFormTask(prev => ({ ...prev, date: e.target.value }))} required />
                  </div>
                  <div>
                    <label className="form-label">Planner Name *</label>
                    {user?.role === 'admin' ? (
                      <select
                        className="form-control"
                        value={formTask.plannerId}
                        onChange={e => {
                          const member = teamMembers.find(item => String(item.id) === e.target.value);
                          setFormTask(prev => ({
                            ...prev,
                            plannerId: e.target.value,
                            teamMemberName: member?.name || ''
                          }));
                        }}
                        required
                      >
                        <option value="">Select Planner</option>
                        {teamMembers.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                      </select>
                    ) : (
                      <input type="text" className="form-control" value={user?.name || ''} disabled />
                    )}
                  </div>

                  <div>
                    <label className="form-label">Project Name *</label>
                    <select className="form-control" value={formTask.projectName} onChange={e => setFormTask(prev => ({ ...prev, projectName: e.target.value }))} required>
                      <option value="">Select Project</option>
                      {masterLists.projects.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Task Type *</label>
                    <select className="form-control" value={formTask.taskType} onChange={e => setFormTask(prev => ({ ...prev, taskType: e.target.value }))} required>
                      <option value="">Select Task Type</option>
                      {masterLists.taskTypes.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
                    </select>
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">Task Title / Splicing Target Link *</label>
                    <input type="text" className="form-control" placeholder="Brief subject/title..." value={formTask.taskTitle} onChange={e => setFormTask(prev => ({ ...prev, taskTitle: e.target.value }))} required />
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">Work Accomplished Details</label>
                    <textarea className="form-control" rows="3" placeholder="Enter work description details..." value={formTask.description} onChange={e => setFormTask(prev => ({ ...prev, description: e.target.value }))}></textarea>
                  </div>

                  <div>
                    <label className="form-label">Region</label>
                    <select className="form-control" value={formTask.region} onChange={e => setFormTask(prev => ({ ...prev, region: e.target.value }))}>
                      <option value="">Select Region</option>
                      {masterLists.regions.map(r => <option key={r.id} value={r.name}>{r.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Client Name</label>
                    <select className="form-control" value={formTask.clientName} onChange={e => setFormTask(prev => ({ ...prev, clientName: e.target.value }))}>
                      <option value="">Select Client</option>
                      {masterLists.clients.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Fiber Count (Cores) / Capacity</label>
                    <input type="text" className="form-control" placeholder="e.g. 48 Cores / 10G" value={formTask.capacity} onChange={e => setFormTask(prev => ({ ...prev, capacity: e.target.value }))} />
                  </div>
                  <div>
                    <label className="form-label">Route or Link Name</label>
                    <input type="text" className="form-control" placeholder="e.g. Dhaka-GP Backbone Ring" value={formTask.routeName} onChange={e => setFormTask(prev => ({ ...prev, routeName: e.target.value }))} />
                  </div>

                  <div>
                    <label className="form-label">Expected Completion Date</label>
                    <input type="date" className="form-control" value={formTask.expectedCompletionDate} onChange={e => setFormTask(prev => ({ ...prev, expectedCompletionDate: e.target.value }))} />
                  </div>
                  <div>
                    <label className="form-label">Actual Completion Date</label>
                    <input type="date" className="form-control" value={formTask.actualCompletionDate} onChange={e => setFormTask(prev => ({ ...prev, actualCompletionDate: e.target.value }))} />
                  </div>

                  <div>
                    <label className="form-label">Status *</label>
                    <select className="form-control" value={formTask.status} onChange={e => setFormTask(prev => ({ ...prev, status: e.target.value }))} required>
                      {masterLists.statuses.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Priority</label>
                    <select className="form-control" value={formTask.priority} onChange={e => setFormTask(prev => ({ ...prev, priority: e.target.value }))}>
                      {masterLists.priorities.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Dependency / Blocker</label>
                    <input type="text" className="form-control" placeholder="e.g. Awaiting client permission..." value={formTask.dependency} onChange={e => setFormTask(prev => ({ ...prev, dependency: e.target.value }))} />
                  </div>
                  <div>
                    <label className="form-label">Follow-up Required?</label>
                    <select className="form-control" value={formTask.followUpRequired} onChange={e => setFormTask(prev => ({ ...prev, followUpRequired: e.target.value }))}>
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">Remarks</label>
                    <input type="text" className="form-control" placeholder="Special instructions..." value={formTask.remarks} onChange={e => setFormTask(prev => ({ ...prev, remarks: e.target.value }))} />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">Attachment</label>
                    <input type="file" className="form-control" ref={fileInputRef} accept=".pdf,.xls,.xlsx,.jpg,.jpeg,.png" />
                    <small style={{ color: 'var(--text-muted)' }}>PDF, Excel, JPG or PNG, up to 10 MB.</small>
                  </div>
                </div>

                <div style={{ marginTop: '24px', borderTop: '1px solid var(--border-color)', paddingTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                  <button type="submit" className="btn btn-primary">Save Work Entry</button>
                </div>
              </form>
            </div>
          )}

          {/* TAB: ALL TASKS TABLE */}
          {activeTab === 'All Tasks' && (
            <div className="panel-card fade-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ color: 'var(--primary-color)' }}>Planning Task Registry ({tasks.length})</h3>
                <button className="btn btn-secondary" onClick={triggerExcelExport}>
                  <Download size={16} />
                  <span>Export Report Excel</span>
                </button>
              </div>

              <div className="table-container">
                <table className="table-raw">
                  <thead>
                    <tr>
                      <th onClick={() => requestSort('task_custom_id')} style={{ cursor: 'pointer' }}>ID</th>
                      <th onClick={() => requestSort('date')} style={{ cursor: 'pointer' }}>Date</th>
                      <th onClick={() => requestSort('team_member_name')} style={{ cursor: 'pointer' }}>Planner</th>
                      <th onClick={() => requestSort('project_name')} style={{ cursor: 'pointer' }}>Project</th>
                      <th onClick={() => requestSort('task_type')} style={{ cursor: 'pointer' }}>Category</th>
                      <th>Task Title</th>
                      <th>Expected Completion</th>
                      <th>Status</th>
                      <th>Approval</th>
                      <th>Priority</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentTasks.map(t => (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 'bold', color: 'var(--primary-color)' }}>{t.task_custom_id}</td>
                        <td>{t.date}</td>
                        <td>{t.team_member_name}</td>
                        <td>{t.project_name}</td>
                        <td>{t.task_type}</td>
                        <td>{t.task_title}</td>
                        <td>{t.expected_completion_date || 'N/A'}</td>
                        <td>
                          <select
                            value={t.status}
                            onChange={e => handleStatusChange(t, e.target.value)}
                            disabled={user?.role === 'member' && t.approval_status === 'Approved'}
                            className={`badge badge-${t.status.toLowerCase().replace(' ', '')}`}
                            style={{ border: 'none', cursor: 'pointer', outline: 'none' }}
                          >
                            {masterLists.statuses.map(st => <option key={st} value={st}>{st}</option>)}
                          </select>
                        </td>
                        <td><ApprovalBadge status={t.approval_status} /></td>
                        <td><span className={`badge badge-${t.priority.toLowerCase()}`}>{t.priority}</span></td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            {(user?.role === 'admin' || t.approval_status !== 'Approved') && (
                              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => handleEditClick(t)} title="Edit task"><Edit2 size={13} /></button>
                            )}
                            {user?.role === 'admin' && t.approval_status !== 'Approved' && (
                              <button className="btn btn-secondary" style={{ padding: '4px', color: '#059669' }} onClick={() => handleApprovalChange(t, 'Approved')} title="Approve task"><ShieldCheck size={13} /></button>
                            )}
                            {user?.role === 'admin' && t.approval_status !== 'Rejected' && (
                              <button className="btn btn-secondary" style={{ padding: '4px', color: '#dc2626' }} onClick={() => handleApprovalChange(t, 'Rejected')} title="Reject task"><XCircle size={13} /></button>
                            )}
                            {user?.role === 'admin' && <button className="btn btn-secondary" style={{ padding: '4px', color: '#dc2626' }} onClick={() => handleDeleteClick(t.id)}><Trash2 size={13} /></button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: DAILY PERSON-WISE REPORT */}
          {activeTab === 'Daily Management Summary' && user?.role === 'admin' && (
            <DailyManagementSummary
              tasks={tasks}
              teamMembers={teamMembers}
              reportDate={reportDate}
              onDateChange={date => {
                setReportDate(date);
                setFilters(prev => ({
                  ...prev,
                  startDate: date,
                  endDate: date,
                  month: '',
                  teamMember: 'All',
                  projectName: 'All',
                  taskType: 'All',
                  status: 'All',
                  region: 'All',
                  client: 'All',
                  priority: 'All',
                  approvalStatus: 'All',
                  search: ''
                }));
              }}
              onPrint={printReport}
            />
          )}

          {/* TAB: DAILY PERSON-WISE REPORT */}
          {activeTab === 'Daily Person-wise Report' && (
            <div className="fade-in">
              <div className="panel-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '16px', marginBottom: '24px' }}>
                <div>
                  <label className="form-label">Select Date</label>
                  <input type="date" className="form-control" value={reportDate} onChange={e => setReportDate(e.target.value)} />
                </div>
                <div>
                  <label className="form-label">Team Member</label>
                  <select className="form-control" value={reportMember} onChange={e => setReportMember(e.target.value)} disabled={user?.role === 'member'}>
                    {teamMembers.map(member => <option key={member.id} value={member.name}>{member.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Project</label>
                  <select className="form-control" value={reportProject} onChange={e => setReportProject(e.target.value)}>
                    <option value="All">All Projects</option>
                    {masterLists.projects.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select className="form-control" value={reportStatus} onChange={e => setReportStatus(e.target.value)}>
                    <option value="All">All Statuses</option>
                    {masterLists.statuses.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => generateDailySummaryText(reportMember)}>
                    Generate Report
                  </button>
                </div>
                <ReportActions onPrint={printReport} compact />
              </div>

              {/* REPORT DISPLAY PAPER */}
              {(() => {
                const dailyTasks = tasks.filter(t => {
                  const dMatch = t.date === reportDate;
                  const mMatch = t.team_member_name === reportMember;
                  const pMatch = reportProject === 'All' || t.project_name === reportProject;
                  const sMatch = reportStatus === 'All' || t.status === reportStatus;
                  return dMatch && mMatch && pMatch && sMatch;
                });

                const completed = dailyTasks.filter(t => t.status === 'Completed').length;
                const inProg = dailyTasks.filter(t => t.status === 'In Progress').length;
                const pending = dailyTasks.filter(t => t.status === 'Pending').length;

                return (
                  <div className="report-paper fade-in">
                    <div className="report-header-sec">
                      <h2 style={{ color: 'var(--primary-color)', fontSize: '1.4rem' }}>Fiber Planning Daily Work Update Report</h2>
                      <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>Date: {reportDate} | Planner: {reportMember}</p>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
                      <div style={{ border: '1px solid var(--border-color)', padding: '12px', borderRadius: '6px', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>TASKS SUBMITTED</span>
                        <p style={{ fontSize: '1.3rem', fontWeight: 'bold' }}>{dailyTasks.length}</p>
                      </div>
                      <div style={{ border: '1px solid var(--border-color)', padding: '12px', borderRadius: '6px', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>COMPLETED</span>
                        <p style={{ fontSize: '1.3rem', fontWeight: 'bold', color: 'var(--status-completed)' }}>{completed}</p>
                      </div>
                      <div style={{ border: '1px solid var(--border-color)', padding: '12px', borderRadius: '6px', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>IN PROGRESS</span>
                        <p style={{ fontSize: '1.3rem', fontWeight: 'bold', color: 'var(--status-progress)' }}>{inProg}</p>
                      </div>
                      <div style={{ border: '1px solid var(--border-color)', padding: '12px', borderRadius: '6px', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>PENDING</span>
                        <p style={{ fontSize: '1.3rem', fontWeight: 'bold', color: 'var(--accent-color)' }}>{pending}</p>
                      </div>
                    </div>

                    {autoDailyText && (
                      <div style={{ backgroundColor: 'var(--bg-app)', padding: '16px', borderRadius: '8px', marginBottom: '24px', borderLeft: '4px solid var(--primary-color)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <strong style={{ fontSize: '0.9rem', color: 'var(--primary-color)' }}>Auto-Generated Daily Text Summary</strong>
                          <button className="btn btn-secondary" style={{ padding: '3px 8px', fontSize: '0.75rem' }} onClick={() => copyTextToClipboard(autoDailyText)}>
                            <Copy size={12} />
                            <span>Copy Text</span>
                          </button>
                        </div>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: '1.5' }}>{autoDailyText}</p>
                      </div>
                    )}

                    <h4 style={{ marginBottom: '10px' }}>Task Update Details</h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', marginBottom: '24px' }}>
                      <thead>
                        <tr style={{ backgroundColor: 'var(--bg-app)', borderBottom: '1px solid var(--border-color)' }}>
                          <th style={{ padding: '8px', textAlign: 'left' }}>SL</th>
                          <th style={{ padding: '8px', textAlign: 'left' }}>Task ID</th>
                          <th style={{ padding: '8px', textAlign: 'left' }}>Project</th>
                          <th style={{ padding: '8px', textAlign: 'left' }}>Category</th>
                          <th style={{ padding: '8px', textAlign: 'left' }}>Subject</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '8px', textAlign: 'left' }}>Dependency / Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dailyTasks.map((t, idx) => (
                          <tr key={t.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '8px' }}>{idx + 1}</td>
                            <td style={{ padding: '8px', fontWeight: 'bold' }}>{t.task_custom_id}</td>
                            <td style={{ padding: '8px' }}>{t.project_name}</td>
                            <td style={{ padding: '8px' }}>{t.task_type}</td>
                            <td style={{ padding: '8px' }}>{t.task_title}</td>
                            <td style={{ padding: '8px', textAlign: 'center' }}><span className={`badge badge-${t.status.toLowerCase().replace(' ', '')}`}>{t.status}</span></td>
                            <td style={{ padding: '8px', color: '#c53030' }}>{t.dependency || t.remarks || 'None'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* EMAIL OUTBOX GENERATION */}
                    <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <span style={{ fontWeight: 'bold', fontSize: '0.9rem', color: 'var(--primary-color)' }}>Draft Outbox Email Format</span>
                        <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={() => copyTextToClipboard(`Subject: Daily Work Update Report | ${reportMember} | ${reportDate}\n\nDear Concern,\n\nPlease find my daily planning report below:\n- Total Tasks: ${dailyTasks.length}\n- Completed: ${completed}\n- Pending: ${pending}\n\nRemarks:\n${autoDailyText}\n\nRegards,\n${reportMember}`)}>
                          <Mail size={12} />
                          <span>Copy Email Format</span>
                        </button>
                      </div>
                      <pre style={{ fontSize: '0.8rem', backgroundColor: 'var(--bg-app)', padding: '12px', borderRadius: '6px', overflowX: 'auto', color: 'var(--text-main)' }}>
{`Subject: Daily Work Update Report | ${reportMember} | ${reportDate}

Dear Concern,

Please find below the daily work update report of ${reportMember} for ${reportDate}.

Total Tasks: ${dailyTasks.length}
Completed: ${completed}
Pending: ${pending}
In Progress: ${inProg}

Operational Summary:
${autoDailyText || 'Please click Generate Report to compile daily text summary.'}

Regards,
${reportMember}`}
                      </pre>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB: TEAM DAILY REPORT */}
          {activeTab === 'Team Daily Report' && (
            <div className="fade-in">
              <div className="panel-card" style={{ display: 'flex', gap: '20px', alignItems: 'center', maxWidth: '500px', margin: '0 auto 24px' }}>
                <div style={{ flex: 1 }}>
                  <label className="form-label">Select Reporting Date</label>
                  <input type="date" className="form-control" value={reportDate} onChange={e => setReportDate(e.target.value)} />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', height: '62px' }}>
                  <button className="btn btn-primary" onClick={() => {
                    const dailyTeamTasks = tasks.filter(t => t.date === reportDate);
                    const membersWorked = new Set(dailyTeamTasks.map(t => t.team_member_name));
                    const completed = dailyTeamTasks.filter(t => t.status === 'Completed').length;
                    const pending = dailyTeamTasks.filter(t => t.status === 'Pending').length;
                    const text = `On ${reportDate}, the Fiber Planning Team submitted ${dailyTeamTasks.length} total tasks. ${membersWorked.size} planners were active. Completed items: ${completed}, pending items: ${pending}. Blocker items require coordination with client and field survey groups.`;
                    setAutoTeamDailyText(text);
                  }}>Generate Team Summary</button>
                </div>
              </div>

              {(() => {
                const dailyTeamTasks = tasks.filter(t => t.date === reportDate);
                
                return (
                  <div className="report-paper">
                    <div className="report-header-sec">
                      <h2>Fiber Planning Team Daily Consolidated Report</h2>
                      <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>Date: {reportDate}</p>
                    </div>

                    {autoTeamDailyText && (
                      <div style={{ backgroundColor: 'var(--bg-app)', padding: '16px', borderRadius: '8px', marginBottom: '20px', borderLeft: '4px solid var(--accent-color)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <strong style={{ fontSize: '0.88rem', color: 'var(--accent-color)' }}>AI Team Daily Summary</strong>
                          <button className="btn btn-secondary" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={() => copyTextToClipboard(autoTeamDailyText)}>Copy</button>
                        </div>
                        <p style={{ fontSize: '0.85rem' }}>{autoTeamDailyText}</p>
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                      <div style={{ border: '1px solid var(--border-color)', padding: '16px', borderRadius: '8px' }}>
                        <h4 style={{ marginBottom: '10px' }}>Planner Daily Workload</h4>
                        {teamMembers.map(member => {
                          const m = member.name;
                          const mTasks = dailyTeamTasks.filter(t => t.team_member_name === m);
                          return (
                            <div key={m} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-color)' }}>
                              <span style={{ fontWeight: 600 }}>{m}</span>
                              <span>{mTasks.length} tasks ({mTasks.filter(t => t.status === 'Completed').length} Completed)</span>
                            </div>
                          );
                        })}
                      </div>

                      <div style={{ border: '1px solid var(--border-color)', padding: '16px', borderRadius: '8px' }}>
                        <h4 style={{ marginBottom: '10px' }}>Key Pending Issues & Blocker Remarks</h4>
                        <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                          {dailyTeamTasks.filter(t => t.status === 'Pending' || t.priority === 'Critical').map(t => (
                            <div key={t.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
                              <strong style={{ color: '#dc2626' }}>{t.task_custom_id} ({t.team_member_name})</strong>: {t.remarks || t.dependency || 'Blocked'}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB: MONTHLY TEAM REPORT */}
          {activeTab === 'Monthly Team Report' && (
            <MonthlyWorkReport
              tasks={tasks}
              teamMembers={teamMembers}
              masterLists={masterLists}
              filters={filters}
              onGenerate={monthlyFilters => setFilters(prev => ({
                ...prev,
                startDate: '',
                endDate: '',
                search: '',
                taskType: 'All',
                ...monthlyFilters
              }))}
              onClear={monthValue => setFilters({
                startDate: '',
                endDate: '',
                month: monthValue,
                teamMember: 'All',
                projectName: 'All',
                taskType: 'All',
                status: 'All',
                region: 'All',
                client: 'All',
                priority: 'All',
                approvalStatus: 'All',
                search: ''
              })}
              onExcel={triggerExcelExport}
              onPrint={printReport}
            />
          )}

          {/* TAB: PERSON-WISE PERFORMANCE TABLE */}
          {activeTab === 'Person-wise Performance' && (
            <div className="panel-card fade-in">
              <h3 style={{ color: 'var(--primary-color)', marginBottom: '16px' }}>Team Member Performance Matrix</h3>
              <div className="table-container">
                <table className="table-raw">
                  <thead>
                    <tr>
                      <th>Planner</th>
                      <th>Total Tasks</th>
                      <th>Completed</th>
                      <th>Pending</th>
                      <th>Active Days</th>
                      <th>Tasks / Day</th>
                      <th>Completion %</th>
                      <th>Projects</th>
                      <th>Productivity Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamMembers.map(member => {
                      const m = member.name;
                      const mTasks = tasks.filter(t => t.team_member_name === m);
                      const comp = mTasks.filter(t => t.status === 'Completed').length;
                      const pend = mTasks.filter(t => t.status === 'Pending').length;
                      const actDays = new Set(mTasks.map(t => t.date)).size;
                      const rate = mTasks.length ? ((comp / mTasks.length) * 100).toFixed(1) : 0;
                      const avg = actDays ? (mTasks.length / actDays).toFixed(1) : 0;
                      const score = calculateProductivityScore({ total: mTasks.length, completed: comp, activeDays: actDays });

                      // Conditional formatting background classes
                      let rateColor = '#ef4444'; // Red
                      if (parseFloat(rate) >= 75) rateColor = '#10b981'; // Green
                      else if (parseFloat(rate) >= 50) rateColor = '#f59e0b'; // Yellow

                      return (
                        <tr key={m}>
                          <td style={{ fontWeight: 'bold' }}>{m}</td>
                          <td>{mTasks.length}</td>
                          <td style={{ color: 'var(--status-completed)', fontWeight: 'bold' }}>{comp}</td>
                          <td style={{ color: '#dc2626' }}>{pend}</td>
                          <td>{actDays} days</td>
                          <td>{avg}</td>
                          <td style={{ color: rateColor, fontWeight: 'bold' }}>{rate}%</td>
                          <td>{new Set(mTasks.map(t => t.project_name)).size}</td>
                          <td>
                            <span className={`badge`} style={{
                              backgroundColor: score === 'Excellent' ? 'rgba(16, 185, 129, 0.15)' : (score === 'Good' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(239, 68, 68, 0.15)'),
                              color: score === 'Excellent' ? '#10b981' : (score === 'Good' ? '#3b82f6' : '#ef4444')
                            }}>
                              {score}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: PROJECT ANALYSIS REPORT */}
          {activeTab === 'Project Report' && (
            <div className="fade-in">
              <div className="panel-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px' }}>
                <span style={{ fontWeight: '600' }}>Select Project Scope:</span>
                <select className="form-control" style={{ width: '260px', margin: 0 }} value={reportProject} onChange={e => setReportProject(e.target.value)}>
                  {masterLists.projects.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </div>

              {(() => {
                const prTasks = tasks.filter(t => t.project_name === reportProject);
                const comp = prTasks.filter(t => t.status === 'Completed').length;
                const pend = prTasks.filter(t => t.status === 'Pending').length;

                return (
                  <div className="panel-card">
                    <h3 style={{ marginBottom: '14px' }}>Project Metrics: {reportProject}</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
                      <div style={{ border: '1px solid var(--border-color)', padding: '14px', borderRadius: '6px', textAlign: 'center' }}>
                        <span>TOTAL TASKS</span>
                        <p style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>{prTasks.length}</p>
                      </div>
                      <div style={{ border: '1px solid var(--border-color)', padding: '14px', borderRadius: '6px', textAlign: 'center' }}>
                        <span>COMPLETED</span>
                        <p style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--status-completed)' }}>{comp}</p>
                      </div>
                      <div style={{ border: '1px solid var(--border-color)', padding: '14px', borderRadius: '6px', textAlign: 'center' }}>
                        <span>PENDING BLOCKERS</span>
                        <p style={{ fontSize: '1.4rem', fontWeight: 'bold', color: '#dc2626' }}>{pend}</p>
                      </div>
                    </div>
                    <p style={{ marginBottom: '18px' }}>
                      <strong>Assigned Team Members:</strong>{' '}
                      {Array.from(new Set(prTasks.map(task => task.team_member_name))).join(', ') || 'None'}
                    </p>
                    <div className="table-container">
                      <table className="table-raw">
                        <thead><tr><th>Task</th><th>Planner</th><th>Status</th><th>Approval</th></tr></thead>
                        <tbody>
                          {prTasks.map(task => (
                            <tr key={task.id}>
                              <td>{task.task_title}</td>
                              <td>{task.team_member_name}</td>
                              <td>{task.status}</td>
                              <td>{task.approval_status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB: PENDING TASK REPORT */}
          {activeTab === 'Pending Task Report' && (
            <div className="panel-card fade-in">
              <h3 style={{ color: 'var(--primary-color)', marginBottom: '16px' }}>Critical Pending & Blocker Task Log</h3>
              <div className="table-container">
                <table className="table-raw">
                  <thead>
                    <tr>
                      <th>Task ID</th>
                      <th>Date</th>
                      <th>Planner</th>
                      <th>Project</th>
                      <th>Task Title</th>
                      <th>Priority</th>
                      <th>Dependency Blocker</th>
                      <th>Expected Completion</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.filter(t => t.status === 'Pending' || t.status === 'On Hold').map(t => (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 'bold', color: '#dc2626' }}>{t.task_custom_id}</td>
                        <td>{t.date}</td>
                        <td>{t.team_member_name}</td>
                        <td>{t.project_name}</td>
                        <td>{t.task_title}</td>
                        <td><span className="badge badge-critical">{t.priority}</span></td>
                        <td style={{ color: '#dc2626', fontWeight: 500 }}>{t.dependency || 'Pending field feedback'}</td>
                        <td>{t.expected_completion_date || 'Not set'}</td>
                        <td>{t.remarks || 'Follow up required'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: AI REPORT ASSISTANT */}
          {activeTab === 'AI Report Assistant' && (
            <div className="panel-card fade-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Cpu style={{ color: 'var(--accent-color)' }} size={24} />
                  <span>AI Operational Planning Assistant</span>
                </h3>
                <button className="btn btn-accent" onClick={generateAiSummary} disabled={aiLoading}>
                  {aiLoading ? 'Synthesizing...' : 'Generate Monthly AI Summary'}
                </button>
              </div>

              {aiSummary ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', fontSize: '0.92rem' }}>
                  <div>
                    <h4 style={{ color: 'var(--primary-color)', marginBottom: '8px' }}>Monthly Executive Summary</h4>
                    <p style={{ lineHeight: '1.6', color: 'var(--text-main)', marginBottom: '16px' }}>{aiSummary.monthlyExecutiveSummary}</p>

                    <h4 style={{ color: 'var(--primary-color)', marginBottom: '8px' }}>Project Progress Index</h4>
                    <p style={{ lineHeight: '1.6', color: 'var(--text-main)', marginBottom: '16px' }}>{aiSummary.projectProgressSummary}</p>

                    <h4 style={{ color: 'var(--primary-color)', marginBottom: '8px' }}>Person-wise Contribution Index</h4>
                    <p style={{ lineHeight: '1.6', color: 'var(--text-main)' }}>{aiSummary.personPerformanceSummary}</p>
                  </div>
                  <div>
                    <h4 style={{ color: '#dc2626', marginBottom: '8px' }}>Pending Issues & Blocker Risks</h4>
                    <ul style={{ paddingLeft: '20px', marginBottom: '16px' }}>
                      {aiSummary.topRisks.map((risk, i) => <li key={i} style={{ marginBottom: '6px' }}>{risk}</li>)}
                    </ul>

                    <h4 style={{ color: 'var(--primary-light)', marginBottom: '8px' }}>Recommended Operational Actions</h4>
                    <ul style={{ paddingLeft: '20px' }}>
                      {aiSummary.recommendedActions.map((rec, i) => <li key={i} style={{ marginBottom: '6px' }}>{rec}</li>)}
                    </ul>
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>Click the button above to run local AI-heuristic consolidation of May & June planning tasks.</p>
              )}
            </div>
          )}

          {/* TAB: EXPORT CENTER */}
          {activeTab === 'Export Center' && (
            <div className="panel-card fade-in" style={{ maxWidth: '700px', margin: '0 auto', textAlign: 'center' }}>
              <h3 style={{ color: 'var(--primary-color)', marginBottom: '14px' }}>Telecom Operations Export Portal</h3>
              <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>Download workbook exports containing individual, project-wise, and task-type performance indices.</p>
              <button className="btn btn-primary" onClick={triggerExcelExport}>
                <Download size={16} />
                <span>Download Formatted Excel Workbook</span>
              </button>
              <ReportActions onPrint={printReport} compact />
            </div>
          )}

          {/* TAB: SETTINGS */}
          {activeTab === 'Settings' && user?.role === 'admin' && (
            <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
              {masterStatus && (
                <div className="panel-card" style={{ gridColumn: '1 / -1' }}>{masterStatus}</div>
              )}
              <div className="panel-card">
                <h3 style={{ marginBottom: '16px' }}>Master Option Lists</h3>
                <form onSubmit={handleAddMaster}>
                  <div className="form-group">
                    <label className="form-label">Type</label>
                    <select className="form-control" value={newMasterType} onChange={e => setNewMasterType(e.target.value)}>
                      <option value="projects">Projects</option>
                      <option value="task-types">Task Types</option>
                      <option value="clients">Clients</option>
                      <option value="regions">Regions</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Value Name</label>
                    <input type="text" className="form-control" value={newMasterName} onChange={e => setNewMasterName(e.target.value)} required />
                  </div>
                  <button type="submit" className="btn btn-primary">Add Master Option</button>
                </form>
              </div>

              <div className="panel-card">
                <h3 style={{ marginBottom: '16px' }}>Create User Account</h3>
                <form onSubmit={handleAddUser}>
                  <div className="form-group">
                    <label className="form-label">Username</label>
                    <input type="text" className="form-control" value={newUserName} onChange={e => setNewUserName(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Password</label>
                    <input type="password" className="form-control" value={newUserPass} onChange={e => setNewUserPass(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email</label>
                    <input type="email" className="form-control" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Real Name</label>
                    <input type="text" className="form-control" value={newRealName} onChange={e => setNewRealName(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Role</label>
                    <select className="form-control" value={newUserRole} onChange={e => setNewUserRole(e.target.value)}>
                      <option value="member">Planner Member</option>
                      <option value="viewer">Management Viewer</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Create User</button>
                </form>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
