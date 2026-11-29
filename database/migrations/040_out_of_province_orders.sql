ALTER TABLE orders
  ADD COLUMN delivery_region ENUM('LOCAL','OUTSIDE') NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN external_shipping_status ENUM('AWAITING_QUOTE','AWAITING_CUSTOMER','AWAITING_PAYMENT','APPROVED') NULL,
  ADD COLUMN external_carrier VARCHAR(120) NULL,
  ADD COLUMN external_tracking_code VARCHAR(120) NULL,
  ADD COLUMN external_delivery_estimate VARCHAR(255) NULL,
  ADD COLUMN external_staff_note VARCHAR(1000) NULL,
  ADD COLUMN external_quote_version INT NOT NULL DEFAULT 0,
  ADD COLUMN external_quote_accepted_at DATETIME NULL,
  ADD INDEX idx_orders_delivery_region (delivery_region, status);
