"use client";
import { useEffect, useState } from "react";
import { api, loadToken } from "@/lib/api";
import { useStore } from "@/lib/store";
import { RequirePerm } from "@/components/Guard";
import { PageHead } from "@/components/AdminShell";
import { AdminTableSkeleton, Field, Modal, Notice, RoleChip } from "@/components/ui";

function Users() {
  const { user: me } = useStore();
  const [users, setUsers] = useState([]), [roles, setRoles] = useState([]), [edit, setEdit] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const token = loadToken();
  const query = search.trim().toLocaleLowerCase("vi");
  const filteredUsers = users.filter((u) =>
    (!query || [u.name, u.email, u.phone].some((value) => String(value || "").toLocaleLowerCase("vi").includes(query)))
    && (!roleFilter || u.role === roleFilter)
    && (!statusFilter || (statusFilter === "active" ? u.active : !u.active))
  );
  async function refresh() {
    try {
      const [list, roleList] = await Promise.all([api('/api/users', { token }), api('/api/roles/options', { token })]);
      setUsers(list); setRoles(roleList); setError('');
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);
  async function save() {
    setBusy(true); setError('');
    try {
      const body = { name: edit.name, email: edit.email || undefined, phone: edit.phone || undefined, role: edit.role, ...(edit.password ? { password: edit.password } : {}) };
      await api('/api/users' + (edit.id ? `/${edit.id}` : ''), { method: edit.id ? 'PATCH' : 'POST', body, token });
      setEdit(null); await refresh();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function change(id, method, body) { setError(''); try { await api(`/api/users/${id}`, { method, body, token }); await refresh(); } catch(e) { setError(e.message); } }
  if (loading) return <AdminTableSkeleton title="Tài khoản" />;
  return <>
    <PageHead title="Tài khoản" sub="Tài khoản và vai trò được lưu trong cơ sở dữ liệu."><button className="btn" onClick={() => setEdit({ name:'', email:'', phone:'', role:'SALES', password:'' })}>Tạo tài khoản</button></PageHead>
    {error && <Notice tone="bad" autoDismiss={3000} onDismiss={() => setError("")}>{error}</Notice>}
    <div className="panel" style={{ padding: 16, marginBottom: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "end" }}>
        <label style={{ flex: "2 1 240px" }}><span className="small muted">Tìm tài khoản</span><input className="input" type="search" placeholder="Tên, email hoặc số điện thoại" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <label style={{ flex: "1 1 170px" }}><span className="small muted">Vai trò</span><select className="input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}><option value="">Tất cả vai trò</option>{roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}</select></label>
        <label style={{ flex: "1 1 170px" }}><span className="small muted">Trạng thái</span><select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="locked">Đã khóa</option></select></label>
        <button className="btn secondary" type="button" onClick={() => { setSearch(""); setRoleFilter(""); setStatusFilter(""); }}>Xóa bộ lọc</button>
      </div>
      <p className="small muted" aria-live="polite" style={{ margin: "12px 0 0" }}>Hiển thị {filteredUsers.length} / {users.length} tài khoản</p>
    </div>
    <div className="panel table-wrap"><table className="table"><thead><tr><th>Họ tên</th><th>Email</th><th>Điện thoại</th><th>Vai trò</th><th>Trạng thái</th><th></th></tr></thead><tbody>
      {filteredUsers.map(u => <tr key={u.id}><td>{u.name}</td><td>{u.email || '—'}</td><td>{u.phone || '—'}</td><td><RoleChip role={u.role} /></td><td>{u.active ? 'Hoạt động' : 'Đã khóa'}</td><td className="nowrap">
        <button className="btn ghost sm" onClick={() => setEdit({ ...u, email:u.email || '', phone:u.phone || '', password:'' })}>Sửa</button>
        <button className="btn ghost sm" disabled={u.id === me.id} onClick={() => change(u.id,'PATCH',{active:!u.active})}>{u.active ? 'Khóa' : 'Mở khóa'}</button>
        <button className="btn ghost sm" disabled={u.id === me.id} onClick={() => confirm(`Xóa tài khoản ${u.name}?`) && change(u.id,'DELETE')}>Xóa</button>
      </td></tr>)}
      {filteredUsers.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center" }}>Không tìm thấy tài khoản phù hợp.</td></tr>}
    </tbody></table></div>
    {edit && <Modal title={edit.id ? 'Sửa tài khoản' : 'Tạo tài khoản'} onClose={() => setEdit(null)} footer={<><button className="btn secondary" onClick={() => setEdit(null)}>Hủy</button><button className="btn" disabled={busy} onClick={save}>Lưu</button></>}>
      <div className="form-grid">{error && <Notice tone="bad" className="full" autoDismiss={3000} onDismiss={() => setError("")}>{error}</Notice>}<Field label="Họ tên" full><input className="input" value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></Field>
      <Field label="Email"><input className="input" type="email" value={edit.email} onChange={e=>setEdit({...edit,email:e.target.value})}/></Field>
      <Field label="Điện thoại" hint={edit.role === 'DRIVER' ? 'Bắt buộc đối với nhân viên giao hàng' : ''}><input className="input" value={edit.phone} onChange={e=>setEdit({...edit,phone:e.target.value})}/></Field>
      <Field label="Vai trò" full><select className="input" value={edit.role} disabled={edit.id===me.id} onChange={e=>setEdit({...edit,role:e.target.value})}>{roles.map(r=><option key={r.code} value={r.code}>{r.name}</option>)}</select></Field>
      <Field label={edit.id ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu ban đầu'} hint="Tối thiểu 8 ký tự" full><input className="input" type="password" value={edit.password} onChange={e=>setEdit({...edit,password:e.target.value})}/></Field></div>
    </Modal>}
  </>;
}
export default function UsersPage() { return <RequirePerm perm="user.manage"><Users /></RequirePerm>; }
