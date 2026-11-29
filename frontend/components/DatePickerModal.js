"use client";

import { useState } from "react";
import { ymd } from "@/lib/format";
import { Modal } from "@/components/ui";

export default function DatePickerModal({ value, minDate = "", onClose, onApply }) {
  const [selectedDate, setSelectedDate] = useState(value);
  const [year, month] = selectedDate.split("-").map(Number);
  const [viewMonth, setViewMonth] = useState(() => new Date(year, month - 1, 1));
  const firstDay = (viewMonth.getDay() + 6) % 7;
  const days = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();
  const selectRelativeDay = (offset) => {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    setSelectedDate(ymd(day));
    setViewMonth(new Date(day.getFullYear(), day.getMonth(), 1));
  };
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return (
    <Modal
      title="Chọn ngày giao"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary btn-tactile" onClick={onClose}>
            Quay lại
          </button>
          <button className="btn btn-tactile btn-glow" onClick={() => onApply(selectedDate)}>
            Áp dụng
          </button>
        </>
      }
    >
      <div className="dispatch-calendar">
        <div className="dispatch-calendar-header">
          <button
            type="button"
            className="dispatch-calendar-nav"
            aria-label="Tháng trước"
            onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
          >
            ‹
          </button>
          <strong>
            Tháng {viewMonth.getMonth() + 1}, {viewMonth.getFullYear()}
          </strong>
          <button
            type="button"
            className="dispatch-calendar-nav"
            aria-label="Tháng sau"
            onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
          >
            ›
          </button>
        </div>
        <div className="dispatch-calendar-grid" aria-label="Lịch chọn ngày">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => (
            <span className="dispatch-calendar-weekday" key={day}>
              {day}
            </span>
          ))}
          {Array.from({ length: firstDay }, (_, index) => (
            <span key={`blank-${index}`} />
          ))}
          {Array.from({ length: days }, (_, index) => {
            const day = index + 1;
            const dayValue = ymd(new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day));
            return (
              <button
                key={day}
                type="button"
                disabled={!!minDate && dayValue < minDate}
                className={`dispatch-calendar-day ${dayValue === selectedDate ? "selected" : ""} ${
                  dayValue === ymd() ? "today" : ""
                }`}
                aria-label={`${day}/${viewMonth.getMonth() + 1}/${viewMonth.getFullYear()}`}
                aria-pressed={dayValue === selectedDate}
                onClick={() => setSelectedDate(dayValue)}
              >
                {day}
              </button>
            );
          })}
        </div>
        <div className="dispatch-calendar-bottom">
          <div className="row" style={{ gap: 4 }}>
            <button type="button" className="btn ghost sm" disabled={!!minDate && ymd() < minDate} onClick={() => selectRelativeDay(0)}>Hôm nay</button>
            <button type="button" className="btn ghost sm" disabled={!!minDate && ymd(tomorrow) < minDate} onClick={() => selectRelativeDay(1)}>Ngày mai</button>
          </div>
          <span className="small muted">Đã chọn: {selectedDate.split("-").reverse().join("/")}</span>
        </div>
      </div>
    </Modal>
  );
}

