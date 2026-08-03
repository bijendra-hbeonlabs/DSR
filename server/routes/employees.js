const express = require('express');
const { Op } = require('sequelize');
const { Employee, User, Department, Designation, Role } = require('../models');
const { authMiddleware, roleCheck } = require('../middleware/auth');
const { hashPassword } = require('../utils/passwordUtils');

const router = express.Router();

router.use(authMiddleware);

// ─────────────────────────────────────────────────────────────
//  GET /api/employees  — list all employees with pagination & search
// ─────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const page   = Math.max(1, parseInt(req.query.page)  || 1);
    const limit  = Math.min(100, parseInt(req.query.limit) || 200);
    const offset = (page - 1) * limit;

    // Optional filters
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.departmentId) where.departmentId = req.query.departmentId;
    if (req.query.search) {
      where[Op.or] = [
        { firstName: { [Op.like]: `%${req.query.search}%` } },
        { lastName:  { [Op.like]: `%${req.query.search}%` } },
        { email:     { [Op.like]: `%${req.query.search}%` } },
      ];
    }

    const { count, rows } = await Employee.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'email', 'roleId', 'active'],
          include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
        },
        { model: Department,  as: 'department',  attributes: ['id', 'name'] },
        { model: Designation, as: 'designation', attributes: ['id', 'name'] },
        {
          model: User,
          as: 'manager',
          attributes: ['id', 'username', 'email'],
          include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
        },
      ],
      limit,
      offset,
      order: [['firstName', 'ASC']],
    });

    res.json({
      data: rows,
      pagination: {
        total:      count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employees', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  IMPORTANT: Keep /register-face BEFORE /:id so Express
//  doesn't treat the literal string "register-face" as an ID.
// ─────────────────────────────────────────────────────────────

// POST /api/employees/register-face  — register face template for logged-in user
router.post('/register-face', async (req, res) => {
  try {
    const { faceTemplate } = req.body;
    if (!faceTemplate) {
      return res.status(400).json({ error: 'Face template is required' });
    }

    const employee = await Employee.findOne({ where: { userId: req.user.id } });
    if (!employee) {
      return res.status(404).json({ error: 'Employee profile not found' });
    }

    await employee.update({ faceTemplate });
    res.json({ message: 'Face template registered successfully', employee });
  } catch (error) {
    res.status(500).json({ error: 'Failed to register face template', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  GET /api/employees/:id
// ─────────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: { exclude: ['password'] },
          include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
        },
        { model: Department,  as: 'department' },
        { model: Designation, as: 'designation' },
        {
          model: User,
          as: 'manager',
          attributes: ['id', 'username', 'email'],
          include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
        },
      ],
    });

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  POST /api/employees  — create User + Employee atomically
//  Allowed: SUPER_ADMIN, ADMIN
// ─────────────────────────────────────────────────────────────
router.post(
  '/',
  roleCheck(['SUPER_ADMIN', 'ADMIN']),
  async (req, res) => {
    let newUser = null;
    try {
      const {
        // User / login fields
        username, email, password,
        roleId = 4,          // default EMPLOYEE
        // Employee / profile fields
        firstName, lastName,
        phone, departmentId, designationId,
        managerId, joinDate,
        status = 'Active',
        active = true,
      } = req.body;

      // ── Validation ──────────────────────────────────────────
      if (!username || !email || !password) {
        return res.status(400).json({ error: 'username, email and password are required' });
      }
      if (!firstName || !lastName) {
        return res.status(400).json({ error: 'firstName and lastName are required' });
      }

      // ── Check uniqueness ─────────────────────────────────────
      const existing = await User.findOne({
        where: { [Op.or]: [{ username }, { email }] },
      });
      if (existing) {
        return res.status(400).json({ error: 'Username or Email is already registered' });
      }

      // ── Create User ──────────────────────────────────────────
      const hashedPassword = await hashPassword(password);
      newUser = await User.create({
        username,
        email,
        password: hashedPassword,
        roleId,
        departmentId: departmentId || null,
        active: active !== undefined ? active : true,
      });

      // ── Create linked Employee profile ────────────────────────
      const employee = await Employee.create({
        userId:       newUser.id,
        firstName,
        lastName,
        email,
        phone:         phone        || null,
        departmentId:  departmentId || null,
        designationId: designationId || null,
        managerId:     managerId    || null,
        joinDate:      joinDate     ? new Date(joinDate) : new Date(),
        status:        status       || 'Active',
      });

      // ── Return with associations ──────────────────────────────
      const full = await Employee.findByPk(employee.id, {
        include: [
          {
            model: User,
            as: 'user',
            attributes: { exclude: ['password'] },
            include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
          },
          { model: Department,  as: 'department' },
          { model: Designation, as: 'designation' },
        ],
      });

      res.status(201).json({
        message:  'Employee and user account created successfully',
        employee: full,
      });
    } catch (error) {
      // Roll back the user if employee creation failed
      if (newUser) {
        try { await newUser.destroy(); } catch (_) { /* ignore */ }
      }
      res.status(500).json({ error: 'Failed to create employee', details: error.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────
//  PUT /api/employees/:id  — update employee (and sync user)
//  Self, SUPER_ADMIN, ADMIN, MANAGER (own team)
// ─────────────────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id, {
      include: [{ model: User, as: 'user' }],
    });

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const roleName = req.user.role?.name;
    const isSelf   = req.user.id === employee.userId;
    const isAdmin  = ['SUPER_ADMIN', 'ADMIN'].includes(roleName);

    if (!isSelf && !isAdmin && roleName !== 'MANAGER') {
      return res.status(403).json({ error: 'Forbidden – insufficient permissions' });
    }

    // ── What can be updated ───────────────────────────────────
    const empFields = [
      'firstName','lastName','phone','departmentId','designationId',
      'managerId','joinDate','status','avatar',
    ];
    const empUpdates = {};
    empFields.forEach(f => {
      if (req.body[f] !== undefined) empUpdates[f] = req.body[f];
    });

    await employee.update(empUpdates);

    // ── Sync linked User ──────────────────────────────────────
    const user = await User.findByPk(employee.userId);
    if (user) {
      const userUpdates = {};
      if (req.body.email       !== undefined) userUpdates.email       = req.body.email;
      if (req.body.departmentId !== undefined) userUpdates.departmentId = req.body.departmentId || null;
      if (req.body.status      !== undefined) {
        userUpdates.active = (req.body.status === 'Active' || req.body.status === 'OnLeave');
      }
      // Only admins can change role
      if (isAdmin && req.body.roleId !== undefined) userUpdates.roleId = req.body.roleId;

      if (Object.keys(userUpdates).length > 0) {
        await user.update(userUpdates);
      }
    }

    // ── Return fresh data ─────────────────────────────────────
    const updated = await Employee.findByPk(employee.id, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: { exclude: ['password'] },
          include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
        },
        { model: Department,  as: 'department' },
        { model: Designation, as: 'designation' },
        { model: User, as: 'manager', attributes: ['id', 'username'] },
      ],
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update employee', details: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
//  DELETE /api/employees/:id  — delete employee + linked user
//  Allowed: SUPER_ADMIN, ADMIN
// ─────────────────────────────────────────────────────────────
router.delete(
  '/:id',
  roleCheck(['SUPER_ADMIN', 'ADMIN']),
  async (req, res) => {
    try {
      const employee = await Employee.findByPk(req.params.id);
      if (!employee) {
        return res.status(404).json({ error: 'Employee not found' });
      }

      // Prevent deleting yourself
      if (req.user.id === employee.userId) {
        return res.status(400).json({ error: 'Cannot delete your own account' });
      }

      const userId = employee.userId;
      await employee.destroy();

      const user = await User.findByPk(userId);
      if (user) await user.destroy();

      res.json({ message: 'Employee and linked user account deleted successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete employee', details: error.message });
    }
  }
);

module.exports = router;
