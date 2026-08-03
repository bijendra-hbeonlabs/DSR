'use client';

import { useAuth } from '@/lib/auth-context';
import { useEffect, useState } from 'react';
import { employeesAPI, projectsAPI, tasksAPI, attendanceAPI, dsrAPI, leavesAPI } from '@/lib/api-client';
import { Employee, Project, Task, Attendance, DSR, Leave } from '@/lib/types';
import { Briefcase, Users, Building, ShieldAlert, Award, X, CheckCircle2, FileText, Calendar, Power, Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';

const API_BASE = typeof window !== 'undefined'
  ? `${window.location.protocol}//${window.location.hostname}:5002/api`
  : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5002/api');

interface Department {
  id: number;
  name: string;
  description: string;
  parentId?: number | null;
  headId?: number | null;
  parent?: { id: number; name: string } | null;
  subDepartments?: { id: number; name: string }[];
  employees?: { id: number }[];
  designations?: { id: number; name: string }[];
}

export default function DepartmentsPage() {
  const { token, user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const isSuperAdmin = user?.roleName === 'SUPER_ADMIN';

  // Department modal states
  const [selectedDeptForEmployees, setSelectedDeptForEmployees] = useState<Department | null>(null);
  const [showDeptEmployeesModal, setShowDeptEmployeesModal] = useState(false);

  // CRUD Modal States
  const [showCreateEditModal, setShowCreateEditModal] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptFormName, setDeptFormName] = useState('');
  const [deptFormDescription, setDeptFormDescription] = useState('');
  const [deptFormParentId, setDeptFormParentId] = useState<number | ''>('');
  const [deptFormError, setDeptFormError] = useState('');
  const [deptFormLoading, setDeptFormLoading] = useState(false);

  // Delete confirm
  const [confirmDeleteDept, setConfirmDeleteDept] = useState<Department | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Employee work profile view states
  const [selectedEmployeeForView, setSelectedEmployeeForView] = useState<Employee | null>(null);
  const [showWorkProfileModal, setShowWorkProfileModal] = useState(false);
  const [employeeProjects, setEmployeeProjects] = useState<Project[]>([]);
  const [employeeTasks, setEmployeeTasks] = useState<Task[]>([]);
  const [employeeAttendance, setEmployeeAttendance] = useState<Attendance[]>([]);
  const [employeeLeaves, setEmployeeLeaves] = useState<Leave[]>([]);
  const [employeeDSRs, setEmployeeDSRs] = useState<DSR[]>([]);
  const [activeModalTab, setActiveModalTab] = useState<'work' | 'attendance' | 'leaves' | 'dsr'>('work');
  const [detailsDateFilter, setDetailsDateFilter] = useState('');
  const [isLoadingWorkProfile, setIsLoadingWorkProfile] = useState(false);

  const fetchDepartments = async () => {
    try {
      if (!token) return;
      const res = await fetch(`${API_BASE}/departments`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDepartments(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.warn('Failed to fetch departments:', error);
    }
  };

  const handleOpenWorkProfile = async (emp: Employee) => {
    setSelectedEmployeeForView(emp);
    setShowWorkProfileModal(true);
    setIsLoadingWorkProfile(true);
    setActiveModalTab('work');
    setDetailsDateFilter('');
    try {
      const tokenToUse = token || '';
      const projectsRes = await projectsAPI.getAll({}, tokenToUse);
      const allProjects: Project[] = projectsRes.data || [];
      const assignedProjects = allProjects.filter(p =>
        p.members?.some(m => m.userId === emp.userId) || p.teamLeadId === emp.userId
      );
      setEmployeeProjects(assignedProjects);

      const tasksRes = await tasksAPI.getAll({ assignedTo: emp.userId }, tokenToUse);
      setEmployeeTasks(tasksRes.data || []);

      const attendanceRes = await attendanceAPI.getAll({ employeeId: emp.id }, tokenToUse);
      setEmployeeAttendance(Array.isArray(attendanceRes) ? attendanceRes : attendanceRes.data || []);

      const leavesRes = await leavesAPI.getAll({ employeeId: emp.id }, tokenToUse);
      setEmployeeLeaves(Array.isArray(leavesRes) ? leavesRes : leavesRes.data || []);

      const dsrRes = await dsrAPI.getAll({ employeeId: emp.id }, tokenToUse);
      setEmployeeDSRs(Array.isArray(dsrRes) ? dsrRes : dsrRes.data || []);
    } catch (error) {
      console.error('Failed to load employee work profile details:', error);
    } finally {
      setIsLoadingWorkProfile(false);
    }
  };

  const handleToggleEmployeeStatus = async (emp: Employee) => {
    if (!token) return;
    const newStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await employeesAPI.update(emp.id, { status: newStatus }, token);
      setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, status: newStatus } : e));
      if (selectedEmployeeForView && selectedEmployeeForView.id === emp.id) {
        setSelectedEmployeeForView(prev => prev ? { ...prev, status: newStatus } : null);
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to update employee status');
    }
  };

  const openCreateModal = () => {
    setEditingDept(null);
    setDeptFormName('');
    setDeptFormDescription('');
    setDeptFormParentId('');
    setDeptFormError('');
    setShowCreateEditModal(true);
  };

  const openEditModal = (dept: Department, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingDept(dept);
    setDeptFormName(dept.name);
    setDeptFormDescription(dept.description || '');
    setDeptFormParentId(dept.parentId || '');
    setDeptFormError('');
    setShowCreateEditModal(true);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !deptFormName.trim()) {
      setDeptFormError('Department name is required.');
      return;
    }
    setDeptFormLoading(true);
    setDeptFormError('');
    try {
      const payload = {
        name: deptFormName.trim(),
        description: deptFormDescription.trim(),
        parentId: deptFormParentId || null
      };
      const url = editingDept
        ? `${API_BASE}/departments/${editingDept.id}`
        : `${API_BASE}/departments`;
      const method = editingDept ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save department');
      await fetchDepartments();
      setShowCreateEditModal(false);
    } catch (err: any) {
      setDeptFormError(err.message || 'Failed to save department');
    } finally {
      setDeptFormLoading(false);
    }
  };

  const handleDeleteDept = async () => {
    if (!confirmDeleteDept || !token) return;
    setDeleteLoading(true);
    setDeleteError('');
    try {
      const res = await fetch(`${API_BASE}/departments/${confirmDeleteDept.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete');
      await fetchDepartments();
      setConfirmDeleteDept(null);
    } catch (err: any) {
      setDeleteError(err.message || 'Failed to delete department');
    } finally {
      setDeleteLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Active':
        return <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full">Active</span>;
      case 'OnLeave':
        return <span className="px-2.5 py-1 text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded-full">On Leave</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded-full">Inactive</span>;
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (!token) return;
        await fetchDepartments();
        const response = await employeesAPI.getAll({}, token);
        const data = Array.isArray(response) ? response : response.data || response.employees || [];
        setEmployees(data);
      } catch (error) {
        console.warn('Failed to fetch data:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [token]);

  const getEmployeesInDept = (deptId: number) => {
    return employees.filter(emp => emp.departmentId === deptId);
  };

  return (
    <div className="space-y-8 bg-slate-50 min-h-screen p-4 sm:p-6 dark:bg-slate-950 dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">Departments</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">View corporate departments structure and member directory</p>
        </div>
        {isSuperAdmin && (
          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition text-sm font-semibold shadow-md shadow-blue-600/10 cursor-pointer"
          >
            <Plus size={16} />
            New Department
          </button>
        )}
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Departments</p>
          <p className="text-3xl font-black text-blue-600 mt-1">{departments.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Employees</p>
          <p className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1">{employees.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Staff</p>
          <p className="text-3xl font-black text-emerald-600 mt-1">{employees.filter(e => e.status === 'Active').length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Sub-departments</p>
          <p className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1">{departments.filter(d => d.parentId).length}</p>
        </div>
      </div>

      {/* Directory Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-6 h-64">
              <div className="h-6 bg-slate-200 rounded w-1/3 mb-4"></div>
              <div className="h-4 bg-slate-200 rounded w-full mb-2"></div>
              <div className="h-4 bg-slate-200 rounded w-2/3"></div>
            </div>
          ))}
        </div>
      ) : departments.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center shadow-sm">
          <Building size={40} className="mx-auto mb-3 text-slate-300" />
          <p className="font-semibold text-slate-700 dark:text-slate-300">No departments found</p>
          {isSuperAdmin && (
            <button
              onClick={openCreateModal}
              className="mt-3 text-blue-600 hover:text-blue-700 text-sm font-bold cursor-pointer"
            >
              Create the first department
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {departments.map((dept) => {
            const deptEmployees = getEmployeesInDept(dept.id);
            return (
              <div key={dept.id} className="relative group">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeptForEmployees(dept);
                    setShowDeptEmployeesModal(true);
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600 transition flex flex-col justify-between p-6 space-y-6 text-left w-full cursor-pointer group"
                >
                  <div className="space-y-3 w-full">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800 rounded-lg flex items-center justify-center text-blue-600 shadow-sm group-hover:bg-blue-600 group-hover:text-white transition shrink-0">
                        <Building size={20} />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition truncate">{dept.name}</h2>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded font-bold border border-slate-200 dark:border-slate-700 uppercase tracking-wide">
                            ID: #00{dept.id}
                          </span>
                          {dept.parent && (
                            <span className="text-[10px] bg-blue-50 dark:bg-blue-950/30 text-blue-600 px-2 py-0.5 rounded font-bold border border-blue-100 dark:border-blue-800">
                              Sub of: {dept.parent.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed font-medium line-clamp-2">
                      {dept.description || 'No description provided.'}
                    </p>
                    {dept.subDepartments && dept.subDepartments.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 w-full">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sub-departments</p>
                        <div className="flex flex-wrap gap-1.5">
                          {dept.subDepartments.slice(0, 4).map((sub, idx) => (
                            <span
                              key={idx}
                              className="inline-block text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-800 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full"
                            >
                              {sub.name}
                            </span>
                          ))}
                          {dept.subDepartments.length > 4 && (
                            <span className="text-[11px] font-semibold text-slate-400 px-1">+{dept.subDepartments.length - 4} more</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="w-full flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-bold border-t border-slate-100 dark:border-slate-800 pt-4">
                    <span className="flex items-center gap-1.5 group-hover:text-blue-600 transition">
                      <Users size={14} className="text-slate-400 group-hover:text-blue-500 transition" />
                      Assigned Employees
                    </span>
                    <span className="bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 px-2.5 py-0.5 border border-blue-100 dark:border-blue-800 rounded-full font-extrabold group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 transition">
                      {deptEmployees.length}
                    </span>
                  </div>
                </button>

                {/* Super Admin Edit/Delete buttons overlay */}
                {isSuperAdmin && (
                  <div className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                    <button
                      onClick={(e) => openEditModal(dept, e)}
                      className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:text-blue-600 hover:border-blue-300 transition shadow-sm cursor-pointer"
                      title="Edit Department"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setDeleteError(''); setConfirmDeleteDept(dept); }}
                      className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:text-rose-600 hover:border-rose-300 transition shadow-sm cursor-pointer"
                      title="Delete Department"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Department Modal */}
      {showCreateEditModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building size={18} className="text-blue-600" />
                {editingDept ? 'Edit Department' : 'Create New Department'}
              </h2>
              <button
                onClick={() => setShowCreateEditModal(false)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveDept} className="p-5 space-y-4">
              {deptFormError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm font-medium flex items-start gap-2">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  {deptFormError}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Department Name *</label>
                <input
                  type="text"
                  required
                  value={deptFormName}
                  onChange={(e) => setDeptFormName(e.target.value)}
                  placeholder="e.g. Research & Development"
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Description</label>
                <textarea
                  rows={3}
                  value={deptFormDescription}
                  onChange={(e) => setDeptFormDescription(e.target.value)}
                  placeholder="Brief description of what this department handles..."
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Parent Department (optional)</label>
                <select
                  value={deptFormParentId}
                  onChange={(e) => setDeptFormParentId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="">None (Top-level Department)</option>
                  {departments
                    .filter(d => !editingDept || d.id !== editingDept.id)
                    .map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateEditModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deptFormLoading}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-sm font-semibold transition shadow-md shadow-blue-600/10 cursor-pointer"
                >
                  {deptFormLoading ? 'Saving...' : editingDept ? 'Update Department' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteDept && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-rose-100 dark:bg-rose-900/30 rounded-full flex items-center justify-center shrink-0">
                <Trash2 size={18} className="text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100">Delete Department</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Are you sure you want to delete <strong>"{confirmDeleteDept.name}"</strong>?
                </p>
              </div>
            </div>
            {deleteError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 rounded-lg text-sm font-medium flex items-start gap-2">
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
                {deleteError}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDeleteDept(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteDept}
                disabled={deleteLoading}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                {deleteLoading ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Department Employees Modal */}
      {showDeptEmployeesModal && selectedDeptForEmployees && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in text-slate-800 dark:text-slate-100">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800 rounded-lg flex items-center justify-center text-blue-600">
                  <Building size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 text-left">
                    {selectedDeptForEmployees.name} Department
                  </h2>
                  <p className="text-xs text-slate-400 font-semibold text-left">
                    Directory of members assigned to this department
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDeptEmployeesModal(false)}
                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs font-medium text-slate-500 leading-relaxed text-left bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 p-3.5 rounded-xl">
                {selectedDeptForEmployees.description || 'No description provided.'}
              </p>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider text-left">Department Members ({getEmployeesInDept(selectedDeptForEmployees.id).length})</h3>

                {getEmployeesInDept(selectedDeptForEmployees.id).length === 0 ? (
                  <div className="flex items-center justify-center gap-1.5 p-6 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-xl text-xs text-slate-400 font-semibold">
                    <ShieldAlert size={16} />
                    No employees assigned to this department.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {getEmployeesInDept(selectedDeptForEmployees.id).map(emp => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => { handleOpenWorkProfile(emp); }}
                        className="w-full flex items-center justify-between bg-white dark:bg-slate-800 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 border border-slate-200 dark:border-slate-700 hover:border-blue-200 rounded-xl p-4 transition text-left cursor-pointer group shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-blue-50 dark:bg-blue-950/40 group-hover:bg-blue-100 text-blue-700 font-extrabold text-xs flex items-center justify-center rounded-full transition">
                            {emp.firstName?.[0] || 'E'}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 transition block">
                              {emp.firstName} {emp.lastName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium block">
                              {emp.email}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-300 group-hover:bg-blue-50 group-hover:border-blue-100 group-hover:text-blue-700 transition">
                          {emp.designation?.name || 'Staff'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => setShowDeptEmployeesModal(false)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                Close List
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Employee Work Profile Modal */}
      {showWorkProfileModal && selectedEmployeeForView && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in text-slate-800 dark:text-slate-100">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-blue-600 text-white rounded-full flex items-center justify-center font-extrabold text-lg shadow-md shadow-blue-600/10 shrink-0">
                  {selectedEmployeeForView.firstName?.[0] || 'E'}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 text-left">
                    {selectedEmployeeForView.firstName} {selectedEmployeeForView.lastName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5 text-left">
                    {selectedEmployeeForView.designation?.name || 'Staff'} • {selectedEmployeeForView.department?.name || 'Unassigned Department'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWorkProfileModal(false)}
                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X size={22} />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Pane */}
              <div className="lg:col-span-1 space-y-4">
                <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5 shadow-sm text-left">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Employee Information</h3>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">Username</p><p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedEmployeeForView.user?.username || 'N/A'}</p></div>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">Email Address</p><p className="text-sm font-semibold text-slate-800 dark:text-slate-200 break-all">{selectedEmployeeForView.email}</p></div>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">Phone Number</p><p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedEmployeeForView.phone || 'N/A'}</p></div>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">Reporting Manager</p><p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedEmployeeForView.manager ? `${selectedEmployeeForView.manager.username}` : 'Unassigned'}</p></div>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">System Role</p><span className="inline-block text-[11px] font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800 rounded px-2 py-0.5 mt-0.5">{selectedEmployeeForView.user?.roleName === 'SUPER_ADMIN' ? 'Super Admin' : (selectedEmployeeForView.user?.roleName || 'EMPLOYEE')}</span></div>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">Date of Joining</p><p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedEmployeeForView.joinDate ? new Date(selectedEmployeeForView.joinDate).toLocaleDateString() : 'N/A'}</p></div>
                  <div className="space-y-1"><p className="text-[10px] font-bold text-slate-500 uppercase">Status</p><div className="mt-1">{getStatusBadge(selectedEmployeeForView.status)}</div></div>
                  {(user?.roleName === 'SUPER_ADMIN' || user?.roleName === 'ADMIN') && (
                    <div className="pt-2">
                      <button
                        onClick={() => handleToggleEmployeeStatus(selectedEmployeeForView)}
                        className={`w-full py-2 px-3 border rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${selectedEmployeeForView.status === 'Active' ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100' : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'}`}
                      >
                        <Power size={13} />
                        <span>{selectedEmployeeForView.status === 'Active' ? 'Deactivate Employee' : 'Activate Employee'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Pane */}
              <div className="lg:col-span-2 space-y-6">
                {/* Tabs */}
                <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
                  {(['work', 'attendance', 'leaves', 'dsr'] as const).map(tab => (
                    <button key={tab} type="button" onClick={() => setActiveModalTab(tab)}
                      className={`pb-2.5 px-3 sm:px-4 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${activeModalTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>
                      {tab === 'work' ? 'Work & Tasks' : tab === 'attendance' ? 'Attendance' : tab === 'leaves' ? 'Leaves History' : 'DSR Reports'}
                    </button>
                  ))}
                </div>

                {/* Date Filter */}
                <div className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-sm text-left flex-wrap">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} className="text-slate-400" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Filter by date:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="date" value={detailsDateFilter} onChange={(e) => setDetailsDateFilter(e.target.value)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-500 text-black dark:text-white" />
                    {detailsDateFilter && (
                      <button onClick={() => setDetailsDateFilter('')}
                        className="px-2 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded text-[10px] font-extrabold transition cursor-pointer">
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {isLoadingWorkProfile ? (
                  <div className="space-y-4 animate-pulse py-8">
                    <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/3"></div>
                    <div className="h-20 bg-slate-200 dark:bg-slate-800 rounded w-full"></div>
                  </div>
                ) : activeModalTab === 'work' ? (
                  <>
                    <div className="space-y-3 text-left">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Briefcase size={16} className="text-blue-600" />Assigned Projects ({employeeProjects.length})
                      </h3>
                      {employeeProjects.length === 0 ? (
                        <p className="text-xs font-semibold text-slate-500 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-lg p-4 text-center">No active projects assigned.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {employeeProjects.map(proj => (
                            <div key={proj.id} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 shadow-sm">
                              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm line-clamp-1 mb-1">{proj.name}</h4>
                              <p className="text-[11px] text-slate-500 line-clamp-2 mb-3">{proj.description || 'No description.'}</p>
                              <div>
                                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1"><span>Progress</span><span>{proj.progress}%</span></div>
                                <div className="h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden"><div className="h-full bg-blue-600 rounded-full" style={{ width: `${proj.progress}%` }} /></div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-3 pt-2 text-left">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <CheckCircle2 size={16} className="text-blue-600" />Assigned Tasks ({(detailsDateFilter ? employeeTasks.filter(t => t.dueDate && new Date(t.dueDate).toISOString().split('T')[0] === detailsDateFilter) : employeeTasks).length})
                      </h3>
                      {(detailsDateFilter ? employeeTasks.filter(t => t.dueDate && new Date(t.dueDate).toISOString().split('T')[0] === detailsDateFilter) : employeeTasks).length === 0 ? (
                        <p className="text-xs font-semibold text-slate-500 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-lg p-4 text-center">No tasks found.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {(detailsDateFilter ? employeeTasks.filter(t => t.dueDate && new Date(t.dueDate).toISOString().split('T')[0] === detailsDateFilter) : employeeTasks).map(tsk => (
                            <div key={tsk.id} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-center justify-between shadow-sm">
                              <div><h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm">{tsk.title}</h4><div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 mt-0.5"><span>Est: {tsk.estimatedHours || 0}h</span><span>•</span><span>Due: {tsk.dueDate ? new Date(tsk.dueDate).toLocaleDateString() : 'N/A'}</span></div></div>
                              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded border ${tsk.status === 'Completed' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : tsk.status === 'InProgress' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>{tsk.status}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : activeModalTab === 'attendance' ? (
                  <div className="space-y-3 text-left">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                      <Calendar size={16} className="text-blue-600" />Attendance Logs
                    </h3>
                    {(detailsDateFilter ? employeeAttendance.filter(l => new Date(l.date).toISOString().split('T')[0] === detailsDateFilter) : employeeAttendance).length === 0 ? (
                      <p className="text-xs font-semibold text-slate-500 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-lg p-4 text-center">No attendance records found.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm max-h-[350px]">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead><tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-extrabold text-slate-500 uppercase tracking-wider sticky top-0 z-10"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Check In</th><th className="px-4 py-3">Check Out</th><th className="px-4 py-3">Hours</th><th className="px-4 py-3">Status</th></tr></thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                            {(detailsDateFilter ? employeeAttendance.filter(l => new Date(l.date).toISOString().split('T')[0] === detailsDateFilter) : employeeAttendance).map(log => (
                              <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                                <td className="px-4 py-3 font-semibold">{new Date(log.date).toLocaleDateString()}</td>
                                <td className="px-4 py-3">{log.checkInTime || '-'}</td>
                                <td className="px-4 py-3">{log.checkOutTime || '-'}</td>
                                <td className="px-4 py-3">{log.workingHours ? `${log.workingHours}h` : '-'}</td>
                                <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded font-bold text-[10px] ${log.status === 'Present' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>{log.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : activeModalTab === 'leaves' ? (
                  <div className="space-y-3 text-left">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                      <Calendar size={16} className="text-blue-600" />Leave Applications
                    </h3>
                    {(detailsDateFilter ? employeeLeaves.filter(l => { const d = new Date(detailsDateFilter); return d >= new Date(l.startDate) && d <= new Date(l.endDate); }) : employeeLeaves).length === 0 ? (
                      <p className="text-xs font-semibold text-slate-500 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-lg p-4 text-center">No leave records found.</p>
                    ) : (
                      <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                        {(detailsDateFilter ? employeeLeaves.filter(l => { const d = new Date(detailsDateFilter); return d >= new Date(l.startDate) && d <= new Date(l.endDate); }) : employeeLeaves).map(leave => (
                          <div key={leave.id} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 shadow-sm flex items-center justify-between">
                            <div><div className="flex items-center gap-2 mb-1"><span className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 border border-slate-200 dark:border-slate-600 rounded font-bold text-[10px]">{leave.leaveType}</span><span className="text-xs font-bold text-slate-800 dark:text-slate-200">{new Date(leave.startDate).toLocaleDateString()} - {new Date(leave.endDate).toLocaleDateString()}</span></div><p className="text-xs text-slate-500 font-medium">Reason: {leave.reason || 'N/A'}</p></div>
                            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded border shrink-0 ${leave.status === 'Approved' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : leave.status === 'Rejected' ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>{leave.status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 text-left">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                      <FileText size={16} className="text-blue-600" />Daily Status Reports
                    </h3>
                    {(detailsDateFilter ? employeeDSRs.filter(d => new Date(d.date).toISOString().split('T')[0] === detailsDateFilter) : employeeDSRs).length === 0 ? (
                      <p className="text-xs font-semibold text-slate-500 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-lg p-4 text-center">No DSR records found.</p>
                    ) : (
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                        {(detailsDateFilter ? employeeDSRs.filter(d => new Date(d.date).toISOString().split('T')[0] === detailsDateFilter) : employeeDSRs).map(dsr => (
                          <div key={dsr.id} className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2">
                            <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
                              <div><span className="text-xs font-bold text-slate-900 dark:text-slate-100">{new Date(dsr.date).toLocaleDateString()}</span><span className="text-[10px] font-bold text-slate-400 block mt-0.5">Project: {dsr.project?.name || 'Unassigned'}</span></div>
                              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded border shrink-0 ${dsr.status === 'Approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : dsr.status === 'Submitted' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>{dsr.status}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
                              <div><span className="text-[10px] text-slate-400 font-bold block uppercase">Work Description</span><p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-300 font-normal">{dsr.workDescription || 'N/A'}</p></div>
                              <div><span className="text-[10px] text-slate-400 font-bold block uppercase">Tomorrow's Plan</span><p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-300 font-normal">{dsr.tomorrowsPlan || 'N/A'}</p></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <button type="button" onClick={() => setShowWorkProfileModal(false)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold transition cursor-pointer">
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
