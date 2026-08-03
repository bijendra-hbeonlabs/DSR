const express = require('express');
const { Op }  = require('sequelize');
const { User, Role, Employee, Department, Designation } = require('../models');
const { authMiddleware, roleCheck } = require('../middleware/auth');
const { hashPassword } = require('../utils/passwordUtils');

const router = express.Router();

router.use(authMiddleware);

// ─────────────────────────────────────────────────────────────
//  GET /api/users  — list all users (SUPER_ADMIN, ADMIN)
// ─────────────────────────────────────────────────────────────
router.get('/', roleCheck(['SUPER_ADMIN', 'ADMIN']), async (req, res) => {
  try {
    const users = await User.findAll({
      include: [
        { model: Role,       as: 'role',       attributes: ['id', 'name'] },
        {
          model: Employee,
          as: 'employee',
          attributes: ['id', 'firstName', 'lastName', 'phone', 'status', 'joinDate'],
          include: [
            { model: Department,  as: 'department',  attributes: ['id', 'name'] },
            { model: Designation, as: 'designation', attributes: ['id', 'name'] },
          ],
        },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
      ],
      attributes: { exclude: ['password'] },
      order: [['username', 'ASC']],
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  GET /api/users/:id  — view one user
// ─────────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Users can only view themselves unless admin
    if (req.user.id !== parseInt(id) && !['SUPER_ADMIN', 'ADMIN'].includes(req.user.role.name)) {
      return res.status(403).json({ error: 'Forbidden – cannot view other user details' });
    }

    const user = await User.findByPk(id, {
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name'] },
        {
          model: Employee,
          as: 'employee',
          include: [
            { model: Department,  as: 'department' },
            { model: Designation, as: 'designation' },
          ],
        },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
      ],
      attributes: { exclude: ['password'] },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch user', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  POST /api/users  — create User + Employee atomically
//  Allowed: SUPER_ADMIN, ADMIN
// ─────────────────────────────────────────────────────────────
router.post('/', roleCheck(['SUPER_ADMIN', 'ADMIN']), async (req, res) => {
  let newUser = null;
  try {
    const {
      // ── Login credentials ──────────────────────────────────
      username, email, password, roleId, departmentId, active,
      // ── Optional employee profile fields ───────────────────
      firstName, lastName, phone, designationId, managerId, joinDate, status,
    } = req.body;

    if (!username || !email || !password || !roleId) {
      return res.status(400).json({ error: 'username, email, password, and roleId are required' });
    }

    // Check uniqueness
    const existingUser = await User.findOne({
      where: { [Op.or]: [{ username }, { email }] },
    });
    if (existingUser) {
      return res.status(400).json({ error: 'Username or Email is already registered' });
    }

    const hashedPassword = await hashPassword(password);

    newUser = await User.create({
      username,
      email,
      password: hashedPassword,
      roleId,
      departmentId: departmentId || null,
      active: active !== undefined ? active : true,
    });

    // ── Auto-create linked Employee profile ────────────────────
    try {
      // Use provided firstName/lastName, otherwise derive from username
      const nameParts  = username.trim().split(/[\s._-]+/);
      const fName = firstName || (nameParts[0]
        ? nameParts[0].charAt(0).toUpperCase() + nameParts[0].slice(1)
        : 'Employee');
      const lName = lastName || (nameParts[1]
        ? nameParts[1].charAt(0).toUpperCase() + nameParts[1].slice(1)
        : 'User');

      await Employee.create({
        userId:       newUser.id,
        firstName:    fName,
        lastName:     lName,
        email,
        phone:         phone         || null,
        departmentId:  departmentId  || null,
        designationId: designationId || null,
        managerId:     managerId     || null,
        joinDate:      joinDate      ? new Date(joinDate) : new Date(),
        status:        status        || ((active !== undefined ? active : true) ? 'Active' : 'Inactive'),
      });
    } catch (empError) {
      await newUser.destroy();
      throw empError;
    }

    res.status(201).json({
      message: 'User and employee profile created successfully',
      user: {
        id:           newUser.id,
        username:     newUser.username,
        email:        newUser.email,
        roleId:       newUser.roleId,
        departmentId: newUser.departmentId,
        active:       newUser.active,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create user', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  PUT /api/users/:id  — update user (self edit, or admin)
// ─────────────────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  try {
    const { id }   = req.params;
    const isSelf   = req.user.id === parseInt(id);
    const isAdmin  = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role.name);

    if (!isSelf && !isAdmin) {
      return res.status(403).json({ error: 'Forbidden – cannot update other users' });
    }

    const user = await User.findByPk(id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { username, email, password, roleId, departmentId, active } = req.body;

    // Check username/email uniqueness
    if (username || email) {
      const orClause = [];
      if (username) orClause.push({ username });
      if (email)    orClause.push({ email });
      const duplicate = await User.findOne({
        where: {
          [Op.or]: orClause,
          id: { [Op.ne]: id },
        },
      });
      if (duplicate) {
        return res.status(400).json({ error: 'Username or Email is already in use' });
      }
    }

    const updates = {};
    if (username) updates.username = username;
    if (email)    updates.email    = email;
    if (password) updates.password = await hashPassword(password);

    // Role/dept/active — admin only
    if (isAdmin) {
      if (roleId      !== undefined) updates.roleId      = roleId;
      if (departmentId !== undefined) updates.departmentId = departmentId || null;
      if (active      !== undefined) updates.active      = active;
    }

    await user.update(updates);

    // ── Sync linked Employee record ────────────────────────────
    const employee = await Employee.findOne({ where: { userId: id } });
    if (employee) {
      const employeeUpdates = {};
      if (email)           employeeUpdates.email        = email;
      if (isAdmin && departmentId !== undefined) employeeUpdates.departmentId = departmentId || null;
      if (isAdmin && active !== undefined) {
        employeeUpdates.status = active ? 'Active' : 'Inactive';
      }
      if (Object.keys(employeeUpdates).length > 0) {
        await employee.update(employeeUpdates);
      }
    }

    res.json({
      message: 'User updated successfully',
      user: {
        id:           user.id,
        username:     user.username,
        email:        user.email,
        roleId:       user.roleId,
        departmentId: user.departmentId,
        active:       user.active,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update user', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  DELETE /api/users/:id  — delete user + employee
//  Allowed: SUPER_ADMIN, ADMIN
// ─────────────────────────────────────────────────────────────
router.delete('/:id', roleCheck(['SUPER_ADMIN', 'ADMIN']), async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.id === parseInt(id)) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    const user = await User.findByPk(id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Delete linked employee first (FK constraint)
    const employee = await Employee.findOne({ where: { userId: id } });
    if (employee) await employee.destroy();

    await user.destroy();
    res.json({ message: 'User and linked employee profile deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete user', details: error.message });
  }
});

module.exports = router;
