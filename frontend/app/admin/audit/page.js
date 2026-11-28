"use client";
import { useEffect,useState } from 'react';
import { api,loadToken } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { RequirePerm } from '@/components/Guard';
import { PageHead } from '@/components/AdminShell';
import { AdminTableSkeleton, Empty, RoleChip } from '@/components/ui';
const actions = [
  ['POST', /^\/api\/orders\/(\d+)\/payos$/, 'Tạo thanh toán trực tuyến cho đơn'],
  ['POST', /^\/api\/orders\/(\d+)\/cancel$/, 'Huỷ đơn hàng'],
  ['PATCH', /^\/api\/orders\/(\d+)\/status$/, 'Cập nhật trạng thái đơn hàng'],
  ['PATCH', /^\/api\/orders\/(\d+)\/payment$/, 'Cập nhật thanh toán đơn hàng'],
  ['PATCH', /^\/api\/orders\/(\d+)\/location$/, 'Cập nhật vị trí giao đơn'],
  ['POST', /^\/api\/orders\/(\d+)\/reschedule$/, 'Đổi lịch giao đơn'],
  ['POST', /^\/api\/orders\/counter$/, 'Tạo đơn tại quầy'],
  ['POST', /^\/api\/orders$/, 'Tạo đơn hàng'],
  ['POST', /^\/api\/routes\/optimize$/, 'Bố trí và tối ưu tuyến giao hàng'],
  ['PATCH', /^\/api\/routes\/(\d+)\/draft$/, 'Chỉnh sửa tuyến giao hàng'],
  ['POST', /^\/api\/routes\/(\d+)\/cancel$/, 'Huỷ tuyến giao hàng'],
  ['POST', /^\/api\/routes\/(\d+)\/lock$/, 'Chốt tuyến giao hàng'],
  ['POST', /^\/api\/(?:driver\/)?routes\/(\d+)\/start$/, 'Bắt đầu tuyến giao hàng'],
  ['POST', /^\/api\/(?:driver\/)?stops\/(\d+)\/arrive$/, 'Xác nhận đã đến điểm giao'],
  ['POST', /^\/api\/(?:driver\/)?stops\/(\d+)\/complete$/, 'Cập nhật kết quả điểm giao'],
  ['POST', /^\/api\/driver\/stops\/(\d+)\/proof$/, 'Tải ảnh nghiệm thu điểm giao'],
  ['POST', /^\/api\/products\/admin$/, 'Thêm sản phẩm'],
  ['PATCH', /^\/api\/products\/admin\/(\d+)\/visibility$/, 'Thay đổi hiển thị sản phẩm'],
  ['PATCH', /^\/api\/products\/admin\/(\d+)$/, 'Cập nhật sản phẩm'],
  ['DELETE', /^\/api\/products\/admin\/(\d+)$/, 'Xoá sản phẩm'],
  ...[['categories', 'danh mục'], ['users', 'tài khoản'], ['roles', 'vai trò'], ['drivers', 'tài xế'], ['vehicles', 'xe']].flatMap(([path, label]) => [
    ['POST', new RegExp(`^/api/${path}$`), `Thêm ${label}`],
    ['PATCH', new RegExp(`^/api/${path}/(\\d+)$`), `Cập nhật ${label}`],
    ['DELETE', new RegExp(`^/api/${path}/(\\d+)$`), `Xoá ${label}`],
  ]),
  ['PATCH', /^\/api\/warehouse$/, 'Cập nhật kho'],
  ['PATCH', /^\/api\/account\/notification-consent$/, 'Cập nhật lựa chọn thông báo'],
  ['PATCH', /^\/api\/auth\/me$/, 'Cập nhật hồ sơ'],
  ['POST', /^\/api\/auth\/change-password$/, 'Đổi mật khẩu'],
];
function actionLabel(entry) {
  const path = (entry.path || '').split('?')[0].replace(/\/$/, '');
  for (const [method, pattern, label] of actions) {
    const match = path.match(pattern);
    if (entry.method === method && match) return `${label}${match[1] ? ` #${match[1]}` : ''}`;
  }
  return 'Thao tác chưa được phân loại';
}
function Audit(){
 const [items,setItems]=useState(null),[before,setBefore]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(cursor){setBusy(true);try{const result=await api(`/api/admin/audit?limit=50${cursor?`&before=${encodeURIComponent(cursor)}`:''}`,{token:loadToken()});setItems(prev=>cursor?[...(prev||[]),...result.items]:result.items);setBefore(result.next_before);setError('');}catch(e){setError(e.message);}finally{setBusy(false);}}
 useEffect(()=>{load();},[]);
 return <><PageHead title="Nhật ký thao tác" sub="Các thao tác thay đổi đã xác thực; không lưu mật khẩu hay nội dung yêu cầu."/>{error&&<div className="notice bad">{error}</div>}{!items&&!error?<AdminTableSkeleton title="Nhật ký thao tác"/>:!items?.length?<div className="panel"><Empty title="Chưa có thao tác nào"/></div>:<><div className="panel table-wrap"><table className="table"><thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Thao tác</th></tr></thead><tbody>{items.map(a=><tr key={a.id}><td className="nowrap small">{dateTime(a.created_at)}</td><td>{a.actor_name} <RoleChip role={a.actor_role}/></td><td className="small"><strong>{actionLabel(a)}</strong><div className="tiny muted">{a.method} {a.path}</div>{a.details && <div className="tiny muted">{Object.entries(a.details).map(([key,value])=>`${key}: ${Array.isArray(value) ? value.join(", ") : String(value)}`).join(" · ")}</div>}</td></tr>)}</tbody></table></div>{before&&<button className="btn secondary" disabled={busy} onClick={()=>load(before)}>Xem thêm</button>}</>}</>;
}
export default function AuditPage(){return <RequirePerm perm="audit.view"><Audit/></RequirePerm>;}
