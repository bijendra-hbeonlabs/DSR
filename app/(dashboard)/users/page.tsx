'use client';

import { useAuth } from '@/lib/auth-context';
import { useEffect, useState, useCallback } from 'react';
import { usersAPI, departmentsAPI } from '@/lib/api-client';
import {
  Search, UserPlus, Mail, ShieldAlert, X, Edit2, Trash2, Power,
  AlertCircle, CheckCircle2, Building2, User as UserIcon,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface UserItem {
  id: number;
  username: string;
  email: string;
  roleId: number;
  role?: { id: number; name: string };
  departmentId?: number | null;
  department?: { id: number; name: string } | null;
  active: boolean;
  createdAt: string;
  employee?: {
    id: number;
    firstName: string;
    lastName: string;
    phone?: string;
    status: string;
    joinDate?: string;
    department?: { id: number; name: string } | null;
    designation?: { id: number; name: string } | null;
  } | null;
}

interface Dept { id: number; name: string; designations?: { id: number; name: string }[]; }

const ROLES = [
  { id: 1, name: 'SUPER_ADMIN', label: 'Super Admin' },
  { id: 2, name: 'ADMIN',       label: 'Admin' },
  { id: 3, name: 'MANAGER',     label: 'Manager' },
  { id: 4, name: 'EMPLOYEE',    label: 'Employee' },
  { id: 5, name: 'HR',          label: 'HR' },
];

const roleBadgeClass: Record<string, string> = {
  SUPER_ADMIN: 'bg-purple-50 text-purple-700 border-purple-200',
  ADMIN:       'bg-rose-50   text-rose-700   border-rose-200',
  MANAGER:     'bg-blue-50   text-blue-700   border-blue-200',
  HR:          'bg-teal-50   text-teal-700   border-teal-200',
  EMPLOYEE:    'bg-slate-50  text-slate-600  border-slate-200',
};

// ─────────────────────────────────────────────────────────────────────────────
export default function UsersPage() {
  const { token, user } = useAuth();

  const [usersList,    setUsersList]    = useState<UserItem[]>([]);
  const [departments,  setDepartments]  = useState<Dept[]>([]);
  const [designations, setDesignations] = useState<{ id: number; name: string; departmentId?: number }[]>([]);
  const [searchQuery,  setSearchQuery]  = useState('');
  const [roleFilter,   setRoleFilter]   = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isLoading,    setIsLoading]    = useState(true);

  // Modals
  const [showAddModal,  setShowAddModal]  = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedUser,  setSelectedUser]  = useState<UserItem | null>(null);

  // Form fields — shared by add + edit
  const [fUsername,  setFUsername]  = useState('');
  const [fEmail,     setFEmail]     = useState('');
  const [fPassword,  setFPassword]  = useState('');
  const [fRoleId,    setFRoleId]    = useState(4);
  const [fDeptId,    setFDeptId]    = useState<number | ''>('');
  const [fDesigId,   setFDesigId]   = useState<number | ''>('');
  const [fFirstName, setFFirstName] = useState('');
  const [fLastName,  setFLastName]  = useState('');
  const [fPhone,     setFPhone]     = useState('');
  const [fActive,    setFActive]    = useState(true);

  const [formError,    setFormError]    = useState('');
  const [formSuccess,  setFormSuccess]  = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ── Fetch Departments ──────────────────────────────────────
  const fetchDepts = useCallback(async () => {
    if (!token) return;
    try {
      const data = await departmentsAPI.getAll(token);
      const list: Dept[] = Array.isArray(data) ? data : data.data || [];
      setDepartments(list);
      const allDesigs: { id: number; name: string; departmentId?: number }[] = [];
      list.forEach(d => {
        (d.designations ?? []).forEach(des => allDesigs.push({ ...des, departmentId: d.id }));
      });
      setDesignations(allDesigs);
    } catch (e) { console.warn('Failed to fetch departments', e); }
  }, [token]);

  // ── Fetch Users ────────────────────────────────────────────
  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    if (!token) { setIsLoading(false); return; }
    try {
      const data = await usersAPI.getAll(token);
      setUsersList(Array.isArray(data) ? data : data.data || []);
    } catch (e) { console.warn('[Users Fetch]', e); }
    finally { setIsLoading(false); }
  }, [token]);

  useEffect(() => {
    fetchDepts();
    fetchUsers();
  }, [fetchDepts, fetchUsers]);

  // ── Auto-sync designation when dept changes ────────────────
  useEffect(() => {
    if (fDeptId !== '') {
      const first = designations.find(d => d.departmentId === fDeptId);
      setFDesigId(first?.id ?? '');
    }
  }, [fDeptId, designations]);

  // ── Filtered list ───────────────────────────────────────────
  const filteredUsers = usersList.filter(u => {
    const q = searchQuery.toLowerCase();
    const emp = u.employee;
    const fullName = emp ? `${emp.firstName} ${emp.lastName}`.toLowerCase() : '';
    const matchQ = !q ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      fullName.includes(q);
    const roleName = u.role?.name ?? ROLES.find(r => r.id === u.roleId)?.name ?? '';
    const matchR = roleFilter === 'All' || roleName === roleFilter;
    const matchS = statusFilter === 'All' ||
      (statusFilter === 'Active' && u.active) ||
      (statusFilter === 'Inactive' && !u.active);
    return matchQ && matchR && matchS;
  });

  // ── Reset form ─────────────────────────────────────────────
  const resetForm = () => {
    setFUsername(''); setFEmail(''); setFPassword('');
    setFRoleId(4); setFDeptId(''); setFDesigId('');
    setFFirstName(''); setFLastName(''); setFPhone('');
    setFActive(true); setFormError(''); setFormSuccess('');
  };

  // ── Create User ─────────────────────────────────────────────
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(''); setFormSuccess(''); setIsSubmitting(true);
    if (!fUsername || !fEmail || !fPassword) {
      setFormError('Username, email, and password are required');
      setIsSubmitting(false);
      return;
    }
    try {
      await usersAPI.create({
        username:      fUsername,
        email:         fEmail,
        password:      fPassword,
        roleId:        fRoleId,
        departmentId:  fDeptId    || null,
        active:        fActive,
        // Employee profile fields
        firstName:     fFirstName || undefined,
        lastName:      fLastName  || undefined,
        phone:         fPhone     || undefined,
        designationId: fDesigId   || undefined,
      }, token || undefined);
      setFormSuccess('User account created successfully!');
      await fetchUsers();
      setTimeout(() => { setShowAddModal(false); resetForm(); }, 1500);
    } catch (err: any) {
      setFormError(err.message || 'Failed to create user');
    } finally { setIsSubmitting(false); }
  };

  // ── Open edit modal ─────────────────────────────────────────
  const openEdit = (u: UserItem) => {
    setSelectedUser(u);
    setFUsername(u.username);
    setFEmail(u.email);
    setFPassword('');
    setFRoleId(u.roleId);
    setFDeptId(u.departmentId ?? '');
    setFDesigId(u.employee?.designation?.id ?? '');
    setFFirstName(u.employee?.firstName ?? '');
    setFLastName(u.employee?.lastName ?? '');
    setFPhone(u.employee?.phone ?? '');
    setFActive(u.active);
    setFormError(''); setFormSuccess('');
    setShowEditModal(true);
  };

  // ── Update User ─────────────────────────────────────────────
  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setFormError(''); setFormSuccess(''); setIsSubmitting(true);
    try {
      const body: any = {
        username:     fUsername,
        email:        fEmail,
        roleId:       fRoleId,
        departmentId: fDeptId || null,
        active:       fActive,
      };
      if (fPassword) body.password = fPassword;
      await usersAPI.update(selectedUser.id, body, token || undefined);
      setFormSuccess('User updated successfully!');
      await fetchUsers();
      setTimeout(() => { setShowEditModal(false); setSelectedUser(null); setFormSuccess(''); }, 1500);
    } catch (err: any) {
      setFormError(err.message || 'Failed to update user');
    } finally { setIsSubmitting(false); }
  };

  // ── Toggle active ───────────────────────────────────────────
  const toggleActive = async (u: UserItem) => {
    try {
      await usersAPI.update(u.id, { active: !u.active }, token || undefined);
      await fetchUsers();
    } catch (err) { console.warn('[Toggle Active]', err); }
  };

  // ── Delete user ─────────────────────────────────────────────
  const handleDelete = async (id: number) => {
    if (!confirm('Delete this user? This will also delete their Employee profile.')) return;
    try {
      await usersAPI.delete(id, token || undefined);
      await fetchUsers();
    } catch (err) { console.warn('[Delete User]', err); }
  };

  // ── Access guard ────────────────────────────────────────────
  if (user?.roleName !== 'SUPER_ADMIN' && user?.roleName !== 'ADMIN') {
    return (
      <div className="p-8 flex items-center justify-center min-h-screen bg-slate-50">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 max-w-sm text-center shadow-lg">
          <ShieldAlert size={48} className="mx-auto mb-4 text-red-400" />
          <h2 className="text-xl font-bold text-slate-800">Access Denied</h2>
          <p className="text-slate-500 text-sm mt-2">Only system administrators can access User Management.</p>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 bg-slate-50 min-h-screen p-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
            <UserIcon size={28} className="text-blue-600" /> User Accounts
          </h1>
          <p className="text-slate-500 mt-1 text-sm">Manage login credentials, roles, and access — every user is also an employee</p>
        </div>
        <button
          onClick={() => { resetForm(); setShowAddModal(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition text-sm font-semibold shadow-md shadow-blue-600/20 cursor-pointer"
        >
          <UserPlus size={16} /> Create User
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-2.5 text-slate-400" size={15} />
          <input
            type="text"
            placeholder="Search username, email, or name…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500">
            <option value="All">All Roles</option>
            {ROLES.map(r => <option key={r.id} value={r.name}>{r.label}</option>)}
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500">
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-blue-500 rounded-full animate-spin mx-auto mb-4" />
            Loading users…
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-16 text-center text-slate-500">
            <Mail size={48} className="mx-auto mb-4 text-slate-300" />
            <p className="font-semibold text-slate-700 text-lg">No accounts found</p>
            <p className="text-slate-400 mt-1 text-sm">Try adjusting the search or filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-4">Account</th>
                  <th className="px-6 py-4">Employee Profile</th>
                  <th className="px-6 py-4">Role</th>
                  <th className="px-6 py-4">Department</th>
                  <th className="px-6 py-4">Created</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map(u => {
                  const roleName = u.role?.name ?? ROLES.find(r => r.id === u.roleId)?.name ?? 'EMPLOYEE';
                  const roleLabel = ROLES.find(r => r.name === roleName)?.label ?? roleName;
                  const emp = u.employee;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60 transition">
                      {/* Account */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-gradient-to-br from-slate-600 to-slate-800 text-white rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0">
                            {u.username[0]?.toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-800 text-sm">{u.username}</div>
                            <div className="text-xs text-slate-400 flex items-center gap-1">
                              <Mail size={10} /> {u.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      {/* Employee profile link */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        {emp ? (
                          <div className="text-sm">
                            <div className="font-semibold text-slate-700">{emp.firstName} {emp.lastName}</div>
                            <div className="text-xs text-slate-400">
                              {emp.designation?.name ?? emp.department?.name ?? 'Profile linked'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">No profile</span>
                        )}
                      </td>
                      {/* Role badge */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border tracking-wider ${roleBadgeClass[roleName] ?? 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                          {roleLabel}
                        </span>
                      </td>
                      {/* Department */}
                      <td className="px-6 py-4 text-sm text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Building2 size={13} className="text-slate-400" />
                          {u.department?.name ?? emp?.department?.name ?? 'Global'}
                        </div>
                      </td>
                      {/* Created */}
                      <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      {/* Status */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          u.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}>
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      {/* Actions */}
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => toggleActive(u)}
                            className={`p-1.5 rounded-lg border transition cursor-pointer ${
                              u.active ? 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700' : 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                            }`} title={u.active ? 'Disable' : 'Enable'}>
                            <Power size={14} />
                          </button>
                          <button onClick={() => openEdit(u)}
                            className="p-1.5 bg-slate-50 border border-slate-200 text-slate-400 hover:text-slate-800 rounded-lg transition cursor-pointer" title="Edit">
                            <Edit2 size={14} />
                          </button>
                          {u.id !== user?.id && (
                            <button onClick={() => handleDelete(u.id)}
                              className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-500 border border-transparent rounded-lg transition cursor-pointer" title="Delete">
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
            <div className="px-6 py-3 border-t border-slate-100 text-xs text-slate-400 font-medium">
              Showing {filteredUsers.length} of {usersList.length} users
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════
          ADD USER MODAL
      ══════════════════════════════════════════════════════════ */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-t-2xl">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <UserPlus size={18} /> Create User Account
              </h2>
              <button onClick={() => setShowAddModal(false)} className="p-1 hover:bg-white/20 rounded-lg text-white/80 hover:text-white transition cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddUser} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle size={14} /> {formError}
                </div>
              )}
              {formSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm flex items-center gap-2">
                  <CheckCircle2 size={14} /> {formSuccess}
                </div>
              )}

              {/* Login credentials */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest pb-1 border-b border-slate-100">Login Credentials</h3>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Username *</label>
                  <input required type="text" placeholder="bijendra" value={fUsername} onChange={e => setFUsername(e.target.value)} className="uf-input" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Email Address *</label>
                  <input required type="email" placeholder="bijendra@hbeonlabs.com" value={fEmail} onChange={e => setFEmail(e.target.value)} className="uf-input" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Password *</label>
                  <input required type="password" placeholder="••••••••" value={fPassword} onChange={e => setFPassword(e.target.value)} className="uf-input" />
                </div>
              </section>

              {/* Employee profile */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest pb-1 border-b border-slate-100">Employee Profile (auto-linked)</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">First Name</label>
                    <input type="text" placeholder="Bijendra" value={fFirstName} onChange={e => setFFirstName(e.target.value)} className="uf-input" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Last Name</label>
                    <input type="text" placeholder="Kumar" value={fLastName} onChange={e => setFLastName(e.target.value)} className="uf-input" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Phone</label>
                  <input type="text" placeholder="+91-9999999999" value={fPhone} onChange={e => setFPhone(e.target.value)} className="uf-input" />
                </div>
              </section>

              {/* Role & Access */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest pb-1 border-b border-slate-100">Role &amp; Access</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">System Role</label>
                    <select value={fRoleId} onChange={e => setFRoleId(Number(e.target.value))} className="uf-input">
                      {ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">Department</label>
                    <select value={fDeptId} onChange={e => setFDeptId(e.target.value ? Number(e.target.value) : '')} className="uf-input">
                      <option value="">Global / None</option>
                      {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Designation</label>
                  <select value={fDesigId} onChange={e => setFDesigId(e.target.value ? Number(e.target.value) : '')} className="uf-input">
                    <option value="">-- Select --</option>
                    {(fDeptId !== '' ? designations.filter(d => d.departmentId === fDeptId) : designations).map(d =>
                      <option key={d.id} value={d.id}>{d.name}</option>
                    )}
                  </select>
                </div>
                <div className="flex items-center gap-2 py-1">
                  <input type="checkbox" id="addActive" checked={fActive} onChange={e => setFActive(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer" />
                  <label htmlFor="addActive" className="text-sm font-bold text-slate-700 cursor-pointer">Activate account immediately</label>
                </div>
              </section>

              <div className="flex gap-3 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowAddModal(false)} disabled={isSubmitting}
                  className="flex-1 px-4 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 font-bold text-sm cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-sm shadow-md cursor-pointer flex items-center justify-center gap-2">
                  {isSubmitting ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <UserPlus size={14} />}
                  {isSubmitting ? 'Creating…' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          EDIT USER MODAL
      ══════════════════════════════════════════════════════════ */}
      {showEditModal && selectedUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-indigo-600 to-violet-600 rounded-t-2xl">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 size={18} /> Edit: {selectedUser.username}
              </h2>
              <button onClick={() => setShowEditModal(false)} className="p-1 hover:bg-white/20 rounded-lg text-white/80 hover:text-white transition cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditUser} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle size={14} /> {formError}
                </div>
              )}
              {formSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm flex items-center gap-2">
                  <CheckCircle2 size={14} /> {formSuccess}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Username</label>
                <input type="text" value={fUsername} onChange={e => setFUsername(e.target.value)} className="uf-input" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Email Address</label>
                <input type="email" value={fEmail} onChange={e => setFEmail(e.target.value)} className="uf-input" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">New Password (leave blank to keep)</label>
                <input type="password" placeholder="Leave blank to keep current" value={fPassword} onChange={e => setFPassword(e.target.value)} className="uf-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">System Role</label>
                  <select value={fRoleId} onChange={e => setFRoleId(Number(e.target.value))} className="uf-input">
                    {ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Department</label>
                  <select value={fDeptId} onChange={e => setFDeptId(e.target.value ? Number(e.target.value) : '')} className="uf-input">
                    <option value="">Global / None</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 py-1">
                <input type="checkbox" id="editActive" checked={fActive} onChange={e => setFActive(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer" />
                <label htmlFor="editActive" className="text-sm font-bold text-slate-700 cursor-pointer">Account Active</label>
              </div>

              <div className="flex gap-3 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowEditModal(false)} disabled={isSubmitting}
                  className="flex-1 px-4 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 font-bold text-sm cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting}
                  className="flex-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-sm shadow-md cursor-pointer flex items-center justify-center gap-2">
                  {isSubmitting ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <CheckCircle2 size={14} />}
                  {isSubmitting ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline shared input styles */}
      <style>{`
        .uf-input {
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
        .uf-input:focus { border-color: #3b82f6; }
      `}</style>
    </div>
  );
}
