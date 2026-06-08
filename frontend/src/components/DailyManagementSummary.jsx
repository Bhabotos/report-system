import {
  AlertTriangle,
  Briefcase,
  CheckCircle,
  Clock,
  FolderKanban,
  ListChecks,
  MapPin,
  RefreshCw,
  UserRound,
  Users
} from 'lucide-react';
import ApprovalBadge from './ApprovalBadge';
import ReportActions from './ReportActions';

const countBy = (items, key) => {
  const counts = {};
  items.forEach(item => {
    const value = item[key] || 'Not specified';
    counts[value] = (counts[value] || 0) + 1;
  });
  return Object.entries(counts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
};

const statusCount = (tasks, status) => tasks.filter(task => task.status === status).length;

function SummaryList({ title, icon, items, emptyText = 'No activity recorded.' }) {
  return (
    <section className="infographic-section">
      <div className="infographic-section-title">
        {icon}
        <h3>{title}</h3>
      </div>
      {items.length ? (
        <div className="infographic-ranked-list">
          {items.map((item, index) => (
            <div className="infographic-ranked-row" key={item.name}>
              <span className="rank-number">{index + 1}</span>
              <span>{item.name}</span>
              <strong>{item.count}</strong>
            </div>
          ))}
        </div>
      ) : <p className="infographic-empty">{emptyText}</p>}
    </section>
  );
}

export default function DailyManagementSummary({
  tasks,
  teamMembers,
  reportDate,
  onDateChange,
  onPrint
}) {
  const dailyTasks = tasks.filter(task => task.date === reportDate);
  const completedTasks = dailyTasks.filter(task => task.status === 'Completed');
  const pendingTasks = dailyTasks.filter(task => ['Pending', 'On Hold'].includes(task.status));
  const inProgressTasks = dailyTasks.filter(task => task.status === 'In Progress');
  const blockedTasks = dailyTasks.filter(task =>
    task.priority === 'Critical'
    || task.status === 'On Hold'
    || Boolean(task.dependency?.trim())
  );
  const overdueTasks = dailyTasks.filter(task =>
    task.expected_completion_date
    && task.expected_completion_date < reportDate
    && task.status !== 'Completed'
  );
  const urgentTasks = dailyTasks.filter(task =>
    task.follow_up_required === 'Yes'
    || task.priority === 'Critical'
    || overdueTasks.some(overdue => overdue.id === task.id)
  );

  const plannerSummary = teamMembers.map(member => {
    const memberTasks = dailyTasks.filter(task => task.planner_id === member.id);
    return {
      name: member.name,
      total: memberTasks.length,
      completed: statusCount(memberTasks, 'Completed'),
      pending: memberTasks.filter(task => ['Pending', 'On Hold'].includes(task.status)).length,
      inProgress: statusCount(memberTasks, 'In Progress')
    };
  }).sort((a, b) => b.total - a.total);

  const projects = countBy(dailyTasks, 'project_name');
  const regions = countBy(dailyTasks, 'region');
  const clients = countBy(dailyTasks, 'client_name');
  const completionRate = dailyTasks.length
    ? Math.round((completedTasks.length / dailyTasks.length) * 100)
    : 0;
  const activePlanners = plannerSummary.filter(item => item.total > 0).length;
  const topPlanner = plannerSummary.find(item => item.total > 0);
  const topProject = projects[0];
  const highestPendingProject = countBy(pendingTasks, 'project_name')[0];

  const executiveLines = [
    `${dailyTasks.length} tasks were recorded across ${projects.length} projects, ${regions.length} regions and ${clients.length} clients.`,
    `${completedTasks.length} tasks were completed, resulting in a ${completionRate}% daily completion rate.`,
    `${inProgressTasks.length} tasks remain in progress and ${pendingTasks.length} are pending or on hold.`,
    `${blockedTasks.length} critical or blocked items and ${overdueTasks.length} overdue items require management attention.`,
    `${activePlanners} of ${teamMembers.length} planners submitted work updates for the selected date.`
  ];

  const observations = [
    `Daily delivery performance is ${completionRate >= 75 ? 'strong' : completionRate >= 50 ? 'moderate' : 'below target'} at ${completionRate}%.`,
    topPlanner
      ? `${topPlanner.name} recorded the highest contribution with ${topPlanner.total} tasks.`
      : 'No planner activity was recorded.',
    topProject
      ? `${topProject.name} was the most active project with ${topProject.count} tasks.`
      : 'No project activity was recorded.',
    highestPendingProject
      ? `${highestPendingProject.name} carries the largest pending workload.`
      : 'No pending project workload was identified.'
  ];

  const actions = [
    blockedTasks.length
      ? `Resolve the ${blockedTasks.length} critical or blocked item(s) with clients and field teams before starting lower-priority work.`
      : 'Confirm that completed deliverables are approved and properly documented.',
    overdueTasks.length
      ? `Assign owners and revised deadlines for ${overdueTasks.length} overdue task(s).`
      : 'Review tomorrow’s workload and confirm realistic completion dates.',
    pendingTasks.length
      ? `Review ${pendingTasks.length} pending task(s) early and escalate external dependencies.`
      : 'Maintain the current completion pace and validate the next-day plan.'
  ];

  const kpis = [
    { label: 'Total Tasks', value: dailyTasks.length, icon: <ListChecks />, tone: 'blue' },
    { label: 'Completed', value: completedTasks.length, icon: <CheckCircle />, tone: 'green' },
    { label: 'Pending', value: pendingTasks.length, icon: <Clock />, tone: 'orange' },
    { label: 'In Progress', value: inProgressTasks.length, icon: <RefreshCw />, tone: 'blue' },
    { label: 'Critical / Blocked', value: blockedTasks.length, icon: <AlertTriangle />, tone: 'red' },
    { label: 'Overdue', value: overdueTasks.length, icon: <Clock />, tone: 'red' }
  ];

  return (
    <div className="daily-infographic fade-in">
      <div className="infographic-controls">
        <div>
          <label className="form-label">Daily Report Date</label>
          <input type="date" className="form-control" value={reportDate} onChange={event => onDateChange(event.target.value)} />
        </div>
        <ReportActions onPrint={onPrint} compact />
      </div>

      <article className="infographic-canvas">
        <header className="infographic-header">
          <div>
            <span className="infographic-eyebrow">Management Operations Brief</span>
            <h1>Daily Fiber Planning & NTTN Report</h1>
            <p>{reportDate} | Planning, route review, as-built and fiber delivery performance</p>
          </div>
          <div className="infographic-header-mark">NTTN</div>
        </header>

        <section className="infographic-executive">
          <h2>Executive Summary</h2>
          {executiveLines.map(line => <p key={line}>{line}</p>)}
        </section>

        <section className="infographic-kpis">
          {kpis.map(kpi => (
            <div className={`infographic-kpi tone-${kpi.tone}`} key={kpi.label}>
              <div className="infographic-kpi-icon">{kpi.icon}</div>
              <div>
                <span>{kpi.label}</span>
                <strong>{kpi.value}</strong>
              </div>
            </div>
          ))}
        </section>

        <section className="infographic-section infographic-planners">
          <div className="infographic-section-title">
            <Users size={20} />
            <h3>Planner-wise Contribution</h3>
          </div>
          <div className="planner-contribution-grid">
            {plannerSummary.map(planner => (
              <div className="planner-contribution-card" key={planner.name}>
                <div className="planner-card-heading">
                  <span className="planner-avatar"><UserRound size={16} /></span>
                  <strong>{planner.name}</strong>
                  <b>{planner.total}</b>
                </div>
                <div className="planner-card-metrics">
                  <span className="metric-completed">{planner.completed} completed</span>
                  <span>{planner.inProgress} in progress</span>
                  <span className="metric-pending">{planner.pending} pending</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="infographic-three-column">
          <SummaryList title="Project Activity" icon={<FolderKanban size={20} />} items={projects.slice(0, 6)} />
          <SummaryList title="Region Workload" icon={<MapPin size={20} />} items={regions.slice(0, 6)} />
          <SummaryList title="Client Task Share" icon={<Briefcase size={20} />} items={clients.slice(0, 6)} />
        </div>

        <div className="infographic-two-column">
          <section className="infographic-section infographic-success-panel">
            <div className="infographic-section-title">
              <CheckCircle size={20} />
              <h3>Top Completed Works Today</h3>
            </div>
            {completedTasks.length ? completedTasks.slice(0, 5).map(task => (
              <div className="infographic-task-row" key={task.id}>
                <div>
                  <strong>{task.task_title}</strong>
                  <span>{task.project_name} | {task.team_member_name}</span>
                </div>
                <ApprovalBadge status={task.approval_status} />
              </div>
            )) : <p className="infographic-empty">No completed tasks recorded.</p>}
          </section>

          <section className="infographic-section infographic-alert-panel">
            <div className="infographic-section-title">
              <AlertTriangle size={20} />
              <h3>Pending & Blocked Issues</h3>
            </div>
            {pendingTasks.length ? pendingTasks.slice(0, 5).map(task => (
              <div className="infographic-task-row" key={task.id}>
                <div>
                  <strong>{task.task_title}</strong>
                  <span>{task.team_member_name} | {task.project_name}</span>
                  <p>{task.dependency || task.remarks || 'Pending reason not provided.'}</p>
                </div>
                <span className={`priority-pill priority-${task.priority?.toLowerCase()}`}>{task.priority}</span>
              </div>
            )) : <p className="infographic-empty">No pending or blocked issues.</p>}
          </section>
        </div>

        <section className="infographic-section infographic-urgent">
          <div className="infographic-section-title">
            <AlertTriangle size={20} />
            <h3>Tasks Requiring Urgent Follow-up</h3>
          </div>
          {urgentTasks.length ? urgentTasks.slice(0, 6).map(task => (
            <div className="urgent-row" key={task.id}>
              <strong>{task.task_custom_id}</strong>
              <span>{task.task_title}</span>
              <span>{task.team_member_name}</span>
              <span>{task.expected_completion_date || 'No target date'}</span>
            </div>
          )) : <p className="infographic-empty">No urgent follow-up items.</p>}
        </section>

        <div className="infographic-two-column">
          <section className="infographic-section">
            <div className="infographic-section-title"><ListChecks size={20} /><h3>Key Management Observations</h3></div>
            <ul className="management-list">
              {observations.map(item => <li key={item}>{item}</li>)}
            </ul>
          </section>
          <section className="infographic-section infographic-actions">
            <div className="infographic-section-title"><CheckCircle size={20} /><h3>Recommended Actions for Tomorrow</h3></div>
            {actions.map((action, index) => (
              <div className="action-row" key={action}><span>{index + 1}</span><p>{action}</p></div>
            ))}
          </section>
        </div>

        <section className="infographic-takeaway">
          <strong>Executive Takeaway</strong>
          <p>
            The team completed {completedTasks.length} of {dailyTasks.length} recorded activities, with the strongest focus on {topProject?.name || 'planned operational work'}.
            Management attention should prioritize {blockedTasks.length} blocked and {overdueTasks.length} overdue items, especially those dependent on client approval, field verification or route coordination.
          </p>
        </section>

        <section className="infographic-layout-note">
          <h3>Infographic Layout Suggestion</h3>
          <div>
            {['Header', 'KPI row', 'Alert section', 'Planner summary', 'Project summary', 'Pending issue section', 'Action section'].map(item => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
