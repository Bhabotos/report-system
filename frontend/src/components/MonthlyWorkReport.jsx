import { useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import {
  AlertTriangle,
  Bot,
  Briefcase,
  CalendarDays,
  CheckCircle,
  Clock,
  FolderKanban,
  ListChecks,
  MapPin,
  PauseCircle,
  ShieldCheck,
  TrendingUp,
  Users,
  Zap
} from 'lucide-react';
import ReportActions from './ReportActions';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const groupTasks = (tasks, key) => {
  const groups = {};
  tasks.forEach(task => {
    const value = task[key] || 'Not specified';
    if (!groups[value]) groups[value] = [];
    groups[value].push(task);
  });
  return groups;
};

const countStatus = (tasks, status) => tasks.filter(task => task.status === status).length;
const completionRate = tasks => tasks.length
  ? Math.round((countStatus(tasks, 'Completed') / tasks.length) * 100)
  : 0;
const mostCommon = values => {
  const counts = {};
  values.filter(Boolean).forEach(value => { counts[value] = (counts[value] || 0) + 1; });
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || 'N/A';
};

function MetricCard({ icon, label, value, tone = 'blue', suffix = '' }) {
  return (
    <div className={`monthly-metric tone-${tone}`}>
      <div className="monthly-metric-icon">{icon}</div>
      <div><span>{label}</span><strong>{value}{suffix}</strong></div>
    </div>
  );
}

function MonthlyTable({ columns, rows, emptyText = 'No records for the selected scope.' }) {
  return (
    <div className="table-container monthly-table-wrap">
      <table className="table-raw monthly-table">
        <thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((row, index) => (
            <tr key={row.key || index}>
              {columns.map(column => <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>)}
            </tr>
          )) : (
            <tr><td colSpan={columns.length} className="monthly-empty-cell">{emptyText}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function MonthlyWorkReport({
  tasks,
  teamMembers,
  masterLists,
  filters,
  onGenerate,
  onClear,
  onExcel,
  onPrint
}) {
  const selected = filters.month || new Date().toISOString().slice(0, 7);
  const [year, month] = selected.split('-');
  const [draft, setDraft] = useState({
    month: month || String(new Date().getMonth() + 1).padStart(2, '0'),
    year: year || String(new Date().getFullYear()),
    teamMember: filters.teamMember || 'All',
    projectName: filters.projectName || 'All',
    region: filters.region || 'All',
    client: filters.client || 'All',
    status: filters.status || 'All',
    priority: filters.priority || 'All',
    approvalStatus: filters.approvalStatus || 'All'
  });
  const [showAiSummary, setShowAiSummary] = useState(false);

  const report = useMemo(() => {
    const reportMonth = `${draft.year}-${draft.month}`;
    const scoped = tasks.filter(task => task.date?.startsWith(reportMonth));
    const completed = scoped.filter(task => task.status === 'Completed');
    const pending = scoped.filter(task => task.status === 'Pending');
    const inProgress = scoped.filter(task => task.status === 'In Progress');
    const onHold = scoped.filter(task => task.status === 'On Hold');
    const critical = scoped.filter(task => task.priority === 'Critical');
    const monthEnd = new Date(Number(draft.year), Number(draft.month), 0);
    const today = new Date();
    const overdueCutoff = monthEnd < today ? monthEnd : today;
    const overdue = scoped.filter(task =>
      task.expected_completion_date
      && new Date(`${task.expected_completion_date}T00:00:00`) < overdueCutoff
      && task.status !== 'Completed'
    );
    const approvalPending = scoped.filter(task => ['Draft', 'Submitted'].includes(task.approval_status));
    const workingDays = new Set(scoped.map(task => task.date)).size;
    const activePlannerIds = new Set(scoped.map(task => task.planner_id).filter(Boolean));

    const planners = teamMembers.map(member => {
      const memberTasks = scoped.filter(task => task.planner_id === member.id);
      return {
        key: member.id,
        name: member.name,
        total: memberTasks.length,
        completed: countStatus(memberTasks, 'Completed'),
        pending: countStatus(memberTasks, 'Pending') + countStatus(memberTasks, 'On Hold'),
        inProgress: countStatus(memberTasks, 'In Progress'),
        critical: memberTasks.filter(task => task.priority === 'Critical').length,
        rate: completionRate(memberTasks)
      };
    }).sort((a, b) => b.completed - a.completed || b.rate - a.rate || b.total - a.total)
      .map((planner, index) => ({ ...planner, rank: index + 1 }));

    const projectGroups = groupTasks(scoped, 'project_name');
    const projects = Object.entries(projectGroups).map(([name, projectTasks]) => ({
      key: name,
      name,
      total: projectTasks.length,
      completed: countStatus(projectTasks, 'Completed'),
      pending: countStatus(projectTasks, 'Pending') + countStatus(projectTasks, 'On Hold'),
      inProgress: countStatus(projectTasks, 'In Progress'),
      critical: projectTasks.filter(task => task.priority === 'Critical').length,
      rate: completionRate(projectTasks),
      remarks: projectTasks.find(task => task.dependency || task.remarks)?.dependency
        || projectTasks.find(task => task.remarks)?.remarks
        || 'No major issue reported.'
    })).sort((a, b) => b.total - a.total);

    const regionGroups = groupTasks(scoped, 'region');
    const regions = Object.entries(regionGroups).map(([name, regionTasks]) => ({
      key: name,
      name,
      total: regionTasks.length,
      completed: countStatus(regionTasks, 'Completed'),
      pending: countStatus(regionTasks, 'Pending') + countStatus(regionTasks, 'On Hold'),
      majorProject: mostCommon(regionTasks.map(task => task.project_name)),
      majorClient: mostCommon(regionTasks.map(task => task.client_name))
    })).sort((a, b) => b.total - a.total);

    const clientGroups = groupTasks(scoped, 'client_name');
    const clients = Object.entries(clientGroups).map(([name, clientTasks]) => ({
      key: name,
      name,
      total: clientTasks.length,
      completed: countStatus(clientTasks, 'Completed'),
      pending: countStatus(clientTasks, 'Pending') + countStatus(clientTasks, 'On Hold'),
      project: mostCommon(clientTasks.map(task => task.project_name)),
      remarks: clientTasks.find(task => task.dependency || task.remarks)?.dependency
        || clientTasks.find(task => task.remarks)?.remarks
        || 'On track'
    })).sort((a, b) => b.total - a.total);

    const pendingAnalysis = scoped.filter(task =>
      ['Pending', 'On Hold'].includes(task.status)
      || task.priority === 'Critical'
      || overdue.some(item => item.id === task.id)
    ).map(task => {
      const expected = task.expected_completion_date ? new Date(`${task.expected_completion_date}T00:00:00`) : null;
      const delayDays = expected && expected < overdueCutoff
        ? Math.max(0, Math.floor((overdueCutoff - expected) / 86400000))
        : 0;
      return {
        ...task,
        delayDays,
        requiredAction: task.priority === 'Critical'
          ? 'Immediate escalation'
          : delayDays > 0 ? 'Revise deadline and follow up' : 'Coordinate dependency closure'
      };
    }).sort((a, b) => b.delayDays - a.delayDays || (a.priority === 'Critical' ? -1 : 1));

    const topPlanner = planners.find(item => item.total > 0);
    const lowestPending = [...planners].filter(item => item.total > 0).sort((a, b) => a.pending - b.pending || b.completed - a.completed)[0];
    const mostActivePlanner = [...planners].sort((a, b) => b.total - a.total)[0];
    const mostActiveProject = projects[0];
    const mostPendingProject = [...projects].sort((a, b) => b.pending - a.pending)[0];
    const mostCompletedProject = [...projects].sort((a, b) => b.completed - a.completed)[0];
    const rate = completionRate(scoped);
    const projectNames = projects.slice(0, 4).map(item => item.name).join(', ') || 'no active projects';

    return {
      scoped, completed, pending, inProgress, onHold, critical, overdue, approvalPending,
      workingDays, activePlannerIds, planners, projects, regions, clients, pendingAnalysis,
      topPlanner, lowestPending, mostActivePlanner, mostActiveProject, mostPendingProject, mostCompletedProject,
      rate,
      executiveSummary: `During ${MONTHS[Number(draft.month) - 1]} ${draft.year}, the Fiber Planning team handled ${scoped.length} tasks across ${projects.length} projects including ${projectNames}. ${completed.length} tasks were completed, ${inProgress.length} remain in progress, ${pending.length} are pending and ${onHold.length} are on hold. The overall completion rate is ${rate}%. ${critical.length} critical and ${overdue.length} overdue tasks require management attention.`,
      achievements: completed.slice(0, 5).map(task =>
        `Completed ${task.task_type.toLowerCase()} for ${task.project_name} under ${task.client_name || 'the assigned client'}.`
      ),
      risks: pendingAnalysis.slice(0, 5).map(task =>
        `${task.project_name}: ${task.dependency || task.remarks || 'Pending dependency'} (${task.team_member_name}).`
      ),
      recommendations: [
        `Prioritize ${critical.length} critical and ${overdue.length} overdue task(s) within the next working week.`,
        `Follow up planner-wise on ${pending.length + onHold.length} pending or on-hold task(s).`,
        `Review bottlenecks under ${mostPendingProject?.name || 'active projects'} in the weekly coordination meeting.`,
        `Accelerate approval for ${approvalPending.length} draft or submitted task(s).`,
        'Assign backup planning support to high-priority projects with external dependencies.'
      ],
      nextMonthFocus: [
        'Close carried-forward overdue and critical tasks.',
        'Improve client and field-team dependency tracking.',
        'Increase early as-built and route feasibility review.',
        'Maintain daily task submission and approval discipline.'
      ]
    };
  }, [tasks, teamMembers, draft.month, draft.year]);

  const statusChart = {
    labels: ['Completed', 'Pending', 'In Progress', 'On Hold', 'Critical', 'Overdue'],
    datasets: [{
      data: [
        report.completed.length, report.pending.length, report.inProgress.length,
        report.onHold.length, report.critical.length, report.overdue.length
      ],
      backgroundColor: ['#10b981', '#dc2626', '#3b82f6', '#8b5cf6', '#991b1b', '#f59e0b']
    }]
  };
  const plannerChart = {
    labels: report.planners.map(item => item.name),
    datasets: [
      { label: 'Completed', data: report.planners.map(item => item.completed), backgroundColor: '#10b981' },
      { label: 'Pending', data: report.planners.map(item => item.pending), backgroundColor: '#dc2626' },
      { label: 'In Progress', data: report.planners.map(item => item.inProgress), backgroundColor: '#3b82f6' }
    ]
  };
  const projectChart = {
    labels: report.projects.slice(0, 8).map(item => item.name),
    datasets: [{ label: 'Tasks', data: report.projects.slice(0, 8).map(item => item.total), backgroundColor: '#1e3a8a' }]
  };
  const regionChart = {
    labels: report.regions.slice(0, 8).map(item => item.name),
    datasets: [{ label: 'Tasks', data: report.regions.slice(0, 8).map(item => item.total), backgroundColor: '#3b82f6' }]
  };
  const trendGroups = groupTasks(report.scoped, 'date');
  const trendDates = Object.keys(trendGroups).sort();
  const trendChart = {
    labels: trendDates.map(date => date.slice(8)),
    datasets: [{
      label: 'Daily Task Volume',
      data: trendDates.map(date => trendGroups[date].length),
      borderColor: '#1e3a8a',
      backgroundColor: 'rgba(59, 130, 246, 0.14)',
      fill: true,
      tension: 0.3
    }]
  };
  const priorityChart = {
    labels: ['Critical', 'High', 'Medium', 'Low'],
    datasets: [{
      data: ['Critical', 'High', 'Medium', 'Low'].map(priority =>
        report.scoped.filter(task => task.priority === priority).length
      ),
      backgroundColor: ['#991b1b', '#f59e0b', '#3b82f6', '#10b981']
    }]
  };
  const approvalChart = {
    labels: ['Approved', 'Pending', 'Rejected'],
    datasets: [{
      data: [
        report.scoped.filter(task => task.approval_status === 'Approved').length,
        report.approvalPending.length,
        report.scoped.filter(task => task.approval_status === 'Rejected').length
      ],
      backgroundColor: ['#10b981', '#f59e0b', '#dc2626']
    }]
  };

  const applyReport = () => onGenerate({
    month: `${draft.year}-${draft.month}`,
    teamMember: draft.teamMember,
    projectName: draft.projectName,
    region: draft.region,
    client: draft.client,
    status: draft.status,
    priority: draft.priority,
    approvalStatus: draft.approvalStatus
  });

  const clearReport = () => {
    const now = new Date();
    const reset = {
      month: String(now.getMonth() + 1).padStart(2, '0'),
      year: String(now.getFullYear()),
      teamMember: 'All', projectName: 'All', region: 'All', client: 'All',
      status: 'All', priority: 'All', approvalStatus: 'All'
    };
    setDraft(reset);
    setShowAiSummary(false);
    onClear(`${reset.year}-${reset.month}`);
  };

  const plannerColumns = [
    { key: 'rank', label: 'Rank', render: row => <span className="monthly-rank">#{row.rank}</span> },
    { key: 'name', label: 'Planner' }, { key: 'total', label: 'Assigned' },
    { key: 'completed', label: 'Completed' }, { key: 'pending', label: 'Pending' },
    { key: 'inProgress', label: 'In Progress' }, { key: 'critical', label: 'Critical' },
    { key: 'rate', label: 'Completion', render: row => `${row.rate}%` }
  ];
  const projectColumns = [
    { key: 'name', label: 'Project' }, { key: 'total', label: 'Total' },
    { key: 'completed', label: 'Completed' }, { key: 'pending', label: 'Pending' },
    { key: 'inProgress', label: 'In Progress' }, { key: 'critical', label: 'Critical' },
    { key: 'rate', label: 'Completion', render: row => `${row.rate}%` },
    { key: 'remarks', label: 'Key Remarks' }
  ];
  const regionColumns = [
    { key: 'name', label: 'Region' }, { key: 'total', label: 'Total' },
    { key: 'completed', label: 'Completed' }, { key: 'pending', label: 'Pending' },
    { key: 'majorProject', label: 'Major Project' }, { key: 'majorClient', label: 'Major Client' }
  ];
  const clientColumns = [
    { key: 'name', label: 'Client' }, { key: 'total', label: 'Total' },
    { key: 'completed', label: 'Completed' }, { key: 'pending', label: 'Pending' },
    { key: 'project', label: 'Major Project' }, { key: 'remarks', label: 'Remarks' }
  ];
  const pendingColumns = [
    { key: 'task_title', label: 'Task' }, { key: 'team_member_name', label: 'Planner' },
    { key: 'project_name', label: 'Project' }, { key: 'region', label: 'Region' },
    { key: 'client_name', label: 'Client' },
    { key: 'reason', label: 'Pending Reason', render: row => row.dependency || row.remarks || 'Not specified' },
    { key: 'expected_completion_date', label: 'Expected' },
    { key: 'delayDays', label: 'Delay', render: row => `${row.delayDays} day(s)` },
    { key: 'priority', label: 'Priority', render: row => <span className={`priority-pill priority-${row.priority?.toLowerCase()}`}>{row.priority}</span> },
    { key: 'requiredAction', label: 'Required Action' }
  ];

  const kpis = [
    ['Total Tasks This Month', report.scoped.length, <ListChecks />, 'blue'],
    ['Completed Tasks', report.completed.length, <CheckCircle />, 'green'],
    ['Pending Tasks', report.pending.length, <Clock />, 'red'],
    ['In Progress Tasks', report.inProgress.length, <TrendingUp />, 'blue'],
    ['On Hold Tasks', report.onHold.length, <PauseCircle />, 'orange'],
    ['Critical Tasks', report.critical.length, <Zap />, 'red'],
    ['Overdue Tasks', report.overdue.length, <AlertTriangle />, 'orange'],
    ['Approval Pending', report.approvalPending.length, <ShieldCheck />, 'orange'],
    ['Team Size', report.activePlannerIds.size, <Users />, 'blue'],
    ['Working Days', report.workingDays, <CalendarDays />, 'blue'],
    ['Completion Rate', report.rate, <CheckCircle />, 'green', '%']
  ];

  return (
    <div className="monthly-report-page fade-in">
      <section className="monthly-filter-panel">
        <div className="monthly-filter-heading">
          <div><span>Management Reporting Console</span><h2>Monthly Work Report Generator</h2></div>
          <ReportActions onPrint={onPrint} onExcel={onExcel} />
        </div>
        <div className="monthly-filter-grid">
          <div><label>Month</label><select value={draft.month} onChange={event => setDraft({ ...draft, month: event.target.value })}>{MONTHS.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}</select></div>
          <div><label>Year</label><select value={draft.year} onChange={event => setDraft({ ...draft, year: event.target.value })}>{[2025, 2026, 2027, 2028].map(item => <option key={item}>{item}</option>)}</select></div>
          <div><label>Planner</label><select value={draft.teamMember} onChange={event => setDraft({ ...draft, teamMember: event.target.value })}><option value="All">All Planners</option>{teamMembers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          <div><label>Project</label><select value={draft.projectName} onChange={event => setDraft({ ...draft, projectName: event.target.value })}><option value="All">All Projects</option>{masterLists.projects.map(item => <option key={item.id}>{item.name}</option>)}</select></div>
          <div><label>Region</label><select value={draft.region} onChange={event => setDraft({ ...draft, region: event.target.value })}><option value="All">All Regions</option>{masterLists.regions.map(item => <option key={item.id}>{item.name}</option>)}</select></div>
          <div><label>Client</label><select value={draft.client} onChange={event => setDraft({ ...draft, client: event.target.value })}><option value="All">All Clients</option>{masterLists.clients.map(item => <option key={item.id}>{item.name}</option>)}</select></div>
          <div><label>Status</label><select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value })}><option value="All">All Statuses</option>{masterLists.statuses.map(item => <option key={item}>{item}</option>)}</select></div>
          <div><label>Priority</label><select value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value })}><option value="All">All Priorities</option>{masterLists.priorities.map(item => <option key={item}>{item}</option>)}</select></div>
          <div><label>Approval</label><select value={draft.approvalStatus} onChange={event => setDraft({ ...draft, approvalStatus: event.target.value })}><option value="All">All Approval States</option>{['Draft', 'Submitted', 'Approved', 'Rejected'].map(item => <option key={item}>{item}</option>)}</select></div>
        </div>
        <div className="monthly-filter-actions">
          <button className="btn btn-primary" onClick={applyReport}>Generate Report</button>
          <button className="btn btn-secondary" onClick={clearReport}>Clear Filter</button>
          <button className="btn btn-accent" onClick={() => setShowAiSummary(true)}><Bot size={16} /> Generate Monthly AI Summary</button>
        </div>
      </section>

      <article className="monthly-presentation">
        <header className="monthly-report-header">
          <div><span>Fiber Planning / NTTN Management Report</span><h1>Monthly Fiber Planning Work Report</h1><p>{MONTHS[Number(draft.month) - 1]} {draft.year}</p></div>
          <div className="monthly-completion-ring" style={{ '--rate': `${report.rate * 3.6}deg` }}><strong>{report.rate}%</strong><span>Completion</span></div>
        </header>

        <section className="monthly-kpi-grid">
          {kpis.map(([label, value, icon, tone, suffix]) => <MetricCard key={label} label={label} value={value} icon={icon} tone={tone} suffix={suffix} />)}
        </section>

        {(report.critical.length > 0 || report.overdue.length > 0 || report.approvalPending.length > 0) && (
          <section className="monthly-alert-strip">
            <AlertTriangle />
            <div><strong>Management Alert</strong><p>{report.critical.length} critical, {report.overdue.length} overdue and {report.approvalPending.length} approval-pending items require attention.</p></div>
          </section>
        )}

        <section className="monthly-executive-card"><h3>Monthly Executive Summary</h3><p>{report.executiveSummary}</p></section>

        <section className="monthly-highlight-grid">
          <div><span>Top Performer</span><strong>{report.topPlanner?.name || 'N/A'}</strong><p>{report.topPlanner?.completed || 0} completed tasks</p></div>
          <div><span>Lowest Pending Owner</span><strong>{report.lowestPending?.name || 'N/A'}</strong><p>{report.lowestPending?.pending || 0} pending tasks</p></div>
          <div><span>Most Active Planner</span><strong>{report.mostActivePlanner?.name || 'N/A'}</strong><p>{report.mostActivePlanner?.total || 0} assigned tasks</p></div>
          <div><span>Most Active Project</span><strong>{report.mostActiveProject?.name || 'N/A'}</strong><p>{report.mostActiveProject?.total || 0} tasks</p></div>
          <div><span>Most Pending Project</span><strong>{report.mostPendingProject?.name || 'N/A'}</strong><p>{report.mostPendingProject?.pending || 0} pending</p></div>
          <div><span>Most Completed Project</span><strong>{report.mostCompletedProject?.name || 'N/A'}</strong><p>{report.mostCompletedProject?.completed || 0} completed</p></div>
        </section>

        <section className="monthly-chart-grid">
          <div className="monthly-chart-card"><h3>Planner Performance</h3><Bar data={plannerChart} options={{ responsive: true, maintainAspectRatio: false }} /></div>
          <div className="monthly-chart-card"><h3>Project Workload</h3><Bar data={projectChart} options={{ responsive: true, maintainAspectRatio: false, indexAxis: 'y' }} /></div>
          <div className="monthly-chart-card"><h3>Status Distribution</h3><Doughnut data={statusChart} options={{ responsive: true, maintainAspectRatio: false }} /></div>
          <div className="monthly-chart-card"><h3>Monthly Daily Trend</h3><Line data={trendChart} options={{ responsive: true, maintainAspectRatio: false }} /></div>
          <div className="monthly-chart-card"><h3>Region Distribution</h3><Bar data={regionChart} options={{ responsive: true, maintainAspectRatio: false }} /></div>
          <div className="monthly-chart-card monthly-chart-split"><div><h3>Priority</h3><Doughnut data={priorityChart} options={{ responsive: true, maintainAspectRatio: false }} /></div><div><h3>Approval</h3><Doughnut data={approvalChart} options={{ responsive: true, maintainAspectRatio: false }} /></div></div>
        </section>

        <section className="monthly-section"><div className="monthly-section-title"><Users /><div><span>Resource Performance</span><h2>Planner-wise Performance Summary</h2></div></div><MonthlyTable columns={plannerColumns} rows={report.planners} /></section>
        <section className="monthly-section"><div className="monthly-section-title"><FolderKanban /><div><span>Portfolio Progress</span><h2>Project-wise Monthly Summary</h2></div></div><MonthlyTable columns={projectColumns} rows={report.projects} /></section>

        <div className="monthly-two-column">
          <section className="monthly-section"><div className="monthly-section-title"><MapPin /><div><span>Geographic Workload</span><h2>Region-wise Summary</h2></div></div><MonthlyTable columns={regionColumns} rows={report.regions} /></section>
          <section className="monthly-section"><div className="monthly-section-title"><Briefcase /><div><span>Customer Delivery</span><h2>Client-wise Summary</h2></div></div><MonthlyTable columns={clientColumns} rows={report.clients} /></section>
        </div>

        <section className="monthly-section monthly-risk-section">
          <div className="monthly-section-title"><AlertTriangle /><div><span>Exception Management</span><h2>Pending and Overdue Task Analysis</h2></div></div>
          <MonthlyTable columns={pendingColumns} rows={report.pendingAnalysis} />
        </section>

        <div className="monthly-three-column">
          <section className="monthly-insight-card achievements"><h3>Monthly Achievements</h3><ul>{(report.achievements.length ? report.achievements : ['No completed achievements recorded.']).map(item => <li key={item}>{item}</li>)}</ul></section>
          <section className="monthly-insight-card risks"><h3>Risks & Bottlenecks</h3><ul>{(report.risks.length ? report.risks : ['No material bottlenecks identified.']).map(item => <li key={item}>{item}</li>)}</ul></section>
          <section className="monthly-insight-card actions"><h3>Management Action Points</h3><ol>{report.recommendations.map(item => <li key={item}>{item}</li>)}</ol></section>
        </div>

        {showAiSummary && (
          <section className="monthly-ai-summary">
            <div className="monthly-section-title"><Bot /><div><span>AI-style Consolidation</span><h2>Monthly Management Intelligence</h2></div></div>
            <div className="monthly-ai-grid">
              <div><h4>Executive Summary</h4><p>{report.executiveSummary}</p></div>
              <div><h4>Key Achievements</h4><ul>{report.achievements.map(item => <li key={item}>{item}</li>)}</ul></div>
              <div><h4>Pending Issues</h4><ul>{report.risks.map(item => <li key={item}>{item}</li>)}</ul></div>
              <div><h4>Risk Summary</h4><p>{report.critical.length} critical, {report.overdue.length} overdue, and {report.approvalPending.length} approval-pending tasks remain in scope.</p></div>
              <div><h4>Management Recommendations</h4><ul>{report.recommendations.slice(0, 4).map(item => <li key={item}>{item}</li>)}</ul></div>
              <div><h4>Next Month Focus Areas</h4><ul>{report.nextMonthFocus.map(item => <li key={item}>{item}</li>)}</ul></div>
            </div>
          </section>
        )}

        <footer className="monthly-takeaway">
          <strong>Executive Takeaway</strong>
          <p>{report.executiveSummary} Immediate focus should remain on {report.mostPendingProject?.name || 'pending operational work'} and timely closure of approval and field dependencies.</p>
        </footer>
      </article>
    </div>
  );
}
