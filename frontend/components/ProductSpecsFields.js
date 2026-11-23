"use client";

import { Field } from "./ui";

// Ô nhập thông số kỹ thuật theo danh mục trong form quản trị sản phẩm.
// Để trống = "chưa có dữ liệu"; không điền đoán, chỉ nhập theo catalog/tem năng lượng của hãng.
export default function ProductSpecsFields({ definitions, category, specs, source, onChange, onSourceChange, disabled }) {
  const fields = definitions[category] || [];
  const values = specs || {};
  const update = (key, value) => onChange({ ...values, [key]: value });

  return <>
    <div className="field full">
      <b>Thông số kỹ thuật</b>
      <span className="tiny muted">
        {fields.length
          ? "Nhập theo catalog hoặc tem năng lượng của hãng. Để trống nếu chưa chắc — trợ lý tư vấn sẽ báo khách là chưa có dữ liệu thay vì đoán."
          : "Danh mục này chưa có bộ thông số chuẩn."}
      </span>
    </div>
    {fields.map((definition) => {
      const value = values[definition.key];
      const label = definition.unit ? `${definition.label} (${definition.unit})` : definition.label;
      let input;
      if (definition.type === "boolean") {
        input = <select className="input" disabled={disabled} value={value === true ? "true" : value === false ? "false" : ""} onChange={(e) => update(definition.key, e.target.value === "" ? "" : e.target.value === "true")}>
          <option value="">Chưa rõ</option><option value="true">Có</option><option value="false">Không</option>
        </select>;
      } else if (definition.type === "enum") {
        input = <select className="input" disabled={disabled} value={value ?? ""} onChange={(e) => update(definition.key, e.target.value)}>
          <option value="">Chưa rõ</option>
          {definition.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>;
      } else if (definition.type === "number") {
        input = <input className="input" type="number" disabled={disabled} min={definition.min} max={definition.max} step={definition.step || "any"} value={value ?? ""} onChange={(e) => update(definition.key, e.target.value)} />;
      } else {
        input = <input className="input" disabled={disabled} maxLength={definition.maxLength || 120} value={value ?? ""} onChange={(e) => update(definition.key, e.target.value)} />;
      }
      return <Field key={definition.key} label={label} hint={definition.hint}>{input}</Field>;
    })}
    {fields.length > 0 && <Field label="Nguồn thông số" hint='Ví dụ "Catalog Samsung 2026", "Tem năng lượng trên máy"' full>
      <input className="input" disabled={disabled} maxLength={255} value={source ?? ""} onChange={(e) => onSourceChange(e.target.value)} />
    </Field>}
  </>;
}
