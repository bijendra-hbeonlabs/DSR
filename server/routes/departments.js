const express = require('express');
const { Department, Designation, User } = require('../models');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// GET /api/departments  — list all departments
router.get('/', async (req, res) => {
  try {
    const departments = await Department.findAll({
      include: [{ model: Designation, as: 'designations', attributes: ['id', 'name'] }],
      order: [['name', 'ASC']],
    });
    res.json(departments);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch departments', details: error.message });
  }
});

// GET /api/departments/:id
router.get('/:id', async (req, res) => {
  try {
    const dept = await Department.findByPk(req.params.id, {
      include: [{ model: Designation, as: 'designations', attributes: ['id', 'name'] }],
    });
    if (!dept) return res.status(404).json({ error: 'Department not found' });
    res.json(dept);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch department', details: error.message });
  }
});

module.exports = router;
