const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'tasks.db');
const db = new sqlite3.Database(dbPath);

const defaultProjects = [
  'Robi Dark Core',
  'IPTX Backbone',
  'General Maintenance NTTN',
  'ISP Regular Connectivity',
  'DWDM Expansion',
  'OH to UG Migration',
  'Teletalk Project',
  'CO Shifting',
  'Ring Optimization'
];

const defaultTaskTypes = [
  'T-Joint Plan',
  'SPR Plan',
  'Feedback Review',
  'HDD Plan',
  'Cable Blowing Plan',
  'EP Ducting Plan',
  'OH Plan',
  'Loop Diagram Review',
  'Traffic Migration Plan',
  'As-built Review',
  'Route Feasibility'
];

const defaultClients = [
  'Robi Axiata',
  'Grameenphone',
  'Teletalk',
  'Banglalink',
  'Fiber@Home',
  'Summit Communications',
  'Bahon',
  'Link3',
  'Carnival',
  'Others'
];

const defaultRegions = [
  'Dhaka Metro',
  'Dhaka North',
  'Dhaka South',
  'Chittagong',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barisal',
  'Rangpur',
  'Mymensingh'
];

const defaultStatuses = [
  'Pending',
  'In Progress',
  'Completed',
  'On Hold',
  'Cancelled'
];

const defaultPriorities = [
  'Low',
  'Medium',
  'High',
  'Critical'
];

function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function getQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function getTableColumns(table) {
  return getQuery(`PRAGMA table_info(${table})`);
}

async function addColumnIfMissing(table, column, definition) {
  const columns = await getTableColumns(table);
  if (!columns.some(item => item.name === column)) {
    await runQuery(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function upsertDefaultUsers(resetCredentials = false) {
  const defaults = [
    {
      username: 'bhabotos',
      email: 'bhabotos@example.com',
      password: 'Admin@123',
      role: 'admin',
      name: 'Bhabotos'
    },
    {
      username: 'ahsan',
      email: 'ahsan@example.com',
      password: 'Ahsan@123',
      role: 'member',
      name: 'Ahsan'
    },
    {
      username: 'sohel',
      email: 'sohel@example.com',
      password: 'Sohel@123',
      role: 'member',
      name: 'Sohel'
    },
    {
      username: 'anik',
      email: 'anik@example.com',
      password: 'Anik@123',
      role: 'member',
      name: 'Anik'
    }
  ];

  for (const user of defaults) {
    const passwordHash = await bcrypt.hash(user.password, 10);
    const existing = await getQuery(
      "SELECT id FROM users WHERE lower(username) = lower(?) OR lower(email) = lower(?)",
      [user.username, user.email]
    );

    if (existing.length > 0) {
      if (resetCredentials) {
        await runQuery(
          `UPDATE users
           SET username = ?, email = ?, password = ?, role = ?, name = ?, status = 'active'
           WHERE id = ?`,
          [user.username, user.email, passwordHash, user.role, user.name, existing[0].id]
        );
      } else {
        await runQuery(
          `UPDATE users
           SET username = ?, email = ?, role = ?, name = ?, status = 'active'
           WHERE id = ?`,
          [user.username, user.email, user.role, user.name, existing[0].id]
        );
      }
    } else {
      await runQuery(
        `INSERT INTO users (username, email, password, role, name, status)
         VALUES (?, ?, ?, ?, ?, 'active')`,
        [user.username, user.email, passwordHash, user.role, user.name]
      );
    }
  }
}

async function migrateExistingDatabase() {
  const originalUserColumns = await getTableColumns('users');
  const isLegacySchema = !originalUserColumns.some(item => item.name === 'email');
  await addColumnIfMissing('users', 'email', 'TEXT');
  await addColumnIfMissing('users', 'status', "TEXT NOT NULL DEFAULT 'active'");
  await addColumnIfMissing('tasks', 'planner_id', 'INTEGER');
  await addColumnIfMissing('tasks', 'approval_status', "TEXT NOT NULL DEFAULT 'Submitted'");

  await runQuery("UPDATE users SET status = 'active' WHERE status IS NULL OR status = ''");
  await runQuery(
    `UPDATE tasks
     SET planner_id = (
       SELECT users.id
       FROM users
       WHERE lower(users.name) = lower(tasks.team_member_name)
       LIMIT 1
     )
     WHERE planner_id IS NULL`
  );
  await runQuery(
    "UPDATE tasks SET approval_status = 'Submitted' WHERE approval_status IS NULL OR approval_status = ''"
  );
  await runQuery("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)");
  await runQuery("CREATE INDEX IF NOT EXISTS idx_tasks_planner_id ON tasks(planner_id)");
  await runQuery("CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date)");
  await runQuery("CREATE INDEX IF NOT EXISTS idx_tasks_approval ON tasks(approval_status)");

  await upsertDefaultUsers(isLegacySchema);
  const legacyUsers = await getQuery(
    "SELECT id FROM users WHERE lower(username) IN ('sadman', 'mizan')"
  );
  for (const legacyUser of legacyUsers) {
    await runQuery("UPDATE tasks SET planner_id = NULL WHERE planner_id = ?", [legacyUser.id]);
  }
  await runQuery("DELETE FROM users WHERE lower(username) IN ('sadman', 'mizan')");
  await runQuery(
    "UPDATE users SET status = 'inactive' WHERE lower(username) NOT IN ('bhabotos', 'ahsan', 'sohel', 'anik')"
  );

  // Re-run ownership backfill after default account normalization (for example Sohel Rana -> Sohel).
  await runQuery(
    `UPDATE tasks
     SET planner_id = (
       SELECT users.id
       FROM users
       WHERE lower(users.name) = lower(tasks.team_member_name)
          OR (lower(users.name) = 'sohel' AND lower(tasks.team_member_name) = 'sohel rana')
       LIMIT 1
     )
     WHERE planner_id IS NULL`
  );
  await runQuery(
    `UPDATE tasks
     SET team_member_name = (
       SELECT users.name FROM users WHERE users.id = tasks.planner_id
     )
     WHERE planner_id IS NOT NULL`
  );
}

async function initDB() {
  const existing = await getQuery(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  );
  if (existing.length > 0 && process.env.RESET_DATABASE !== 'true') {
    await migrateExistingDatabase();
    console.log('Existing database migrated and default team accounts synchronized.');
    return;
  }

  return new Promise((resolve, reject) => db.serialize(async () => {
    try {
    // Drop existing tables to recreate schema cleanly with the new fields
    db.run(`DROP TABLE IF EXISTS users`);
    db.run(`DROP TABLE IF EXISTS projects`);
    db.run(`DROP TABLE IF EXISTS task_types`);
    db.run(`DROP TABLE IF EXISTS clients`);
    db.run(`DROP TABLE IF EXISTS regions`);
    db.run(`DROP TABLE IF EXISTS statuses`);
    db.run(`DROP TABLE IF EXISTS priorities`);
    db.run(`DROP TABLE IF EXISTS tasks`);
    db.run(`DROP TABLE IF EXISTS saved_filters`);
    db.run(`DROP TABLE IF EXISTS generated_reports`);
    db.run(`DROP TABLE IF EXISTS ai_summaries`);

    // 1. Create tables
    db.run(`CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT CHECK( role IN ('admin', 'member', 'viewer') ) NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE task_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE regions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE statuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE priorities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_custom_id TEXT UNIQUE NOT NULL,
      date TEXT NOT NULL,
      planner_id INTEGER,
      team_member_name TEXT NOT NULL,
      project_name TEXT NOT NULL,
      task_type TEXT NOT NULL,
      task_title TEXT NOT NULL,
      description TEXT,
      region TEXT,
      client_name TEXT,
      fiber_count INTEGER,
      capacity TEXT,
      route_name TEXT,
      status TEXT NOT NULL,
      priority TEXT NOT NULL,
      dependency TEXT,
      remarks TEXT,
      attachment_path TEXT,
      expected_completion_date TEXT,
      actual_completion_date TEXT,
      follow_up_required TEXT,
      approval_status TEXT NOT NULL DEFAULT 'Submitted',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (planner_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE saved_filters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      filters_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE generated_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_type TEXT NOT NULL,
      report_date TEXT NOT NULL,
      content_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE ai_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      summary_text TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    console.log('Tables initialized. Seeding master data...');

    // Seed users
    await upsertDefaultUsers();

    const seedTable = (table, defaults) => {
      const stmt = db.prepare(`INSERT INTO ${table} (name) VALUES (?)`);
      defaults.forEach(item => stmt.run(item));
      stmt.finalize();
    };

    seedTable('projects', defaultProjects);
    seedTable('task_types', defaultTaskTypes);
    seedTable('clients', defaultClients);
    seedTable('regions', defaultRegions);
    seedTable('statuses', defaultStatuses);
    seedTable('priorities', defaultPriorities);

    // Seed sample tasks for May & June 2026
    console.log('Seeding sample task data...');
    const seededUsers = await getQuery(
      "SELECT id, name FROM users WHERE status = 'active' AND role IN ('admin', 'member')"
    );
    const members = seededUsers.map(user => ({ id: user.id, name: user.name }));
    const taskTitles = {
      'T-Joint Plan': ['T-Joint Plan at Gulshan-2 Circle', 'T-Joint splicing planning for GP link', 'Splicing closure details for Mirpur Road-10'],
      'SPR Plan': ['SPR Link Planning for Robi site', 'SPR Ring layout review', 'SPR node mapping for Uttara Sector 4'],
      'Feedback Review': ['Feedback review on Ring-3 layout', 'Review of Banani UG planning document', 'OH plan review for Tejgaon link'],
      'HDD Plan': ['HDD plan across Airport Road crossing', 'HDD boring planning for Rampura canal'],
      'Cable Blowing Plan': ['Cable Blowing plan for Kuril Flyover', 'Blowing setup review near Banani POP'],
      'EP Ducting Plan': ['EP Ducting plan for Badda Link', 'Duct allocation scheme near Farmgate', 'Underground HDPE duct mapping'],
      'OH Plan': ['Overhead link plan for Demra bridge', 'OH to UG Migration planning draft', 'Overhead route clearance checklist'],
      'Loop Diagram Review': ['Loop diagram for Ring-1 splice box', 'Loop drawing for Gulshan-2 POP', 'Loop diagram review and update'],
      'Traffic Migration Plan': ['Traffic migration map for Banani-Gulshan link', 'Hot-cut traffic shift checklist', 'Backbone ring optimization traffic plan'],
      'As-built Review': ['As-built layout audit for Dhanmondi Ring', 'As-built verification of GP connectivity', 'As-built feedback for Wari area'],
      'Route Feasibility': ['Feasibility planning for Kazi Nazrul Islam Ave', 'Fiber route design from Kawran Bazar to Shahbagh', 'Route layout verification for FHL POP']
    };

    const descriptions = [
      'Planning team inspected the route. Ready for execution.',
      'Completed documentation and submitted for approval.',
      'Awaiting feedback from field survey team.',
      'Critical link path resolved with local authority permission.',
      'Revised drawing due to existing underground utility conflicts.',
      'Designed alternative path to avoid high-traffic crossing.',
      'Coordinated with operations team for hot migration window.',
      'Route mapped using Google Earth and verified via physical survey.'
    ];

    const remarks = [
      'No issues reported.',
      'Requires quick sign-off from Client.',
      'Completed before deadline.',
      'Delayed due to rain and permissions.',
      'High priority, critical path.',
      'Pending approval from client operations.',
      'Successfully optimized 4 cores.',
      ''
    ];

    const startDate = new Date('2026-05-01');
    const endDate = new Date('2026-06-07');
    let taskIndex = 1;

    const stmt = db.prepare(`INSERT INTO tasks (
      task_custom_id, date, planner_id, team_member_name, project_name, task_type, task_title, description,
      region, client_name, fiber_count, capacity, route_name, status, priority, dependency, remarks, attachment_path,
      expected_completion_date, actual_completion_date, follow_up_required, approval_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    // Loop over dates
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      // Generate more tasks to feel like a real team
      const tasksCount = isWeekend ? (Math.random() > 0.6 ? 2 : 0) : (Math.floor(Math.random() * 4) + 3); // 3 to 6 tasks per day

      for (let i = 0; i < tasksCount; i++) {
        const member = members[Math.floor(Math.random() * members.length)];
        const proj = defaultProjects[Math.floor(Math.random() * defaultProjects.length)];
        const type = defaultTaskTypes[Math.floor(Math.random() * defaultTaskTypes.length)];
        const client = defaultClients[Math.floor(Math.random() * defaultClients.length)];
        const region = defaultRegions[Math.floor(Math.random() * defaultRegions.length)];
        
        const titleList = taskTitles[type] || ['General fiber planning task'];
        const title = titleList[Math.floor(Math.random() * titleList.length)];
        const desc = descriptions[Math.floor(Math.random() * descriptions.length)];
        const remark = remarks[Math.floor(Math.random() * remarks.length)];

        // Distribute status reasonably
        const randStatus = Math.random();
        const status = randStatus > 0.4 ? 'Completed' : (randStatus > 0.15 ? 'In Progress' : (randStatus > 0.05 ? 'Pending' : 'On Hold'));
        const priority = defaultPriorities[Math.floor(Math.random() * defaultPriorities.length)];

        const fiberCount = [12, 24, 48, 96, 144, 288][Math.floor(Math.random() * 6)];
        const capacity = ['10G', '100G', 'Dark Core', '2.5G'][Math.floor(Math.random() * 4)];
        const routeName = `${region.split(' ')[0]} - Link Route - ${Math.floor(Math.random() * 20) + 1}`;
        const customId = `TASK-${String(taskIndex).padStart(4, '0')}`;
        const dependency = status === 'Pending' || priority === 'Critical' ? 'Awaiting field team feasibility verify' : '';

        // expected dates
        const expDate = new Date(d);
        expDate.setDate(expDate.getDate() + 2);
        const expDateStr = expDate.toISOString().split('T')[0];
        const actDateStr = status === 'Completed' ? dateStr : '';
        const followUp = status !== 'Completed' && Math.random() > 0.5 ? 'Yes' : 'No';

        stmt.run(
          customId,
          dateStr,
          member.id,
          member.name,
          proj,
          type,
          title,
          desc,
          region,
          client,
          fiberCount,
          capacity,
          routeName,
          status,
          priority,
          dependency,
          remark,
          '',
          expDateStr,
          actDateStr,
          followUp,
          'Approved'
        );
        taskIndex++;
      }
    }
    stmt.finalize((err) => {
      if (err) {
        reject(err);
        return;
      }
      console.log(`Successfully seeded ${taskIndex - 1} sample tasks across May & June.`);
      resolve();
    });
    } catch (err) {
      reject(err);
    }
  }));
}

module.exports = {
  db,
  initDB,
  runQuery,
  getQuery
};
