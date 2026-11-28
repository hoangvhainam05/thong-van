CREATE TABLE IF NOT EXISTS delivery_delay_notification (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  old_date DATE NOT NULL,
  new_date DATE NOT NULL,
  sent_at DATETIME NULL,
  claimed_at DATETIME NULL,
  attempts INT NOT NULL DEFAULT 0,
  last_error VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_delay_order_date (order_id, old_date),
  KEY idx_delay_pending (sent_at, claimed_at),
  CONSTRAINT fk_delay_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
