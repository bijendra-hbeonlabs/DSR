const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

// Graceful MySQL check and SQLite dialect fallback
const dialect = process.env.DB_DIALECT || 'mysql';
if (dialect === 'mysql') {
  try {
    const cp = require('child_process');
    const port = process.env.DB_PORT || 3306;
    const host = process.env.DB_HOST || 'localhost';
    const user = process.env.DB_USER || 'root';
    const password = process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : 'password';
    cp.execSync(`node -e "const mysql = require('mysql2'); const conn = mysql.createConnection({host: '${host}', port: ${port}, user: '${user}', password: '${password}'}); conn.connect((err) => { if (err) { process.exit(1); } else { conn.end(); process.exit(0); } }); setTimeout(() => { process.exit(1); }, 2000);"`, { stdio: 'ignore' });
  } catch (err) {
    console.warn('[SEED DATABASE WARNING] MySQL credentials authentication or connection failed. Switching to SQLite fallback database.');
    process.env.DB_DIALECT = 'sqlite';
  }
}

const { sequelize, Role, User, Department, Designation, Employee } = require('../models');
const { hashPassword } = require('../utils/passwordUtils');

const seedDatabase = async () => {
  try {
    console.log('[SEED] Starting database seed...');

    // Sync database
    await sequelize.sync({ force: true });
    console.log('[SEED] Database synced');

    // ── Step 1: Create Roles ──────────────────────────────────────────────────
    const roles = await Role.bulkCreate([
      { name: 'SUPER_ADMIN', permissions: ['*'] },
      { name: 'ADMIN',       permissions: ['employees', 'projects', 'tasks', 'attendance', 'dsr', 'leaves', 'departments'] },
      { name: 'MANAGER',     permissions: ['team_tasks', 'team_attendance', 'team_dsr', 'my_profile'] },
      { name: 'EMPLOYEE',    permissions: ['my_tasks', 'my_attendance', 'my_dsr', 'my_profile'] },
      { name: 'HR',          permissions: ['employees', 'projects', 'tasks', 'attendance', 'dsr', 'leaves', 'departments'] },
    ]);
    console.log('[SEED] Created 5 roles: SUPER_ADMIN, ADMIN, MANAGER, EMPLOYEE, HR');

    // ── Step 2: Create Departments ────────────────────────────────────────────
    // Parent departments
    const parentDepts = await Department.bulkCreate([
      { name: 'Research & Development', description: 'R&D Department — Embedded systems, electronics hardware, software development, and quality assurance.' },
      { name: 'Design',                 description: 'UI/UX Design, product design, brand visuals, and graphic artwork.' },
      { name: 'Sales',                  description: 'Client acquisition, partnership management, and account management.' },
      { name: 'HR',                     description: 'Talent recruitment, employee relations, workspace culture, and payroll compliance.' },
      { name: 'Finance',                description: 'Accounting audit, budget forecast, capital allocation, and financial planning.' },
      { name: 'Owner',                  description: 'Executive leadership, corporate ownership, and strategic decision planning.' },
      { name: 'Sales & Marketing',      description: 'Brand expansion, corporate communications, and product sales campaigns.' },
    ]);

    // Sub-departments under R&D
    const subDepts = await Department.bulkCreate([
      { name: 'Embedded Systems',    description: 'Embedded Systems Engineering',       parentId: parentDepts[0].id },
      { name: 'Software Development',description: 'Software Engineering Department',     parentId: parentDepts[0].id },
      { name: 'Hardware Design',     description: 'Electronics & Hardware Design',       parentId: parentDepts[0].id },
      { name: 'Quality Assurance',   description: 'QA & Software Testing',              parentId: parentDepts[0].id },
    ]);

    const departments = [...parentDepts, ...subDepts];
    console.log('[SEED] Created 7 parent departments + 4 R&D sub-departments');

    // ── Step 3: Create Designations ───────────────────────────────────────────
    await Designation.bulkCreate([
      { name: 'Senior Developer',             departmentId: departments[8].id  }, // Software Dev
      { name: 'Junior Developer',             departmentId: departments[8].id  },
      { name: 'Tech Lead',                    departmentId: departments[8].id  },
      { name: 'Senior Designer',              departmentId: departments[1].id  }, // Design
      { name: 'UI Designer',                  departmentId: departments[1].id  },
      { name: 'Sales Executive',              departmentId: departments[2].id  }, // Sales
      { name: 'Sales Manager',                departmentId: departments[2].id  },
      { name: 'HR Manager',                   departmentId: departments[3].id  }, // HR
      { name: 'HR Executive',                 departmentId: departments[3].id  },
      { name: 'Finance Manager',              departmentId: departments[4].id  }, // Finance
      { name: 'Accounts Executive',           departmentId: departments[4].id  },
      { name: 'Super Admin',                  departmentId: departments[5].id  }, // Owner
      { name: 'Director',                     departmentId: departments[5].id  },
      { name: 'R & D Head',                   departmentId: departments[0].id  }, // R&D
      { name: 'Embedded Firmware Developer',  departmentId: departments[7].id  },
      { name: 'Hardware Design Engineer',     departmentId: departments[9].id  },
      { name: 'QA Automation Engineer',       departmentId: departments[10].id },
      { name: 'Junior QA Tester',             departmentId: departments[10].id },
      { name: 'Embedded Software Engineer',   departmentId: departments[7].id  },
      { name: 'Lead Hardware Architect',      departmentId: departments[9].id  },
      { name: 'Marketing Executive',          departmentId: departments[6].id  }, // Sales & Marketing
      { name: 'Brand Manager',                departmentId: departments[6].id  },
    ]);
    console.log('[SEED] Created designations');

    // ── Step 4: Create ONLY the 3 essential system users ─────────────────────
    //
    //  1. superadmin  — SUPER_ADMIN role  (Owner dept)
    //  2. admin       — ADMIN role        (HR dept)
    //  3. hr          — HR role           (HR dept)
    //
    //  All other real users (managers, employees) are to be added via the
    //  Admin/Super Admin UI after deployment.
    //
    const superAdminRole = roles[0]; // SUPER_ADMIN
    const adminRole      = roles[1]; // ADMIN
    const hrRole         = roles[4]; // HR

    const ownerDept = departments[5]; // Owner
    const hrDept    = departments[3]; // HR

    // Find HR Manager designation
    const hrDesignationId = (await Designation.findOne({ where: { name: 'HR Manager' } }))?.id;
    const superAdminDesignationId = (await Designation.findOne({ where: { name: 'Super Admin' } }))?.id;

    const superAdminUser = await User.create({
      username:     'superadmin',
      email:        'superadmin@hbeonlabs.com',
      password:     await hashPassword('Hbeonlabs@2026'),
      roleId:       superAdminRole.id,
      departmentId: ownerDept.id,
      active:       true,
    });

    const adminUser = await User.create({
      username:     'admin',
      email:        'admin@hbeonlabs.com',
      password:     await hashPassword('Hbeonlabs@2026'),
      roleId:       adminRole.id,
      departmentId: hrDept.id,
      active:       true,
    });

    const hrUser = await User.create({
      username:     'hr',
      email:        'hr@hbeonlabs.com',
      password:     await hashPassword('Hbeonlabs@2026'),
      roleId:       hrRole.id,
      departmentId: hrDept.id,
      active:       true,
    });

    console.log('[SEED] Created 3 system users: superadmin, admin, hr');

    // ── Step 5: Create Employee profiles for the 3 system users ──────────────
    await Employee.bulkCreate([
      {
        userId:        superAdminUser.id,
        firstName:     'Super',
        lastName:      'Admin',
        email:         'superadmin@hbeonlabs.com',
        phone:         '+1-555-1000',
        departmentId:  ownerDept.id,
        designationId: superAdminDesignationId || null,
        status:        'Active',
        joinDate:      new Date('2022-01-01'),
      },
      {
        userId:        adminUser.id,
        firstName:     'System',
        lastName:      'Admin',
        email:         'admin@hbeonlabs.com',
        phone:         '+1-555-2000',
        departmentId:  hrDept.id,
        designationId: hrDesignationId || null,
        status:        'Active',
        joinDate:      new Date('2022-06-01'),
      },
      {
        userId:        hrUser.id,
        firstName:     'HR',
        lastName:      'Manager',
        email:         'hr@hbeonlabs.com',
        phone:         '+1-555-3000',
        departmentId:  hrDept.id,
        designationId: hrDesignationId || null,
        status:        'Active',
        joinDate:      new Date('2023-06-01'),
      },
    ]);
    console.log('[SEED] Created 3 employee profiles');

    // Update department heads
    await ownerDept.update({ headId: superAdminUser.id });
    await hrDept.update({ headId: adminUser.id });

    console.log('');
    console.log('[SEED] ✅ Database seeding completed successfully!');
    console.log('');
    console.log('[SEED] System Credentials (3 default accounts):');
    console.log('  ┌─────────────┬──────────────────────────────┬─────────────┐');
    console.log('  │ Role        │ Username / Email             │ Password    │');
    console.log('  ├─────────────┼──────────────────────────────┼─────────────┤');
    console.log('  │ Super Admin │ superadmin                   │ Hbeonlabs@2026 │');
    console.log('  │ Admin       │ admin                        │ Hbeonlabs@2026 │');
    console.log('  │ HR          │ hr                           │ Hbeonlabs@2026 │');
    console.log('  └─────────────┴──────────────────────────────┴─────────────┘');
    console.log('');
    console.log('[SEED] ℹ️  Add Managers and Employees via the Admin UI after login.');

    if (require.main === module) {
      process.exit(0);
    }
  } catch (error) {
    console.error('[SEED ERROR]', error);
    if (require.main === module) {
      process.exit(1);
    } else {
      throw error;
    }
  }
};

if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;
