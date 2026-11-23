CREATE TABLE IF NOT EXISTS support_chat_read_state (
  user_id INT NOT NULL,
  customer_id INT NOT NULL,
  last_read_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, customer_id),
  CONSTRAINT fk_support_chat_read_user FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE,
  CONSTRAINT fk_support_chat_read_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  INDEX idx_support_chat_read_customer (customer_id, last_read_message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
