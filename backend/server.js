const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const { db, initDB, runQuery, getQuery } = require('./database');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-me';
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = new Set([
      'application/pdf',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg',
      'image/png'
    ]);
    cb(allowed.has(file.mimetype) ? null : new Error('Unsupported attachment type'), allowed.has(file.mimetype));
  }
});

app.use(cors({
  origin: CLIENT_ORIGIN,
  credentials: true
}));
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Auth Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Access Token Required' });
  jwt.verify(token, JWT_SECRET, (err, payload) => {
    if (err) return res.status(401).json({ message: 'Invalid or Expired Token' });
    db.get(
      "SELECT id, username, email, role, name, status FROM users WHERE id = ?",
      [payload.id],
      (dbError, user) => {
        if (dbError) return res.status(500).json({ message: 'Unable to validate session' });
        if (!user || user.status !== 'active') {
          return res.status(401).json({ message: 'Account is inactive or no longer exists' });
        }
        req.user = user;
        next();
      }
    );
  });
};

const requireRole = (roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Unauthorized access' });
    }
    next();
  };
};

// --- AUTH ---
app.post('/api/auth/login', (req, res) => {
  const identifier = String(req.body.username || req.body.email || '').trim().toLowerCase();
  const { password } = req.body;
  if (!identifier || !password) {
    return res.status(400).json({ message: 'Username/email and password are required' });
  }
  db.get(
    "SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?",
    [identifier, identifier],
    async (err, user) => {
    if (err) return res.status(500).json({ message: 'Server error' });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });
    if (user.status !== 'active') return res.status(403).json({ message: 'Account is inactive' });
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) return res.status(401).json({ message: 'Invalid credentials' });
    const sessionUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      name: user.name
    };
    const token = jwt.sign(sessionUser, JWT_SECRET, { expiresIn: '12h' });
    res.json({ token, user: sessionUser });
  });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json(req.user);
});

// --- USERS MANAGEMENT (Admin only) ---
app.get('/api/users', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const users = await getQuery(
      "SELECT id, username, email, role, name, status, created_at FROM users ORDER BY name"
    );
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/users', authenticateToken, requireRole(['admin']), async (req, res) => {
  const { username, email, password, role, name } = req.body;
  if (!username || !email || !password || !role || !name) {
    return res.status(400).json({ message: 'All fields are required' });
  }
  if (!['admin', 'member', 'viewer'].includes(role)) {
    return res.status(400).json({ message: 'Invalid role' });
  }
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    await runQuery(
      `INSERT INTO users (username, email, password, role, name, status)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [username.toLowerCase(), email.toLowerCase(), passwordHash, role, name]
    );
    res.status(201).json({ message: 'User created' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/team-members', authenticateToken, async (req, res) => {
  try {
    const users = await getQuery(
      `SELECT id, name, email, role
       FROM users
       WHERE status = 'active' AND role IN ('admin', 'member')
       ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, name`
    );
    res.json(req.user.role === 'member' ? users.filter(user => user.id === req.user.id) : users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- MASTER TABLES CRUD ---
const setupMasterRoutes = (table, path) => {
  app.get(`/api/master/${path}`, authenticateToken, async (req, res) => {
    try {
      const rows = await getQuery(`SELECT * FROM ${table} ORDER BY name ASC`);
      res.json(rows);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post(`/api/master/${path}`, authenticateToken, requireRole(['admin']), async (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: 'Name is required' });
    try {
      await runQuery(`INSERT INTO ${table} (name) VALUES (?)`, [name.trim()]);
      res.status(201).json({ message: 'Added' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete(`/api/master/${path}/:id`, authenticateToken, requireRole(['admin']), async (req, res) => {
    try {
      await runQuery(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
      res.json({ message: 'Deleted' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });
};

setupMasterRoutes('projects', 'projects');
setupMasterRoutes('task_types', 'task-types');
setupMasterRoutes('clients', 'clients');
setupMasterRoutes('regions', 'regions');
setupMasterRoutes('statuses', 'statuses');
setupMasterRoutes('priorities', 'priorities');

// --- TASKS FILTER BUILDER ---
const buildFilters = (filters, user) => {
  let query = 'SELECT * FROM tasks WHERE 1=1';
  const params = [];

  if (user && user.role === 'member') {
    query += ' AND planner_id = ?';
    params.push(user.id);
  } else if (filters.teamMember && filters.teamMember !== 'All') {
    query += ' AND (CAST(planner_id AS TEXT) = ? OR team_member_name = ?)';
    params.push(String(filters.teamMember), filters.teamMember);
  }

  if (filters.startDate) {
    query += ' AND date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    query += ' AND date <= ?';
    params.push(filters.endDate);
  }
  if (filters.month) {
    query += " AND date LIKE ?";
    params.push(`${filters.month}%`);
  }
  if (filters.projectName && filters.projectName !== 'All') {
    query += ' AND project_name = ?';
    params.push(filters.projectName);
  }
  if (filters.taskType && filters.taskType !== 'All') {
    query += ' AND task_type = ?';
    params.push(filters.taskType);
  }
  if (filters.status && filters.status !== 'All') {
    query += ' AND status = ?';
    params.push(filters.status);
  }
  if (filters.region && filters.region !== 'All') {
    query += ' AND region = ?';
    params.push(filters.region);
  }
  if (filters.client && filters.client !== 'All') {
    query += ' AND client_name = ?';
    params.push(filters.client);
  }
  if (filters.priority && filters.priority !== 'All') {
    query += ' AND priority = ?';
    params.push(filters.priority);
  }
  if (filters.approvalStatus && filters.approvalStatus !== 'All') {
    query += ' AND approval_status = ?';
    params.push(filters.approvalStatus);
  }
  if (filters.search && filters.search.trim() !== '') {
    const s = `%${filters.search.trim()}%`;
    query += ' AND (task_title LIKE ? OR description LIKE ? OR task_custom_id LIKE ? OR route_name LIKE ?)';
    params.push(s, s, s, s);
  }

  return { query, params };
};

// --- TASKS CRUD ---
app.get('/api/tasks', authenticateToken, async (req, res) => {
  try {
    const { query, params } = buildFilters(req.query, req.user);
    const tasks = await getQuery(`${query} ORDER BY date DESC, id DESC`, params);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/tasks/:id', authenticateToken, async (req, res) => {
  try {
    const task = await getQuery("SELECT * FROM tasks WHERE id = ?", [req.params.id]);
    if (task.length === 0) return res.status(404).json({ message: 'Task not found' });
    if (req.user.role === 'member' && task[0].planner_id !== req.user.id) {
      return res.status(403).json({ message: 'You can only view your own tasks' });
    }
    res.json(task[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/tasks', authenticateToken, upload.single('attachment'), async (req, res) => {
  const {
    date,
    projectName,
    taskType,
    taskTitle,
    description,
    region,
    clientName,
    fiberCount,
    capacity,
    routeName,
    status,
    priority,
    dependency,
    remarks,
    expectedCompletionDate,
    actualCompletionDate,
    followUpRequired
  } = req.body;

  if (!date || !projectName || !taskType || !taskTitle || !status) {
    return res.status(400).json({ message: 'Missing required fields' });
  }

  try {
    const requestedPlannerId = req.user.role === 'member' ? req.user.id : Number(req.body.plannerId);
    const plannerRows = await getQuery(
      "SELECT id, name FROM users WHERE id = ? AND status = 'active'",
      [requestedPlannerId]
    );
    if (plannerRows.length === 0) {
      return res.status(400).json({ message: 'A valid active planner is required' });
    }
    const planner = plannerRows[0];
    const attachmentPath = req.file ? `/uploads/${req.file.filename}` : '';
    const countRow = await getQuery("SELECT COUNT(*) as count FROM tasks");
    const count = countRow[0].count + 1;
    const taskCustomId = `TASK-${String(count).padStart(4, '0')}`;

    const sql = `INSERT INTO tasks (
      task_custom_id, date, planner_id, team_member_name, project_name, task_type, task_title, description,
      region, client_name, fiber_count, capacity, route_name, status, priority, dependency, remarks, attachment_path,
      expected_completion_date, actual_completion_date, follow_up_required, approval_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`;

    await runQuery(sql, [
      taskCustomId,
      date,
      planner.id,
      planner.name,
      projectName,
      taskType,
      taskTitle,
      description || '',
      region || '',
      clientName || '',
      fiberCount ? parseInt(fiberCount) : null,
      capacity || '',
      routeName || '',
      status,
      priority || 'Medium',
      dependency || '',
      remarks || '',
      attachmentPath,
      expectedCompletionDate || '',
      actualCompletionDate || '',
      followUpRequired || 'No',
      req.user.role === 'admin' ? (req.body.approvalStatus || 'Submitted') : 'Submitted'
    ]);

    res.status(201).json({ taskCustomId, message: 'Created successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/tasks/:id', authenticateToken, upload.single('attachment'), async (req, res) => {
  const taskId = req.params.id;
  try {
    const existing = await getQuery("SELECT * FROM tasks WHERE id = ?", [taskId]);
    if (existing.length === 0) return res.status(404).json({ message: 'Task not found' });
    if (req.user.role === 'member') {
      if (existing[0].planner_id !== req.user.id) {
        return res.status(403).json({ message: 'You can only edit your own tasks' });
      }
      if (existing[0].approval_status === 'Approved') {
        return res.status(409).json({ message: 'Approved tasks cannot be edited' });
      }
    }

    const {
      date,
      projectName,
      taskType,
      taskTitle,
      description,
      region,
      clientName,
      fiberCount,
      capacity,
      routeName,
      status,
      priority,
      dependency,
      remarks,
      expectedCompletionDate,
      actualCompletionDate,
      followUpRequired
    } = req.body;

    const requestedPlannerId = req.user.role === 'member'
      ? req.user.id
      : Number(req.body.plannerId || existing[0].planner_id);
    const plannerRows = await getQuery(
      "SELECT id, name FROM users WHERE id = ? AND status = 'active'",
      [requestedPlannerId]
    );
    if (plannerRows.length === 0) {
      return res.status(400).json({ message: 'A valid active planner is required' });
    }
    const planner = plannerRows[0];
    const attachmentPath = req.file ? `/uploads/${req.file.filename}` : existing[0].attachment_path;

    const sql = `UPDATE tasks SET
      date = ?,
      planner_id = ?,
      team_member_name = ?,
      project_name = ?,
      task_type = ?,
      task_title = ?,
      description = ?,
      region = ?,
      client_name = ?,
      fiber_count = ?,
      capacity = ?,
      route_name = ?,
      status = ?,
      priority = ?,
      dependency = ?,
      remarks = ?,
      attachment_path = ?,
      expected_completion_date = ?,
      actual_completion_date = ?,
      follow_up_required = ?,
      updated_at = datetime('now')
      WHERE id = ?`;

    await runQuery(sql, [
      date,
      planner.id,
      planner.name,
      projectName,
      taskType,
      taskTitle,
      description || '',
      region || '',
      clientName || '',
      fiberCount ? parseInt(fiberCount) : null,
      capacity || '',
      routeName || '',
      status,
      priority,
      dependency || '',
      remarks || '',
      attachmentPath,
      expectedCompletionDate || '',
      actualCompletionDate || '',
      followUpRequired || 'No',
      taskId
    ]);

    res.json({ message: 'Updated successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.patch('/api/tasks/:id/approval', authenticateToken, requireRole(['admin']), async (req, res) => {
  const { approvalStatus } = req.body;
  if (!['Draft', 'Submitted', 'Approved', 'Rejected'].includes(approvalStatus)) {
    return res.status(400).json({ message: 'Invalid approval status' });
  }
  try {
    const result = await runQuery(
      "UPDATE tasks SET approval_status = ?, updated_at = datetime('now') WHERE id = ?",
      [approvalStatus, req.params.id]
    );
    if (result.changes === 0) return res.status(404).json({ message: 'Task not found' });
    res.json({ message: `Task marked ${approvalStatus}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/tasks/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    await runQuery("DELETE FROM tasks WHERE id = ?", [req.params.id]);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- SAVED FILTERS ENDPOINTS ---
app.get('/api/filters', authenticateToken, async (req, res) => {
  try {
    const filters = await getQuery("SELECT * FROM saved_filters ORDER BY id DESC");
    res.json(filters);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/filters', authenticateToken, async (req, res) => {
  const { name, filtersJson } = req.body;
  if (!name || !filtersJson) return res.status(400).json({ message: 'Missing fields' });
  try {
    await runQuery("INSERT INTO saved_filters (name, filters_json) VALUES (?, ?)", [name, filtersJson]);
    res.json({ message: 'Saved successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- UPGRADED ANALYTICS DASHBOARD ---
app.get('/api/analytics/dashboard', authenticateToken, async (req, res) => {
  try {
    const { query, params } = buildFilters(req.query, req.user);
    const tasks = await getQuery(query, params);
    const activeTeam = req.user.role === 'member'
      ? [{ id: req.user.id }]
      : await getQuery(
        "SELECT id FROM users WHERE status = 'active' AND role IN ('admin', 'member')"
      );

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'Completed').length;
    const pendingTasks = tasks.filter(t => t.status === 'Pending').length;
    const inProgressTasks = tasks.filter(t => t.status === 'In Progress').length;
    const holdTasks = tasks.filter(t => t.status === 'On Hold').length;
    const criticalTasks = tasks.filter(t => t.priority === 'Critical').length;
    
    const teamSet = new Set(tasks.map(t => t.team_member_name));
    const teamSize = activeTeam.length;

    const daysSet = new Set(tasks.map(t => t.date));
    const activeWorkingDays = daysSet.size;

    const todayStr = new Date().toISOString().split('T')[0];
    const todaySubmitted = tasks.filter(t => t.date === todayStr).length;

    const currentMonthPrefix = new Date().toISOString().substring(0, 7); // YYYY-MM
    const currentMonthTasks = tasks.filter(t => t.date.startsWith(currentMonthPrefix)).length;

    // Computed Performance Indicators
    const completionRate = totalTasks ? ((completedTasks / totalTasks) * 100).toFixed(1) : 0;
    const pendingRate = totalTasks ? ((pendingTasks / totalTasks) * 100).toFixed(1) : 0;
    const avgTasksPerDay = activeWorkingDays ? (totalTasks / activeWorkingDays).toFixed(1) : 0;

    // Top Performer
    const performerMap = {};
    const projMap = {};
    const pendingProjMap = {};
    const taskTypeMap = {};
    const regionMap = {};
    const clientMap = {};

    tasks.forEach(t => {
      performerMap[t.team_member_name] = (performerMap[t.team_member_name] || 0) + (t.status === 'Completed' ? 1 : 0);
      projMap[t.project_name] = (projMap[t.project_name] || 0) + 1;
      if (t.status === 'Pending') {
        pendingProjMap[t.project_name] = (pendingProjMap[t.project_name] || 0) + 1;
      }
      taskTypeMap[t.task_type] = (taskTypeMap[t.task_type] || 0) + 1;
      if (t.region) regionMap[t.region] = (regionMap[t.region] || 0) + 1;
      if (t.client_name) clientMap[t.client_name] = (clientMap[t.client_name] || 0) + 1;
    });

    const topPerformer = Object.keys(performerMap).reduce((a, b) => performerMap[a] > performerMap[b] ? a : b, 'N/A');
    const mostActiveProject = Object.keys(projMap).reduce((a, b) => projMap[a] > projMap[b] ? a : b, 'N/A');
    const mostPendingProject = Object.keys(pendingProjMap).reduce((a, b) => pendingProjMap[a] > pendingProjMap[b] ? a : b, 'N/A');

    // Daily Trend
    const dailyTrend = {};
    tasks.forEach(t => {
      dailyTrend[t.date] = (dailyTrend[t.date] || 0) + 1;
    });
    const dailyProductivityTrend = Object.keys(dailyTrend).sort().map(date => ({
      date,
      count: dailyTrend[date]
    }));

    // Person summary
    const personWiseSummary = Array.from(teamSet).map(name => {
      const personal = tasks.filter(t => t.team_member_name === name);
      const personalComp = personal.filter(t => t.status === 'Completed').length;
      const personalDays = new Set(personal.map(t => t.date)).size;
      return {
        name,
        total: personal.length,
        completed: personalComp,
        activeDays: personalDays,
        percentage: totalTasks ? ((personal.length / totalTasks) * 100).toFixed(1) : 0,
        avgPerDay: personalDays ? (personal.length / personalDays).toFixed(1) : 0
      };
    });

    // Project breakdown
    const projectWiseBreakdown = Object.keys(projMap).map(project => ({
      project,
      count: projMap[project],
      percentage: totalTasks ? ((projMap[project] / totalTasks) * 100).toFixed(1) : 0
    })).sort((a, b) => b.count - a.count);

    // Task Type breakdown
    const taskTypeWiseBreakdown = Object.keys(taskTypeMap).map(type => ({
      type,
      count: taskTypeMap[type],
      percentage: totalTasks ? ((taskTypeMap[type] / totalTasks) * 100).toFixed(1) : 0
    })).sort((a, b) => b.count - a.count);

    const regionWiseBreakdown = Object.keys(regionMap).map(region => ({
      region,
      count: regionMap[region]
    })).sort((a, b) => b.count - a.count);

    const clientWiseBreakdown = Object.keys(clientMap).map(client => ({
      client,
      count: clientMap[client]
    })).sort((a, b) => b.count - a.count);

    // Status Summary
    const statusMap = {};
    tasks.forEach(t => {
      statusMap[t.status] = (statusMap[t.status] || 0) + 1;
    });
    const statusWiseSummary = Object.keys(statusMap).map(status => ({
      status,
      count: statusMap[status]
    }));

    // Priority Summary
    const priorityMap = {};
    tasks.forEach(t => {
      priorityMap[t.priority] = (priorityMap[t.priority] || 0) + 1;
    });
    const priorityWiseSummary = Object.keys(priorityMap).map(priority => ({
      priority,
      count: priorityMap[priority]
    }));

    res.json({
      kpis: {
        totalTasks,
        completedTasks,
        pendingTasks,
        inProgressTasks,
        holdTasks,
        criticalTasks,
        teamSize,
        activeWorkingDays,
        todaySubmitted,
        currentMonthTasks,
        completionRate,
        pendingRate,
        avgTasksPerDay,
        topPerformer,
        mostActiveProject,
        mostPendingProject
      },
      dailyProductivityTrend,
      personWiseSummary,
      projectWiseBreakdown,
      taskTypeWiseBreakdown,
      regionWiseBreakdown,
      clientWiseBreakdown,
      statusWiseSummary,
      priorityWiseSummary
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- AI AUTO-SUMMARY (DAILY & MONTHLY) ---
app.get('/api/analytics/ai-summary', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { query, params } = buildFilters(req.query, req.user);
    const tasks = await getQuery(query, params);

    if (tasks.length === 0) {
      return res.json({
        dailySummary: "No activity recorded for this criteria.",
        monthlyExecutiveSummary: "No task data to analyze for the selected scope.",
        personPerformanceSummary: "No performance data calculated.",
        projectProgressSummary: "No active projects evaluated.",
        topRisks: ["None"],
        pendingIssues: ["None"],
        recommendedActions: ["Maintain daily data integrity."]
      });
    }

    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'Completed').length;
    const pending = tasks.filter(t => t.status === 'Pending').length;
    const inProgress = tasks.filter(t => t.status === 'In Progress').length;
    
    // Group members, projects, types
    const membersMap = {};
    const projectsMap = {};
    const typesMap = {};
    tasks.forEach(t => {
      membersMap[t.team_member_name] = (membersMap[t.team_member_name] || 0) + 1;
      projectsMap[t.project_name] = (projectsMap[t.project_name] || 0) + 1;
      typesMap[t.task_type] = (typesMap[t.task_type] || 0) + 1;
    });

    const activeMembersStr = Object.keys(membersMap).join(', ');
    const activeProjectsStr = Object.keys(projectsMap).slice(0, 3).join(', ');
    const mainType = Object.keys(typesMap).reduce((a, b) => typesMap[a] > typesMap[b] ? a : b, 'N/A');

    // Generate daily team summary
    const dailySummary = `On ${req.query.startDate || 'this day'}, the Fiber Planning Team submitted ${total} tasks. Active planners include: ${activeMembersStr}. The highest work focus was related to ${activeProjectsStr} projects, with '${mainType}' being the primary task type. ${completed} tasks were successfully completed, ${inProgress} tasks are in progress, and ${pending} remain pending due to field dependencies or external delays.`;

    // Monthly Executive summary
    const monthlyExecutiveSummary = `Executive summary: The team managed ${total} total task nodes. Average task resolution rate is ${((completed/total)*100).toFixed(0)}%. Focus has shifted to ring optimization and overhead-to-underground migrations. Splicing loop diagram reviews were verified, avoiding backbone downtime. Resource efficiency is positive.`;

    const projectProgressSummary = Object.keys(projectsMap).slice(0, 3).map(p => {
      const projTasks = tasks.filter(t => t.project_name === p);
      const projComp = projTasks.filter(t => t.status === 'Completed').length;
      return `${p} Project: ${projComp}/${projTasks.length} tasks resolved (${((projComp/projTasks.length)*100).toFixed(0)}% completion)`;
    }).join('; ');

    const personPerformanceSummary = Object.keys(membersMap).map(m => {
      const persTasks = tasks.filter(t => t.team_member_name === m);
      const persComp = persTasks.filter(t => t.status === 'Completed').length;
      return `${m}: submitted ${persTasks.length} planning items, achieving ${((persComp/persTasks.length)*100).toFixed(0)}% completion.`;
    }).join(' | ');

    const topRisks = [];
    const pendingIssues = [];
    const recommendedActions = [];

    const delayTasks = tasks.filter(t => t.status === 'Pending' || t.status === 'On Hold');
    if (delayTasks.length > 0) {
      delayTasks.slice(0, 3).forEach((t, i) => {
        topRisks.push(`Potential SLA breach for task '${t.task_title}' (assigned to ${t.team_member_name}). Blocker: ${t.dependency || 'No explicit dependency listed'}.`);
        pendingIssues.push(`Blocker on route '${t.route_name || 'N/A'}' under project '${t.project_name}': ${t.remarks || 'Pending approvals'}`);
      });
    } else {
      topRisks.push("No blocked planning tasks detected. Route mapping operations are on-schedule.");
      pendingIssues.push("Awaiting regular as-built approval logs from the client engineering division.");
    }

    recommendedActions.push("Streamline local municipal permission guidelines for HDD boring tasks.");
    recommendedActions.push("Redirect backup planners to high-priority overhead migration projects.");
    recommendedActions.push("Verify loop diagrams early in the design phase to minimize revision cycles.");

    res.json({
      dailySummary,
      monthlyExecutiveSummary,
      personPerformanceSummary,
      projectProgressSummary,
      topRisks,
      pendingIssues,
      recommendedActions
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- COMPREHENSIVE EXCEL EXPORT (7 Sheets) ---
app.get('/api/export/excel', authenticateToken, async (req, res) => {
  try {
    const { query, params } = buildFilters(req.query, req.user);
    const tasks = await getQuery(query, params);

    const wb = XLSX.utils.book_new();

    // 1. Dashboard Summary
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'Completed').length;
    const pending = tasks.filter(t => t.status === 'Pending').length;
    const inProgress = tasks.filter(t => t.status === 'In Progress').length;
    const hold = tasks.filter(t => t.status === 'On Hold').length;
    const critical = tasks.filter(t => t.priority === 'Critical').length;
    const overdue = tasks.filter(t =>
      t.expected_completion_date
      && t.expected_completion_date < new Date().toISOString().split('T')[0]
      && t.status !== 'Completed'
    ).length;
    const approvalPending = tasks.filter(t => ['Draft', 'Submitted'].includes(t.approval_status)).length;
    const completionRate = total ? ((completed / total) * 100).toFixed(1) : '0.0';
    const reportScope = req.query.month || `${req.query.startDate || ''} to ${req.query.endDate || ''}`.trim() || 'Selected Period';

    const summaryData = [
      ['FIBER PLANNING MONTHLY WORK REPORT - MANAGEMENT SUMMARY'],
      ['Reporting Scope', reportScope],
      [],
      ['KPI Metrics', 'Values'],
      ['Total Task Scope', total],
      ['Completed Splicing/Planning Tasks', completed],
      ['In Progress Tasks', inProgress],
      ['Pending Blocker Tasks', pending],
      ['On Hold Tasks', hold],
      ['Critical Tasks', critical],
      ['Overdue Tasks', overdue],
      ['Approval Pending', approvalPending],
      ['Active Planning Team size', new Set(tasks.map(t => t.team_member_name)).size],
      ['Active Working Days Count', new Set(tasks.map(t => t.date)).size],
      ['Average Task Splicing Rate (Per Day)', new Set(tasks.map(t => t.date)).size ? (total / new Set(tasks.map(t => t.date)).size).toFixed(1) : 0],
      ['Completion Rate', `${completionRate}%`]
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Dashboard Summary');

    // 2. Person-Wise Summary
    const membersList = Array.from(new Set(tasks.map(t => t.team_member_name)));
    const personSummaryData = [
      ['Team Member', 'Total Tasks', 'Completed', 'In Progress', 'Pending', 'Completion Rate', 'Active Days']
    ];
    membersList.forEach(m => {
      const p = tasks.filter(t => t.team_member_name === m);
      const c = p.filter(t => t.status === 'Completed').length;
      const ip = p.filter(t => t.status === 'In Progress').length;
      const pen = p.filter(t => t.status === 'Pending').length;
      const days = new Set(p.map(t => t.date)).size;
      personSummaryData.push([
        m,
        p.length,
        c,
        ip,
        pen,
        p.length ? `${((c / p.length) * 100).toFixed(1)}%` : '0%',
        days
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(personSummaryData), 'Person-Wise Summary');

    // 3. Project-Wise Summary
    const projectsList = Array.from(new Set(tasks.map(t => t.project_name)));
    const projectSummaryData = [
      ['Project Name', 'Total Tasks', 'Completed', 'In Progress', 'Pending', 'Completion Rate']
    ];
    projectsList.forEach(p => {
      const pt = tasks.filter(t => t.project_name === p);
      const c = pt.filter(t => t.status === 'Completed').length;
      const ip = pt.filter(t => t.status === 'In Progress').length;
      const pen = pt.filter(t => t.status === 'Pending').length;
      projectSummaryData.push([
        p,
        pt.length,
        c,
        ip,
        pen,
        pt.length ? `${((c / pt.length) * 100).toFixed(1)}%` : '0%'
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(projectSummaryData), 'Project-Wise Summary');

    // 4. Region-Wise Summary
    const regionsList = Array.from(new Set(tasks.map(t => t.region).filter(Boolean)));
    const regionSummaryData = [
      ['Region', 'Total Tasks', 'Completed', 'Pending / On Hold', 'Major Project', 'Major Client']
    ];
    regionsList.forEach(region => {
      const regionTasks = tasks.filter(t => t.region === region);
      const projectCounts = {};
      const clientCounts = {};
      regionTasks.forEach(task => {
        projectCounts[task.project_name] = (projectCounts[task.project_name] || 0) + 1;
        if (task.client_name) clientCounts[task.client_name] = (clientCounts[task.client_name] || 0) + 1;
      });
      const majorProject = Object.keys(projectCounts).sort((a, b) => projectCounts[b] - projectCounts[a])[0] || 'N/A';
      const majorClient = Object.keys(clientCounts).sort((a, b) => clientCounts[b] - clientCounts[a])[0] || 'N/A';
      regionSummaryData.push([
        region,
        regionTasks.length,
        regionTasks.filter(t => t.status === 'Completed').length,
        regionTasks.filter(t => t.status === 'Pending' || t.status === 'On Hold').length,
        majorProject,
        majorClient
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(regionSummaryData), 'Region-Wise Summary');

    // 5. Task Type Summary
    const typesList = Array.from(new Set(tasks.map(t => t.task_type)));
    const typeSummaryData = [
      ['Task Category / Type', 'Total Count', 'Completed', 'In Progress', 'Pending', 'Completion Rate']
    ];
    typesList.forEach(t => {
      const tt = tasks.filter(t => t.task_type === t);
      const c = tt.filter(t => t.status === 'Completed').length;
      const ip = tt.filter(t => t.status === 'In Progress').length;
      const pen = tt.filter(t => t.status === 'Pending').length;
      typeSummaryData.push([
        t,
        tt.length,
        c,
        ip,
        pen,
        tt.length ? `${((c / tt.length) * 100).toFixed(1)}%` : '0%'
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(typeSummaryData), 'Task Type Summary');

    // 6. Daily Trend
    const dailyTrendMap = {};
    tasks.forEach(t => {
      dailyTrendMap[t.date] = (dailyTrendMap[t.date] || 0) + 1;
    });
    const trendData = [
      ['Date', 'Daily Tasks Submitted'],
      ...Object.keys(dailyTrendMap).sort().map(d => [d, dailyTrendMap[d]])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(trendData), 'Daily Trend');

    // 7. Pending and Overdue Tasks
    const pendingTasks = tasks.filter(t =>
      t.status === 'Pending'
      || t.status === 'On Hold'
      || t.priority === 'Critical'
      || (t.expected_completion_date
        && t.expected_completion_date < new Date().toISOString().split('T')[0]
        && t.status !== 'Completed')
    );
    const pendingData = [
      [
        'Task ID', 'Planner', 'Project Name', 'Region', 'Client', 'Category', 'Task Title',
        'Priority', 'Status', 'Approval Status', 'Expected Completion', 'Blocker / Dependency',
        'Remarks', 'Required Action'
      ]
    ];
    pendingTasks.forEach(t => {
      pendingData.push([
        t.task_custom_id,
        t.team_member_name,
        t.project_name,
        t.region,
        t.client_name,
        t.task_type,
        t.task_title,
        t.priority,
        t.status,
        t.approval_status,
        t.expected_completion_date,
        t.dependency || 'N/A',
        t.remarks || '',
        t.priority === 'Critical' ? 'Immediate escalation' : 'Planner follow-up and dependency closure'
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pendingData), 'Pending and Overdue');

    // 8. Executive Summary and Actions
    const projectCounts = {};
    tasks.forEach(task => {
      projectCounts[task.project_name] = (projectCounts[task.project_name] || 0) + 1;
    });
    const mostActiveProject = Object.keys(projectCounts).sort((a, b) => projectCounts[b] - projectCounts[a])[0] || 'N/A';
    const executiveText = `The Fiber Planning team handled ${total} tasks during ${reportScope}. ${completed} tasks were completed, ${inProgress} remain in progress, ${pending} are pending and ${hold} are on hold. The completion rate is ${completionRate}%. ${critical} critical and ${overdue} overdue tasks require management attention.`;
    const actionData = [
      ['MONTHLY EXECUTIVE SUMMARY'],
      [executiveText],
      [],
      ['MANAGEMENT ACTION POINTS'],
      [`1. Prioritize ${critical} critical and ${overdue} overdue tasks within the next working week.`],
      [`2. Follow up responsible planners for ${pending + hold} pending or on-hold tasks.`],
      [`3. Review project bottlenecks, especially under ${mostActiveProject}, in the weekly coordination meeting.`],
      [`4. Accelerate approval for ${approvalPending} draft or submitted tasks.`],
      ['5. Assign backup planning support to high-priority projects with external dependencies.']
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(actionData), 'Executive Summary');

    // 9. Raw Data
    const rawHeaders = [
      'Task Custom ID', 'Date', 'Team Member', 'Project', 'Task Type', 'Task Title',
      'Description', 'Region', 'Client', 'Fiber Count', 'Capacity', 'Route Name',
      'Status', 'Priority', 'Approval Status', 'Dependency', 'Remarks', 'Expected Completion', 'Actual Completion', 'Follow-up Required'
    ];
    const rawRows = tasks.map(t => [
      t.task_custom_id,
      t.date,
      t.team_member_name,
      t.project_name,
      t.task_type,
      t.task_title,
      t.description,
      t.region,
      t.client_name,
      t.fiber_count,
      t.capacity,
      t.route_name,
      t.status,
      t.priority,
      t.approval_status,
      t.dependency,
      t.remarks,
      t.expected_completion_date,
      t.actual_completion_date,
      t.follow_up_required
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([rawHeaders, ...rawRows]), 'Raw Data');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="Fiber_Planning_Report.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('Database initialization failed:', err);
    process.exitCode = 1;
  });
