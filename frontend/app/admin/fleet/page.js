"use client";

import { useEffect, useState } from "react";
import { api, loadToken } from "@/lib/api";
import { RequirePerm } from "@/components/Guard";
import { PageHead } from "@/components/AdminShell";
import { AdminTableSkeleton, Field, Modal, Tabs, Notice } from "@/components/ui";

function Fleet() {
  const [tab, setTab] = useState("drivers");
  const [token, setToken] = useState("");
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => { setToken(loadToken()); }, []);
  async function refresh(credential = token) {
    if (!credential) return;
    try {
      const [nextDrivers, nextVehicles] = await Promise.all([
        api("/api/drivers", { token: credential }),
        api("/api/vehicles", { token: credential }),
      ]);
      setDrivers(nextDrivers);
      setVehicles(nextVehicles);
      setError("");
    } catch (err) {
      setError(err.message || "Không tải được dữ liệu xe và tài xế.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { if (token) refresh(token); }, [token]);

  async function save() {
    if (edit.kind === "driver") {
      const errors = {};
      const phone = edit.phone.trim();
      const email = (edit.email || "").trim();
      if (!phone) errors.phone = "Vui lòng nhập số điện thoại.";
      else if (!/^0(?:3[2-9]|5[25689]|7[056789]|8[1-9]|9[0-9])\d{7}$/.test(phone)) errors.phone = "Số điện thoại phải gồm 10 chữ số và có đầu số di động Việt Nam hợp lệ (ví dụ 090, 032, 086).";
      if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) errors.email = "Email không hợp lệ. Ví dụ: ten@example.com.";
      setFieldErrors(errors);
      if (Object.keys(errors).length) return;
    }
    setBusy(true);
    setError("");
    try {
      const kind = edit.kind;
      const driver_ids = kind === "vehicle"
        ? [edit.driverId1, edit.driverId2].filter(Boolean).map(Number)
        : undefined;
      const body = kind === "driver"
        ? { name: edit.name.trim(), phone: edit.phone.trim(), email: edit.email?.trim() || null, ...(edit.id ? {} : { password: edit.password }), active: edit.active }
        : {
            plate: edit.plate.trim(),
            capacity_m3: Number(edit.capacity_m3),
            capacity_kg: Number(edit.capacity_kg),
            delivery_type: edit.delivery_type || "STANDARD",
            active: edit.active,
            driver_ids,
          };
      await api("/api/" + (kind === "driver" ? "drivers" : "vehicles") + (edit.id ? "/" + edit.id : ""), {
        method: edit.id ? "PATCH" : "POST", token, body,
      });
      setEdit(null);
      await refresh();
    } catch (err) {
      setError(err.message || "Không lưu được thông tin.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(kind, item) {
    setBusy(true);
    try {
      await api("/api/" + kind + "/" + item.id, { method: "PATCH", token, body: { active: !item.active } });
      await refresh();
    } catch (err) {
      setError(err.message || "Không cập nhật được trạng thái.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <AdminTableSkeleton title="Tài xế và xe" />;

  return <>
    <PageHead title="Tài xế và xe" sub="Năng lực vận chuyển được dùng trực tiếp trong tối ưu tuyến.">
      <button className="btn" disabled={!token} onClick={() => setEdit(tab === "drivers" ? { kind: "driver", name: "", email: "", phone: "", password: "", active: true } : { kind: "vehicle", plate: "", capacity_m3: 3.5, capacity_kg: 800, active: true, driverId1: "", driverId2: "" })}>{tab === "drivers" ? "Thêm tài xế" : "Thêm xe"}</button>
    </PageHead>
    {error && (
      <Notice
        tone="bad"
        autoDismiss={3000}
        onDismiss={() => setError("")}
        style={{ marginBottom: 14 }}
      >
        {error}
      </Notice>
    )}
    <section className="panel">
      <div style={{ padding: "0 12px" }}><Tabs value={tab} onChange={setTab} items={[{ value: "drivers", label: "Tài xế", count: drivers.length }, { value: "vehicles", label: "Xe", count: vehicles.length }]} /></div>
      <div className="table-wrap"><table className="table">
        <thead><tr>{tab === "drivers" ? <><th>Tài xế</th><th>Số điện thoại</th><th>Xe phụ trách</th><th>Trạng thái</th><th></th></> : <><th>Biển số</th><th>Thể tích</th><th>Tải trọng</th><th>Tài xế phụ trách</th><th>Trạng thái</th><th></th></>}</tr></thead>
        <tbody>{tab === "drivers" ? drivers.map((driver) => <tr key={driver.id}>
          <td><b>{driver.name}</b></td><td>{driver.phone}</td><td>{driver.vehicle_plate ? <b>{driver.vehicle_plate}</b> : <span className="small muted">Chưa liên kết</span>}</td><td>{driver.active ? "Đang làm" : "Nghỉ"}</td>
          <td className="nowrap"><button className="btn ghost sm" disabled={busy} onClick={() => setEdit({ ...driver, kind: "driver" })}>Sửa</button><button className="btn ghost sm" disabled={busy} onClick={() => toggle("drivers", driver)}>{driver.active ? "Cho nghỉ" : "Đi làm lại"}</button></td>
        </tr>) : vehicles.map((vehicle) => <tr key={vehicle.id}>
          <td><b>{vehicle.plate}</b><br /><span className="small muted">{vehicle.delivery_type === "EXPRESS" ? "Hỏa tốc" : "Giao thường"}</span></td><td>{vehicle.capacity_m3} m³</td><td>{vehicle.capacity_kg} kg</td>
          <td>
            {vehicle.drivers && vehicle.drivers.length > 0 ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {vehicle.drivers.map((d) => (
                  <span key={d.id} className="badge sm">
                    {d.name}
                  </span>
                ))}
              </div>
            ) : (
              <span className="small muted">Chưa gán</span>
            )}
          </td>
          <td>{vehicle.active ? "Sẵn sàng" : "Bảo dưỡng"}</td>
          <td className="nowrap"><button className="btn ghost sm" disabled={busy} onClick={() => setEdit({ ...vehicle, kind: "vehicle", driverId1: vehicle.driver_ids?.[0] ? String(vehicle.driver_ids[0]) : "", driverId2: vehicle.driver_ids?.[1] ? String(vehicle.driver_ids[1]) : "" })}>Sửa</button><button className="btn ghost sm" disabled={busy} onClick={() => toggle("vehicles", vehicle)}>{vehicle.active ? "Bảo dưỡng" : "Đưa vào hoạt động"}</button></td>
        </tr>)}</tbody>
      </table></div>
    </section>
    {edit && <Modal title={edit.kind === "driver" ? "Thông tin tài xế" : "Thông tin xe"} onClose={() => { setEdit(null); setFieldErrors({}); setError(""); }} footer={<><button className="btn secondary" onClick={() => { setEdit(null); setFieldErrors({}); setError(""); }}>Huỷ</button><button className="btn" disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button></>}>
      <div className="form-grid">
        {error && <Notice tone="bad" className="full" onDismiss={() => setError("")}>{error}</Notice>}
        {edit.kind === "driver" ? <>
          <Field label="Họ tên" full><input className="input" value={edit.name} onChange={(event) => setEdit({ ...edit, name: event.target.value })} /></Field>
          <Field label="Email" hint="Không bắt buộc" full><input className="input" type="email" aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "driver-email-error" : undefined} value={edit.email || ""} onChange={(event) => { setEdit({ ...edit, email: event.target.value }); setFieldErrors((previous) => ({ ...previous, email: "" })); }} />{fieldErrors.email && <div id="driver-email-error" className="small" role="alert" style={{ color: "var(--danger, #dc2626)" }}>{fieldErrors.email}</div>}</Field>
          <Field label="Số điện thoại" hint="Dùng số này để đăng nhập tài khoản nhân viên giao hàng" full><input className="input" type="tel" aria-invalid={!!fieldErrors.phone} aria-describedby={fieldErrors.phone ? "driver-phone-error" : undefined} value={edit.phone} onChange={(event) => { setEdit({ ...edit, phone: event.target.value }); setFieldErrors((previous) => ({ ...previous, phone: "" })); }} />{fieldErrors.phone && <div id="driver-phone-error" className="small" role="alert" style={{ color: "var(--danger, #dc2626)" }}>{fieldErrors.phone}</div>}</Field>
          <Field label="Vai trò" full><input className="input" value="Nhân viên giao hàng" disabled /></Field>
          {!edit.id && <Field label="Mật khẩu ban đầu" hint="Ít nhất 8 ký tự" full><input className="input" type="password" minLength={8} maxLength={128} autoComplete="new-password" value={edit.password} onChange={(event) => setEdit({ ...edit, password: event.target.value })} /></Field>}
        </> : <>
          <Field label="Loại giao hàng" full><select className="input" value={edit.delivery_type || "STANDARD"} onChange={(event) => setEdit({ ...edit, delivery_type: event.target.value })}><option value="STANDARD">Giao thường</option><option value="EXPRESS">Giao hỏa tốc</option></select></Field>
          <Field label="Biển số" full><input className="input" value={edit.plate} onChange={(event) => setEdit({ ...edit, plate: event.target.value })} /></Field>
          <Field label="Thể tích thùng (m³)"><input className="input" type="number" min="0.01" step="0.01" value={edit.capacity_m3} onChange={(event) => setEdit({ ...edit, capacity_m3: event.target.value })} /></Field>
          <Field label="Tải trọng (kg)"><input className="input" type="number" min="1" step="1" value={edit.capacity_kg} onChange={(event) => setEdit({ ...edit, capacity_kg: event.target.value })} /></Field>
          <Field label="Tài xế 1 (Chính)" hint="Tuỳ chọn — có thể gán hoặc để trống" full>
            <select className="input" value={edit.driverId1 || ""} onChange={(e) => setEdit({ ...edit, driverId1: e.target.value })}>
              <option value="">-- Chưa gán tài xế --</option>
              {drivers.filter(d => d.active).map(d => (
                <option key={d.id} value={d.id} disabled={String(d.id) === String(edit.driverId2)}>
                  {d.name} — {d.phone}{d.vehicle_plate && d.vehicle_id !== edit.id ? ` (hiện ở ${d.vehicle_plate})` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tài xế 2 (Phụ / Thay phiên)" hint="Tuỳ chọn — tối đa 2 tài cho mỗi xe" full>
            <select className="input" value={edit.driverId2 || ""} onChange={(e) => setEdit({ ...edit, driverId2: e.target.value })}>
              <option value="">-- Không có tài xế 2 --</option>
              {drivers.filter(d => d.active).map(d => (
                <option key={d.id} value={d.id} disabled={String(d.id) === String(edit.driverId1)}>
                  {d.name} — {d.phone}{d.vehicle_plate && d.vehicle_id !== edit.id ? ` (hiện ở ${d.vehicle_plate})` : ''}
                </option>
              ))}
            </select>
          </Field>
        </>}
      </div>
    </Modal>}
  </>;
}

export default function FleetPage() {
  return <RequirePerm perm="fleet.manage"><Fleet /></RequirePerm>;
}
