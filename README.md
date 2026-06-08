# Fiber Planning Daily Work Reporting System

This is an upgraded daily task management and corporate work update reporting application tailored for telecom infrastructure, NTTN, and fiber planning teams.

## Team Access

The API uses JWT authentication and bcrypt password hashes. Login accepts either username or email.

| Name | Email | Role | Default password |
| --- | --- | --- | --- |
| Bhabotos | `bhabotos@example.com` | Admin | `Admin@123` |
| Ahsan | `ahsan@example.com` | Team Member | `Ahsan@123` |
| Sohel | `sohel@example.com` | Team Member | `Sohel@123` |
| Anik | `anik@example.com` | Team Member | `Anik@123` |

Change default passwords before using the system outside a local development environment.

Admins can manage all tasks and reports, approve or reject submissions, export data, and maintain master data. Team members can only view and edit their own tasks, and approved tasks are locked from member edits.

## Upgraded Modules & Features Implemented
1. **Interactive Dashboard Enhancement:**
   - 16 Core KPIs: Total Tasks, Completed, Pending, In Progress, Hold, Critical, Team Size, Active Working Days, Today's Submitted, Current Month Tasks, Task Completion Rate, Pending Rate, Average Tasks Per Day, Top Performer, Most Active Project, Most Pending Project.
   - Clickable KPI Cards: Clicking any card filters the tasks list table dynamically.
   - Clickable Chart Segments: Clicking legends/bars updates filter constraints instantly.
2. **Advanced Filter Panel:**
   - Multi-criteria filter options (Planner, Project, Task Type, Status, Priority, Search Query).
   - Saved Filter Views: Save current context query settings to easily load later.
   - Preset timeframes: Today, This Month, Last Month.
3. **Daily Person-wise Report:**
   - Select date and team member to automatically compile individual diaries, metrics, pending blocks, remarks, achievements, and follow-ups.
   - **Copy Email Format:** Outputs copyable daily report templates.
4. **Team Daily Consolidated Report:**
   - Consolidated list of active planners, workload charts, critical issues, and a copyable email summary.
5. **Monthly Team Report Board:**
   - Monthly completion stats, performance KPIs, and project/task type tables.
6. **Monthly Person-Wise Performance Table:**
   - Productivity indices (Excellent, Good, Average, Needs Attention).
   - Conditional formatting (Green = High completion rate, Yellow = Medium, Red = High pending rate).
7. **AI Reporting assistant:**
   - Instant text generation summarizing key achievements, top blocked risks, and recommended actions.
8. **Export Center:**
   - Upgraded Excel workbook with 7 sheets: `Dashboard Summary`, `Person-Wise Summary`, `Project-Wise Summary`, `Task Type Summary`, `Daily Trend`, `Pending Tasks`, `Raw Data`.
9. **Notification & Alert System:**
   - Dashboard notifications for critical priority tasks, overdue deadlines, and follow-up flags.

---

## Folder Structure
```text
report-system/
├── backend/
│   ├── uploads/            # attached drawings/diagram files
│   ├── database.js         # SQLite database schema, user accounts & mock data
│   ├── server.js           # API Endpoints, analytics engines & Excel builder
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.jsx         # central dashboard, data actions, UI routing
    │   ├── index.css       # HSL Red-Blue-White styling & design tokens
    │   └── main.jsx
    └── package.json
```

---

## Database Schema (`tasks.db`)

### `tasks` Table (Upgraded)
- `id` (INTEGER, Primary Key)
- `task_custom_id` (TEXT, Unique: e.g. `TASK-0001`)
- `date` (TEXT, YYYY-MM-DD)
- `planner_id` (INTEGER, owner user ID)
- `team_member_name` (TEXT)
- `project_name` (TEXT)
- `task_type` (TEXT)
- `task_title` (TEXT)
- `description` (TEXT)
- `region` (TEXT)
- `client_name` (TEXT)
- `fiber_count` (INTEGER)
- `capacity` (TEXT)
- `route_name` (TEXT)
- `status` (TEXT)
- `priority` (TEXT)
- `dependency` (TEXT)
- `remarks` (TEXT)
- `attachment_path` (TEXT)
- `expected_completion_date` (TEXT, YYYY-MM-DD)
- `actual_completion_date` (TEXT, YYYY-MM-DD)
- `follow_up_required` (TEXT, Yes/No)
- `approval_status` (TEXT: Draft, Submitted, Approved, Rejected)

### `users` Table
- `id` (INTEGER, Primary Key)
- `username` (TEXT, Unique)
- `email` (TEXT, Unique)
- `password` (TEXT, bcrypt hash)
- `role` (TEXT: admin, member, viewer)
- `name` (TEXT)
- `status` (TEXT: active/inactive)
- `created_at` (DATETIME)

### `saved_filters` Table (New)
- `id` (INTEGER, Primary Key)
- `name` (TEXT)
- `filters_json` (TEXT)

---

## Run Commands
From the project root:
- Install dependencies: `npm run install-all`
- Backend: `npm run backend` (starts on `http://localhost:5000`)
- Frontend: `npm run frontend` (starts on `http://localhost:5173`)
- Frontend lint: `npm run lint --prefix frontend`
- Frontend production build: `npm run build --prefix frontend`

Set a private JWT secret before starting the backend:

```powershell
$env:JWT_SECRET = 'replace-with-a-long-random-secret'
npm run backend
```

The database migration runs automatically on backend startup and preserves existing task data. Set `RESET_DATABASE=true` only when an intentional full reset and reseed is required.
