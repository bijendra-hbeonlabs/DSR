'use client';

import { useAuth } from '@/lib/auth-context';
import { useEffect, useState, useCallback } from 'react';
import { employeesAPI, departmentsAPI, usersAPI } from '@/lib/api-client';
import { Employee, Department } from '@/lib/types';
import {
  Search, UserPlus, Mail, Phone, Calendar, BadgeAlert, Award, Briefcase,
  X, User, Eye, CheckCircle2, FileText, Power, Pencil, Trash2, AlertCircle,
  ShieldCheck, Building2,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Designation { id: number; name: string; departmentId?: number; }

const ROLES = [
  { id: 1, name: 'SUPER_ADMIN', label: 'Super Admin' },
  { id: 2, name: 'ADMIN',       label: 'Admin' },
  { id: 3, name: 'MANAGER',     label: 'Manager' },
  { id: 4, name: 'EMPLOYEE',    label: 'Employee' },
  { id: 5, name: 'HR',          label: 'HR' },
];

// ─── Status badge helper ───────────────────────────────────────────────────────
const StatusBadge = ({ status }: { status: string }) => {
  const map: Record<string, string> = {
    Active:   'bg-emerald-50 text-emerald-700 border-emerald-200',
    OnLeave:  'bg-amber-50   text-amber-700   border-amber-200',
    Inactive: 'bg-rose-50    text-rose-700    border-rose-200',
  };
  const label: Record<string, string> = { Active: 'Active', OnLeave: 'On Leave', Inactive: 'Inactive' };
  return (
    <span className={`px-2.5 py-0.5 text-xs font-semibold border rounded-full ${map[status] ?? 'bg-slate-50 text-slate-600 border-slate-200'}`}>
      {label[status] ?? status}
    </span>
  );
};

// ─── Role badge helper ─────────────────────────────────────────────────────────
const RoleBadge = ({ name }: { name?: string }) => {
  const map: Record<string, string> = {
    SUPER_ADMIN: 'bg-purple-50 text-purple-700 border-purple-200',
    ADMIN:       'bg-rose-50   text-rose-700   border-rose-200',
    MANAGER:     'bg-blue-50   text-blue-700   border-blue-200',
    HR:          'bg-teal-50   text-teal-700   border-teal-200',
    EMPLOYEE:    'bg-slate-50  text-slate-700  border-slate-200',
  };
  const label = ROLES.find(r => r.name === name)?.label ?? name ?? 'Employee';
  return (
    <span className={`px-2 py-0.5 text-[10px] font-bold border rounded tracking-wider ${map[name ?? ''] ?? 'bg-slate-50 text-slate-600 border-slate-200'}`}>
      {label}
    </span>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
//  Main Component
// ─────────────────────────────────────────────────────────────────────────────
export default function EmployeesPage() {
  const { token, user } = useAuth();

  const [employees,    setEmployees]    = useState<Employee[]>([]);
  const [departments,  setDepartments]  = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [search,       setSearch]       = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deptFilter,   setDeptFilter]   = useState('All');
  const [isLoading,    setIsLoading]    = useState(true);

  // ── Add modal ──────────────────────────────────────────────
  const [showAddModal,  setShowAddModal]  = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedEmp,   setSelectedEmp]  = useState<Employee | null>(null);

  const [formError,   setFormError]   = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ── Add form fields ────────────────────────────────────────
  const [fUsername,      setFUsername]      = useState('');
  const [fEmail,         setFEmail]         = useState('');
  const [fPassword,      setFPassword]      = useState('');
  const [fFirstName,     setFFirstName]     = useState('');
  const [fLastName,      setFLastName]      = useState('');
  const [fPhone,         setFPhone]         = useState('');
  const [fRoleId,        setFRoleId]        = useState(4);
  const [fDeptId,        setFDeptId]        = useState<number | ''>('');
  const [fDesigId,       setFDesigId]       = useState<number | ''>('');
  const [fManagerId,     setFManagerId]     = useState<number | ''>('');
  const [fJoinDate,      setFJoinDate]      = useState('');
  const [fStatus,        setFStatus]        = useState<'Active'|'Inactive'|'OnLeave'>('Active');

  // ── Edit form fields ───────────────────────────────────────
  const [eFirstName,     setEFirstName]     = useState('');
  const [eLastName,      setELastName]      = useState('');
  const [ePhone,         setEPhone]         = useState('');
  const [eDeptId,        setEDeptId]        = useState<number | ''>('');
  const [eDesigId,       setEDesigId]       = useState<number | ''>('');
  const [eManagerId,     setEManagerId]     = useState<number | ''>('');
  const [eStatus,        setEStatus]        = useState<'Active'|'Inactive'|'OnLeave'>('Active');
  const [eRoleId,        setERoleId]        = useState<number>(4);

  // ── View-work-profile tab ──────────────────────────────────
  const [activeTab, setActiveTab] = useState<'info' | 'work'>('info');

  const isAdmin = user?.roleName === 'SUPER_ADMIN' || user?.roleName === 'ADMIN';
  const isManager = user?.roleName === 'MANAGER';

  // ── Fetch helpers ──────────────────────────────────────────
  const fetchDepartments = useCallback(async () => {
    if (!token) return;
    try {
      const data = await departmentsAPI.getAll(token);
      const list: Department[] = Array.isArray(data) ? data : data.data || [];
      setDepartments(list);
      // Flatten all designations from nested departments
      const allDesigs: Designation[] = [];
      list.forEach(d => {
        if ((d as any).designations) {
          (d as any).designations.forEach((des: Designation) => {
            allDesigs.push({ ...des, departmentId: d.id });
          });
        }
      });
      setDesignations(allDesigs);
    } catch (e) {
      console.warn('Failed to fetch departments', e);
    }
  }, [token]);

  const fetchEmployees = useCallback(async () => {
    if (!token) return;
    try {
      const response = await employeesAPI.getAll({}, token);
      const data: Employee[] = Array.isArray(response) ? response : response.data || response.employees || [];
      setEmployees(data);
    } catch (error) {
      console.warn('Failed to fetch employees:', error);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchDepartments();
    fetchEmployees();
  }, [fetchDepartments, fetchEmployees]);

  // Auto-set first matching designation when dept changes in Add form
  useEffect(() => {
    if (fDeptId !== '') {
      const first = designations.find(d => d.departmentId === fDeptId);
      setFDesigId(first?.id ?? '');
    }
  }, [fDeptId, designations]);

  // Auto-set first matching designation when dept changes in Edit form
  useEffect(() => {
    if (eDeptId !== '') {
      const first = designations.find(d => d.departmentId === eDeptId);
      if (first) setEDesigId(first.id);
    }
  }, [eDeptId, designations]);

  // ── Managers list: employees whose linked user has a manager-capable role ──
  const managersList = employees.filter(emp => {
    const roleId = emp.user?.roleId;
    return roleId === 1 || roleId === 2 || roleId === 3; // SUPER_ADMIN, ADMIN, MANAGER
  });

  // ── Filtered list ───────────────────────────────────────────
  const filteredEmployees = employees.filter(emp => {
    const q  = search.toLowerCase();
    const name = `${emp.firstName} ${emp.lastName}`.toLowerCase();
    const matchQ = !q || name.includes(q) || emp.email.toLowerCase().includes(q)
      || (emp.department?.name ?? '').toLowerCase().includes(q)
      || (emp.designation?.name ?? '').toLowerCase().includes(q);
    const matchS = statusFilter === 'All' || emp.status === statusFilter;
    const matchD = deptFilter   === 'All' || String(emp.departmentId) === deptFilter;
    return matchQ && matchS && matchD;
  });

  // ── Reset add form ─────────────────────────────────────────
  const resetAddForm = () => {
    setFUsername(''); setFEmail(''); setFPassword('');
    setFFirstName(''); setFLastName(''); setFPhone('');
    setFRoleId(4); setFDeptId(''); setFDesigId('');
    setFManagerId(''); setFJoinDate(''); setFStatus('Active');
    setFormError(''); setFormSuccess('');
  };

  // ── Add Employee ───────────────────────────────────────────
  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(''); setFormSuccess(''); setIsSubmitting(true);

    if (!fUsername || !fEmail || !fPassword || !fFirstName || !fLastName) {
      setFormError('Please fill in all required fields');
      setIsSubmitting(false);
      return;
    }

    try {
      // Single call to /api/employees — backend creates User + Employee atomically
      await employeesAPI.create({
        username:      fUsername,
        email:         fEmail,
        password:      fPassword,
        roleId:        fRoleId,
        firstName:     fFirstName,
        lastName:      fLastName,
        phone:         fPhone     || undefined,
        departmentId:  fDeptId    || undefined,
        designationId: fDesigId   || undefined,
        managerId:     fManagerId || undefined,
        joinDate:      fJoinDate  || undefined,
        status:        fStatus,
        active:        fStatus !== 'Inactive',
      }, token || undefined);

      setFormSuccess('Employee created successfully!');
      await fetchEmployees();
      setTimeout(() => { setShowAddModal(false); resetAddForm(); }, 1500);
    } catch (err: any) {
      setFormError(err.message || 'Failed to create employee');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Open edit modal ────────────────────────────────────────
  const openEditModal = (emp: Employee) => {
    setSelectedEmp(emp);
    setEFirstName(emp.firstName);
    setELastName(emp.lastName);
    setEPhone(emp.phone || '');
    setEDeptId(emp.departmentId ?? '');
    setEDesigId(emp.designationId ?? '');
    setEManagerId(emp.managerId ?? '');
    setEStatus(emp.status);
    setERoleId(emp.user?.roleId ?? 4);
    setFormError(''); setFormSuccess('');
    setShowEditModal(true);
  };

  // ── Save edit ──────────────────────────────────────────────
  const handleEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp) return;
    setFormError(''); setFormSuccess(''); setIsSubmitting(true);

    try {
      await employeesAPI.update(selectedEmp.id, {
        firstName:     eFirstName,
        lastName:      eLastName,
        phone:         ePhone     || null,
        departmentId:  eDeptId    || null,
        designationId: eDesigId   || null,
        managerId:     eManagerId || null,
        status:        eStatus,
        roleId:        isAdmin ? eRoleId : undefined,
      }, token || undefined);

      setFormSuccess('Employee updated successfully!');
      await fetchEmployees();
      setTimeout(() => { setShowEditModal(false); setSelectedEmp(null); setFormSuccess(''); }, 1500);
    } catch (err: any) {
      setFormError(err.message || 'Failed to update employee');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Toggle status ──────────────────────────────────────────
  const handleToggleStatus = async (emp: Employee) => {
    if (!token) return;
    const newStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await employeesAPI.update(emp.id, { status: newStatus }, token);
      setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, status: newStatus } : e));
      if (selectedEmp?.id === emp.id) {
        setSelectedEmp(prev => prev ? { ...prev, status: newStatus } : null);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update status');
    }
  };

  // ── Delete employee ────────────────────────────────────────
  const handleDeleteEmployee = async (emp: Employee) => {
    if (!confirm(`Delete ${emp.firstName} ${emp.lastName}? This will also delete their user account.`)) return;
    try {
      await employeesAPI.delete(emp.id, token || undefined);
      setEmployees(prev => prev.filter(e => e.id !== emp.id));
    } catch (err: any) {
      alert(err.message || 'Failed to delete employee');
    }
  };

  // ─────────────────────────────────────────────────────────────
  //  RENDER
  // ─────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 bg-slate-50 min-h-screen p-6 relative">

      {/* ── Header ───────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 size={28} className="text-blue-600" /> Employees
          </h1>
          <p className="text-slate-500 mt-1 text-sm">
            Manage your employee directory — every employee has a linked user account
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => { resetAddForm(); setShowAddModal(true); }}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition text-sm font-semibold shadow-md shadow-blue-600/20 cursor-pointer"
          >
            <UserPlus size={17} /> Add Employee
          </button>
        )}
      </div>

      {/* ── Filters ──────────────────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-2.5 text-slate-400" size={15} />
          <input
            type="text"
            placeholder="Search by name, email, department…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 w-full sm:w-auto"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="OnLeave">On Leave</option>
          </select>
          <select
            value={deptFilter}
            onChange={e => setDeptFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 w-full sm:w-auto"
          >
            <option value="All">All Departments</option>
            {departments.map(d => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
          </select>
        </div>
      </div>

      {/* ── Employee Table ────────────────────────────────────── */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
          ))}
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-16 text-center shadow-sm">
          <BadgeAlert size={48} className="text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-700">No employees found</h3>
          <p className="text-sm text-slate-400 mt-1">Try adjusting your filters.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-4">Employee</th>
                  <th className="px-6 py-4">Contact</th>
                  <th className="px-6 py-4">Department / Designation</th>
                  <th className="px-6 py-4">Role</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Joined</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map(emp => {
                  const roleName = emp.user?.role?.name ?? (ROLES.find(r => r.id === emp.user?.roleId)?.name);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/60 transition">
                      {/* Name */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-indigo-600 text-white rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 shadow-sm">
                            {emp.firstName?.[0]?.toUpperCase() || 'E'}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-800 text-sm">
                              {emp.firstName} {emp.lastName}
                            </div>
                            <div className="text-xs text-slate-400">
                              @{emp.user?.username ?? `#${emp.id}`}
                            </div>
                          </div>
                        </div>
                      </td>
                      {/* Contact */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="space-y-0.5 text-sm text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <Mail size={13} className="text-slate-400" />
                            <span className="text-xs">{emp.email}</span>
                          </div>
                          {emp.phone && (
                            <div className="flex items-center gap-1.5">
                              <Phone size={13} className="text-slate-400" />
                              <span className="text-xs">{emp.phone}</span>
                            </div>
                          )}
                        </div>
                      </td>
                      {/* Dept / Desig */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-sm text-slate-700">
                            <Briefcase size={13} className="text-slate-400" />
                            <span className="text-xs font-medium">{emp.department?.name ?? 'Unassigned'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-500">
                            <Award size={13} className="text-slate-300" />
                            <span className="text-xs">{emp.designation?.name ?? '—'}</span>
                          </div>
                        </div>
                      </td>
                      {/* Role */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <RoleBadge name={roleName} />
                      </td>
                      {/* Status */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <StatusBadge status={emp.status} />
                      </td>
                      {/* Joined */}
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-500">
                        <div className="flex items-center gap-1.5">
                          <Calendar size={13} className="text-slate-400" />
                          {emp.joinDate ? new Date(emp.joinDate).toLocaleDateString() : 'N/A'}
                        </div>
                      </td>
                      {/* Actions */}
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View Profile */}
                          {(isAdmin || isManager || emp.userId === user?.id) && (
                            <button
                              onClick={() => { setSelectedEmp(emp); setActiveTab('info'); setShowViewModal(true); }}
                              className="p-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-600 rounded-lg transition cursor-pointer"
                              title="View Profile"
                            >
                              <Eye size={14} />
                            </button>
                          )}
                          {/* Edit */}
                          {isAdmin && (
                            <button
                              onClick={() => openEditModal(emp)}
                              className="p-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 rounded-lg transition cursor-pointer"
                              title="Edit Employee"
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                          {/* Toggle status */}
                          {isAdmin && (
                            <button
                              onClick={() => handleToggleStatus(emp)}
                              className={`p-1.5 border rounded-lg transition cursor-pointer ${
                                emp.status === 'Active'
                                  ? 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                              }`}
                              title={emp.status === 'Active' ? 'Deactivate' : 'Activate'}
                            >
                              <Power size={14} />
                            </button>
                          )}
                          {/* Delete */}
                          {isAdmin && emp.userId !== user?.id && (
                            <button
                              onClick={() => handleDeleteEmployee(emp)}
                              className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-500 border border-transparent rounded-lg transition cursor-pointer"
                              title="Delete Employee"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-6 py-3 border-t border-slate-100 text-xs text-slate-400 font-medium">
            Showing {filteredEmployees.length} of {employees.length} employees
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          ADD EMPLOYEE MODAL
      ══════════════════════════════════════════════════════════ */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-t-2xl">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <UserPlus size={20} /> Add New Employee
              </h2>
              <button onClick={() => setShowAddModal(false)} className="p-1 hover:bg-white/20 rounded-lg text-white/80 hover:text-white transition cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="p-6 space-y-6">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle size={15} /> {formError}
                </div>
              )}
              {formSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm flex items-center gap-2">
                  <CheckCircle2 size={15} /> {formSuccess}
                </div>
              )}

              {/* Account Credentials */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest border-b border-slate-100 pb-2">
                  Account Credentials
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Username *</label>
                    <input required type="text" value={fUsername} onChange={e => setFUsername(e.target.value)}
                      placeholder="bijendra" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Email *</label>
                    <input required type="email" value={fEmail} onChange={e => setFEmail(e.target.value)}
                      placeholder="bijendra@hbeonlabs.com" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Password *</label>
                    <input required type="password" value={fPassword} onChange={e => setFPassword(e.target.value)}
                      placeholder="••••••••" className="input-field" />
                  </div>
                </div>
              </section>

              {/* Personal Details */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest border-b border-slate-100 pb-2">
                  Personal Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">First Name *</label>
                    <input required type="text" value={fFirstName} onChange={e => setFFirstName(e.target.value)}
                      placeholder="Bijendra" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Last Name *</label>
                    <input required type="text" value={fLastName} onChange={e => setFLastName(e.target.value)}
                      placeholder="Kumar" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Phone</label>
                    <input type="text" value={fPhone} onChange={e => setFPhone(e.target.value)}
                      placeholder="+91-9999999999" className="input-field" />
                  </div>
                </div>
              </section>

              {/* Role & Assignment */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest border-b border-slate-100 pb-2">
                  Role &amp; Assignment
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">System Role</label>
                    <select value={fRoleId} onChange={e => setFRoleId(Number(e.target.value))} className="input-field">
                      {ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Department</label>
                    <select value={fDeptId} onChange={e => setFDeptId(e.target.value ? Number(e.target.value) : '')} className="input-field">
                      <option value="">-- Select --</option>
                      {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Designation</label>
                    <select value={fDesigId} onChange={e => setFDesigId(e.target.value ? Number(e.target.value) : '')} className="input-field">
                      <option value="">-- Select --</option>
                      {(fDeptId !== '' ? designations.filter(d => d.departmentId === fDeptId) : designations).map(d =>
                        <option key={d.id} value={d.id}>{d.name}</option>
                      )}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Join Date</label>
                    <input type="date" value={fJoinDate} onChange={e => setFJoinDate(e.target.value)} className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Status</label>
                    <select value={fStatus} onChange={e => setFStatus(e.target.value as any)} className="input-field">
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="OnLeave">On Leave</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Reporting Manager</label>
                    <select value={fManagerId} onChange={e => setFManagerId(e.target.value ? Number(e.target.value) : '')} className="input-field">
                      <option value="">None</option>
                      {managersList.map(m => (
                        <option key={m.id} value={m.userId}>
                          {m.firstName} {m.lastName} ({m.user?.username})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Buttons */}
              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowAddModal(false)} disabled={isSubmitting}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold transition cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition shadow-md cursor-pointer flex items-center gap-2">
                  {isSubmitting ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <UserPlus size={15} />}
                  {isSubmitting ? 'Creating…' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          EDIT EMPLOYEE MODAL
      ══════════════════════════════════════════════════════════ */}
      {showEditModal && selectedEmp && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-indigo-600 to-violet-600 rounded-t-2xl">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Pencil size={18} /> Edit Employee: {selectedEmp.firstName} {selectedEmp.lastName}
              </h2>
              <button onClick={() => setShowEditModal(false)} className="p-1 hover:bg-white/20 rounded-lg text-white/80 hover:text-white transition cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditEmployee} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle size={15} /> {formError}
                </div>
              )}
              {formSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm flex items-center gap-2">
                  <CheckCircle2 size={15} /> {formSuccess}
                </div>
              )}

              {/* Personal */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">First Name</label>
                  <input type="text" value={eFirstName} onChange={e => setEFirstName(e.target.value)} className="input-field" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Last Name</label>
                  <input type="text" value={eLastName} onChange={e => setELastName(e.target.value)} className="input-field" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Phone</label>
                <input type="text" value={ePhone} onChange={e => setEPhone(e.target.value)} className="input-field" placeholder="+91-9999999999" />
              </div>

              {/* Assignment */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Department</label>
                  <select value={eDeptId} onChange={e => setEDeptId(e.target.value ? Number(e.target.value) : '')} className="input-field">
                    <option value="">-- Select --</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Designation</label>
                  <select value={eDesigId} onChange={e => setEDesigId(e.target.value ? Number(e.target.value) : '')} className="input-field">
                    <option value="">-- Select --</option>
                    {(eDeptId !== '' ? designations.filter(d => d.departmentId === eDeptId) : designations).map(d =>
                      <option key={d.id} value={d.id}>{d.name}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Status</label>
                  <select value={eStatus} onChange={e => setEStatus(e.target.value as any)} className="input-field">
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="OnLeave">On Leave</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Reporting Manager</label>
                  <select value={eManagerId} onChange={e => setEManagerId(e.target.value ? Number(e.target.value) : '')} className="input-field">
                    <option value="">None</option>
                    {managersList.filter(m => m.id !== selectedEmp.id).map(m => (
                      <option key={m.id} value={m.userId}>
                        {m.firstName} {m.lastName} ({m.user?.username})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Role — admin only */}
              {isAdmin && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 flex items-center gap-1">
                    <ShieldCheck size={12} className="text-indigo-500" /> System Role
                  </label>
                  <select value={eRoleId} onChange={e => setERoleId(Number(e.target.value))} className="input-field">
                    {ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowEditModal(false)} disabled={isSubmitting}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold transition cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold transition shadow-md cursor-pointer flex items-center gap-2">
                  {isSubmitting ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <CheckCircle2 size={15} />}
                  {isSubmitting ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          VIEW PROFILE MODAL
      ══════════════════════════════════════════════════════════ */}
      {showViewModal && selectedEmp && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-slate-700 to-slate-900 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-gradient-to-br from-blue-400 to-indigo-500 text-white rounded-full flex items-center justify-center font-extrabold text-lg">
                  {selectedEmp.firstName?.[0]?.toUpperCase()}
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">{selectedEmp.firstName} {selectedEmp.lastName}</h2>
                  <p className="text-xs text-slate-300">{selectedEmp.designation?.name ?? 'Staff'} · {selectedEmp.department?.name ?? '—'}</p>
                </div>
              </div>
              <button onClick={() => setShowViewModal(false)} className="p-1 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white transition cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Info grid */}
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'Username',    value: selectedEmp.user?.username ?? 'N/A' },
                  { label: 'Email',       value: selectedEmp.email },
                  { label: 'Phone',       value: selectedEmp.phone ?? 'N/A' },
                  { label: 'Joined',      value: selectedEmp.joinDate ? new Date(selectedEmp.joinDate).toLocaleDateString() : 'N/A' },
                  { label: 'Department',  value: selectedEmp.department?.name ?? 'Unassigned' },
                  { label: 'Designation', value: selectedEmp.designation?.name ?? 'N/A' },
                  { label: 'Manager',     value: selectedEmp.manager ? `${(selectedEmp.manager as any).username ?? selectedEmp.manager}` : 'Unassigned' },
                  { label: 'Employee ID', value: `#${selectedEmp.id}` },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-0.5">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">{label}</p>
                    <p className="text-sm font-semibold text-slate-800 break-all">{value}</p>
                  </div>
                ))}
              </div>

              {/* Status + Role row */}
              <div className="flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-xl p-4">
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Status</p>
                  <StatusBadge status={selectedEmp.status} />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">System Role</p>
                  <RoleBadge name={selectedEmp.user?.role?.name ?? (ROLES.find(r => r.id === selectedEmp.user?.roleId)?.name)} />
                </div>
              </div>

              {/* Actions for admin */}
              {isAdmin && (
                <div className="flex gap-3 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => { setShowViewModal(false); openEditModal(selectedEmp); }}
                    className="flex-1 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-lg text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Pencil size={14} /> Edit Profile
                  </button>
                  <button
                    onClick={() => handleToggleStatus(selectedEmp)}
                    className={`flex-1 py-2 border rounded-lg text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      selectedEmp.status === 'Active'
                        ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power size={14} />
                    {selectedEmp.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Inline CSS for shared input style ─────────────────── */}
      <style>{`
        .input-field {
          width: 100%;
          padding: 8px 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          font-size: 0.875rem;
          color: #1e293b;
          outline: none;
          transition: border-color 0.15s;
        }
        .input-field:focus { border-color: #3b82f6; }
      `}</style>
    </div>
  );
}
