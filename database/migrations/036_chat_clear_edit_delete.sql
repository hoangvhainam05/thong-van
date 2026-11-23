ALTER TABLE support_chat_read_state
  ADD COLUMN hidden_before_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0;

ALTER TABLE support_chat_message
  ADD COLUMN edited_at DATETIME(6) NULL,
  ADD COLUMN deleted_at DATETIME(6) NULL,
  ADD COLUMN deleted_by INT NULL,
  ADD CONSTRAINT fk_support_chat_deleted_by FOREIGN KEY (deleted_by) REFERENCES `user`(id) ON DELETE SET NULL,
  ADD INDEX idx_support_chat_visible (customer_id, deleted_at, id);
