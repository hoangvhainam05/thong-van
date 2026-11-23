CREATE TABLE IF NOT EXISTS support_chat_message (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  sender_id INT NOT NULL,
  sender_role VARCHAR(32) NOT NULL,
  sender_name VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  sent_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_support_chat_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  CONSTRAINT fk_support_chat_sender FOREIGN KEY (sender_id) REFERENCES `user`(id) ON DELETE CASCADE,
  INDEX idx_support_chat_thread (customer_id, id),
  INDEX idx_support_chat_latest (customer_id, sent_at)
);
