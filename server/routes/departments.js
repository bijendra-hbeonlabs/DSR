const express = require('express');
const { Department, Designation, User, Employee } = require('../models');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// Helper: Super Admin only guard
const superAdminOnly = (req, res, next) => {
  if (req.user.role?.name !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Access denied: Super Admin role required' });
  }
  next();
};

// GET /api/departments  — list all departments (all authenticated roles)
router.get('/', async (req, res) => {
  try {
    const departments = await Department.findAll({
      include: [
        { model: Designation, as: 'designations', attributes: ['id', 'name'] },
        { model: Employee, as: 'employees', attributes: ['id'] },
        { model: Department, as: 'subDepartments', attributes: ['id', 'name'] },
        { model: Department, as: 'parent', attributes: ['id', 'name'] },
      ],
      order: [['name', 'ASC']],
    });
    res.json(departments);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch departments', details: error.message });
  }
});

// GET /api/departments/:id — single department (all authenticated roles)
router.get('/:id', async (req, res) => {
  try {
    const dept = await Department.findByPk(req.params.id, {
      include: [
        { model: Designation, as: 'designations', attributes: ['id', 'name'] },
        { model: Employee, as: 'employees', attributes: ['id', 'firstName', 'lastName', 'email'] },
        { model: Department, as: 'subDepartments', attributes: ['id', 'name'] },
        { model: Department, as: 'parent', attributes: ['id', 'name'] },
      ],
    });
    if (!dept) return res.status(404).json({ error: 'Department not found' });
    res.json(dept);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch department', details: error.message });
  }
});

// POST /api/departments — create department (Super Admin only)
router.post('/', superAdminOnly, async (req, res) => {
  try {
    const { name, description, parentId, headId } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Department name is required' });
    }

    // Check for duplicate name
    const existing = await Department.findOne({ where: { name: name.trim() } });
    if (existing) {
      return res.status(409).json({ error: `A department named "${name.trim()}" already exists` });
    }

    // Validate parentId if provided
    if (parentId) {
      const parent = await Department.findByPk(parentId);
      if (!parent) return res.status(400).json({ error: 'Parent department not found' });
    }

    const dept = await Department.create({
      name: name.trim(),
      description: description?.trim() || '',
      parentId: parentId || null,
      headId: headId || null,
    });

    const created = await Department.findByPk(dept.id, {
      include: [
        { model: Designation, as: 'designations', attributes: ['id', 'name'] },
        { model: Employee, as: 'employees', attributes: ['id'] },
        { model: Department, as: 'parent', attributes: ['id', 'name'] },
      ],
    });

    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create department', details: error.message });
  }
});

// PUT /api/departments/:id — update department (Super Admin only)
router.put('/:id', superAdminOnly, async (req, res) => {
  try {
    const dept = await Department.findByPk(req.params.id);
    if (!dept) return res.status(404).json({ error: 'Department not found' });

    const { name, description, parentId, headId } = req.body;

    if (name && name.trim()) {
      // Check duplicate name (excluding self)
      const existing = await Department.findOne({
        where: { name: name.trim() }
      });
      if (existing && existing.id !== dept.id) {
        return res.status(409).json({ error: `A department named "${name.trim()}" already exists` });
      }
      dept.name = name.trim();
    }

    if (description !== undefined) dept.description = description?.trim() || '';

    // Prevent circular parent assignment
    if (parentId !== undefined) {
      if (parentId && parseInt(parentId) === dept.id) {
        return res.status(400).json({ error: 'A department cannot be its own parent' });
      }
      dept.parentId = parentId || null;
    }

    if (headId !== undefined) dept.headId = headId || null;

    await dept.save();

    const updated = await Department.findByPk(dept.id, {
      include: [
        { model: Designation, as: 'designations', attributes: ['id', 'name'] },
        { model: Employee, as: 'employees', attributes: ['id'] },
        { model: Department, as: 'parent', attributes: ['id', 'name'] },
      ],
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update department', details: error.message });
  }
});

// DELETE /api/departments/:id — delete department (Super Admin only)
router.delete('/:id', superAdminOnly, async (req, res) => {
  try {
    const dept = await Department.findByPk(req.params.id, {
      include: [{ model: Employee, as: 'employees', attributes: ['id'] }]
    });
    if (!dept) return res.status(404).json({ error: 'Department not found' });

    // Guard: can't delete if employees are still assigned
    if (dept.employees && dept.employees.length > 0) {
      return res.status(400).json({
        error: `Cannot delete department "${dept.name}" — ${dept.employees.length} employee(s) are still assigned to it. Reassign them first.`
      });
    }

    await dept.destroy();
    res.json({ success: true, message: `Department "${dept.name}" deleted successfully` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete department', details: error.message });
  }
});

module.exports = router;
