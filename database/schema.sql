-- =============================================================
--  Thông Vân — Intelligent Order & Delivery Optimization System
--  MySQL 8.x schema
-- =============================================================
CREATE DATABASE IF NOT EXISTS thongvan
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE thongvan;

-- Kho / chi nhánh xuất hàng (điểm xuất phát của tuyến)
CREATE TABLE warehouse (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120)  NOT NULL,
  address     VARCHAR(255)  NOT NULL,
  lat         DECIMAL(10,7) NOT NULL,
  lng         DECIMAL(10,7) NOT NULL
);

CREATE TABLE customer (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  phone       VARCHAR(20)  NOT NULL UNIQUE,
  email       VARCHAR(120) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE customer_address (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  customer_id    INT           NOT NULL,
  label          VARCHAR(60)   NOT NULL DEFAULT 'Nhà riêng',
  recipient_name VARCHAR(120)  NULL,
  phone          VARCHAR(20)   NULL,
  address        VARCHAR(255)  NOT NULL,
  district       VARCHAR(100)  NULL,
  lat            DECIMAL(10,7) NULL,
  lng            DECIMAL(10,7) NULL,
  is_default     TINYINT(1)    NOT NULL DEFAULT 0,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_customer_address_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  INDEX idx_customer_address_customer (customer_id),
  INDEX idx_customer_address_default (customer_id, is_default)
);

CREATE TABLE product_category (
  id VARCHAR(60) NOT NULL PRIMARY KEY,
  name VARCHAR(60) NOT NULL
);
INSERT INTO product_category (id, name) VALUES
('may-giat', 'Máy giặt'), ('tu-lanh', 'Tủ lạnh'), ('dieu-hoa', 'Điều hoà'),
('tivi', 'Tivi'), ('may-say', 'Máy sấy'), ('loc-nuoc', 'Máy lọc nước'),
('nong-lanh', 'Bình nóng lạnh'), ('gia-dung', 'Gia dụng');

-- Hàng điện máy: cần thể tích (sức chứa xe) và thời gian lắp đặt (ETA)
CREATE TABLE product (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  sku             VARCHAR(40)    NULL UNIQUE,
  name            VARCHAR(160)  NOT NULL,
  brand           VARCHAR(100)  NULL,
  category        VARCHAR(60)   NOT NULL,
  price           DECIMAL(12,0) NOT NULL,
  cost_price      DECIMAL(12,0) NULL,
  old_price       DECIMAL(12,0) NULL,
  volume_m3       DECIMAL(6,3)  NOT NULL DEFAULT 0.1,
  weight_kg       DECIMAL(7,2)  NOT NULL DEFAULT 1,
  package_length_cm DECIMAL(8,2) NULL,
  package_width_cm DECIMAL(8,2) NULL,
  package_height_cm DECIMAL(8,2) NULL,
  package_weight_kg DECIMAL(8,3) NULL,
  install_minutes INT           NOT NULL DEFAULT 10,
  images          JSON NULL,
  image_url       VARCHAR(1000) NULL,
  image_public_id VARCHAR(255) NULL,
  warranty_months INT           NOT NULL DEFAULT 12,
  maintenance_interval_months INT NULL,
  stock           INT           NOT NULL DEFAULT 10,
  description     TEXT          NULL,
  -- Thông số kỹ thuật theo danh mục (JSON phẳng, xem product-specs.ts); NULL = chưa có dữ liệu
  specifications  JSON          NULL,
  specifications_source VARCHAR(255) NULL,
  rating          DECIMAL(2,1)  NOT NULL DEFAULT 0,
  sold            INT           NOT NULL DEFAULT 0,
  active          TINYINT(1)    NOT NULL DEFAULT 1,
  CONSTRAINT fk_product_category FOREIGN KEY (category) REFERENCES product_category(id)
);

CREATE TABLE driver (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  name    VARCHAR(120) NOT NULL,
  phone   VARCHAR(20)  NOT NULL,
  active  TINYINT(1)   NOT NULL DEFAULT 1
);

-- Tài khoản và phân quyền RBAC. Mật khẩu chỉ lưu dưới dạng hash.
CREATE TABLE role (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL
);

CREATE TABLE permission (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL
);

CREATE TABLE role_permission (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permission_role FOREIGN KEY (role_id) REFERENCES role(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permission_permission FOREIGN KEY (permission_id) REFERENCES permission(id) ON DELETE CASCADE
);

CREATE TABLE `user` (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role_id INT NOT NULL,
  customer_id INT NULL UNIQUE,
  driver_id INT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(120) NULL UNIQUE,
  phone VARCHAR(20) NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  notifications_enabled_at DATETIME(6) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_role FOREIGN KEY (role_id) REFERENCES role(id),
  CONSTRAINT fk_user_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE SET NULL,
  CONSTRAINT fk_user_driver FOREIGN KEY (driver_id) REFERENCES driver(id) ON DELETE SET NULL
);


-- Ma trận quyền mặc định tương ứng frontend/lib/rbac.js; không tạo tài khoản/mật khẩu mẫu.
INSERT INTO role (code, name) VALUES
('ADMIN', 'Quản trị viên'),
('MANAGER', 'Quản lý điều phối'),
('SALES', 'Nhân viên bán hàng'),
('DRIVER', 'Nhân viên giao hàng'),
('CUSTOMER', 'Khách hàng');

INSERT INTO permission (code, name) VALUES
('order.place', 'Đặt hàng và thanh toán'),
('order.track_own', 'Xem và theo dõi đơn của mình'),
('notification.own', 'Nhận thông báo đơn hàng'),
('backoffice.access', 'Vào trang quản trị'),
('dashboard.view', 'Xem tổng quan'),
('order.view_all', 'Xem tất cả đơn hàng'),
('order.confirm', 'Xác nhận và chuẩn bị đơn'),
('order.create_counter', 'Tạo đơn tại quầy'),
('order.edit_location', 'Sửa vị trí giao hàng'),
('order.cancel', 'Huỷ đơn'),
('customer.view', 'Xem khách hàng'),
('product.manage', 'Thêm, sửa, ẩn sản phẩm'),
('dispatch.view', 'Xem lịch giao và tuyến'),
('route.optimize', 'Chạy tối ưu tuyến'),
('route.approve', 'Duyệt và chốt tuyến'),
('route.dispatch', 'Xuất kho, đổi tài xế'),
('fleet.manage', 'Quản lý tài xế và xe'),
('delivery.app', 'Dùng ứng dụng giao hàng'),
('delivery.update', 'Cập nhật kết quả giao'),
('report.view', 'Xem báo cáo'),
('user.manage', 'Quản lý tài khoản nhân viên'),
('role.manage', 'Chỉnh phân quyền'),
('settings.manage', 'Cài đặt hệ thống và tham số tối ưu'),
('audit.view', 'Xem nhật ký thao tác');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p ON
  (r.code = 'ADMIN' AND p.code IN ('backoffice.access', 'dashboard.view', 'order.view_all', 'order.confirm', 'order.create_counter', 'order.edit_location', 'order.cancel', 'customer.view', 'product.manage', 'dispatch.view', 'route.optimize', 'route.approve', 'route.dispatch', 'fleet.manage', 'report.view', 'user.manage', 'role.manage', 'settings.manage', 'audit.view'))
  OR (r.code = 'MANAGER' AND p.code IN ('backoffice.access', 'dashboard.view', 'order.view_all', 'order.confirm', 'order.create_counter', 'order.edit_location', 'order.cancel', 'customer.view', 'dispatch.view', 'route.optimize', 'route.approve', 'route.dispatch', 'fleet.manage', 'report.view', 'settings.manage'))
  OR (r.code = 'SALES' AND p.code IN ('backoffice.access', 'dashboard.view', 'order.view_all', 'order.confirm', 'order.create_counter', 'order.edit_location', 'customer.view', 'product.manage', 'dispatch.view'))
  OR (r.code = 'DRIVER' AND p.code IN ('delivery.app', 'delivery.update'))
  OR (r.code = 'CUSTOMER' AND p.code IN ('order.place', 'order.track_own', 'notification.own'));

CREATE TABLE vehicle (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  plate        VARCHAR(20)  NOT NULL UNIQUE,
  capacity_m3  DECIMAL(6,2) NOT NULL,
  capacity_kg  DECIMAL(8,2) NOT NULL,
  delivery_type ENUM('STANDARD','EXPRESS') NOT NULL DEFAULT 'STANDARD',
  active       TINYINT(1)   NOT NULL DEFAULT 1
);

CREATE TABLE vehicle_driver (
  vehicle_id INT NOT NULL,
  driver_id  INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (vehicle_id, driver_id),
  UNIQUE KEY uq_vehicle_driver_driver (driver_id),
  CONSTRAINT fk_vd_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicle(id) ON DELETE CASCADE,
  CONSTRAINT fk_vd_driver  FOREIGN KEY (driver_id)  REFERENCES driver(id)  ON DELETE CASCADE
);

-- Một nguồn trạng thái duy nhất cho đơn hàng (orders.status)
CREATE TABLE orders (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  code               VARCHAR(20)   NULL UNIQUE,          -- TV000123, sinh sau khi insert
  customer_id        INT           NOT NULL,
  recipient_name     VARCHAR(120)  NULL,
  recipient_phone    VARCHAR(20)   NULL,
  is_gift            TINYINT(1)    NOT NULL DEFAULT 0,
  is_urgent          TINYINT(1)    NOT NULL DEFAULT 0,
  address            VARCHAR(255)  NOT NULL,
  lat                DECIMAL(10,7) NULL,                 -- NULL = chưa định vị được (rủi ro R1)
  lng                DECIMAL(10,7) NULL,
  delivery_date      DATE          NOT NULL,
  time_window_start  TIME          NOT NULL DEFAULT '08:00:00',
  time_window_end    TIME          NOT NULL DEFAULT '18:00:00',
  total              DECIMAL(14,0) NOT NULL DEFAULT 0,
  subtotal           DECIMAL(14,0) NOT NULL DEFAULT 0,
  shipping_fee       DECIMAL(12,0) NOT NULL DEFAULT 0,
  warehouse_id       INT NULL,
  delivery_distance_km DECIMAL(9,3) NULL,
  delivery_type      ENUM('STANDARD','EXPRESS') NOT NULL DEFAULT 'STANDARD',
  delivery_region    ENUM('LOCAL','OUTSIDE') NOT NULL DEFAULT 'LOCAL',
  external_shipping_status ENUM('AWAITING_QUOTE','AWAITING_CUSTOMER','AWAITING_PAYMENT','APPROVED') NULL,
  external_carrier VARCHAR(120) NULL,
  external_tracking_code VARCHAR(120) NULL,
  external_delivery_estimate VARCHAR(255) NULL,
  external_staff_note VARCHAR(1000) NULL,
  external_quote_version INT NOT NULL DEFAULT 0,
  external_quote_accepted_at DATETIME NULL,
  length_cm           DECIMAL(8,2) NULL,
  width_cm            DECIMAL(8,2) NULL,
  height_cm           DECIMAL(8,2) NULL,
  volume_m3           DECIMAL(9,4) NULL,
  weight_kg           DECIMAL(9,3) NULL,
  package_count       INT NULL,
  package_details     JSON NULL,
  preparation_minutes INT NULL,
  travel_minutes      INT NULL,
  estimated_delivery_minutes INT NULL,
  estimated_arrival_at DATETIME NULL,
  distance_fee        INT NULL,
  volume_fee          INT NULL,
  weight_fee          INT NULL,
  express_fee         INT NULL,
  shipping_discount   INT NULL,
  total_shipping_fee  DECIMAL(12,0) NULL,
  shipping_rate_version INT NULL,
  client_request_id  VARCHAR(64)   NULL UNIQUE,
  payment_method     ENUM('COD','BANK_TRANSFER','COUNTER_CASH','PAYOS') NOT NULL DEFAULT 'COD',
  payos_order_code   VARCHAR(20) NULL UNIQUE,
  payos_link_id      VARCHAR(100) NULL,
  payos_account_name VARCHAR(255) NULL,
  payos_qr_code      TEXT NULL,
  payos_checkout_url VARCHAR(500) NULL,
  payos_expires_at   DATETIME NULL,
  payment_status     ENUM('UNPAID','PENDING','PAID') NOT NULL DEFAULT 'UNPAID',
  source             ENUM('WEB','COUNTER') NOT NULL DEFAULT 'WEB',
  status             ENUM('PENDING','CONFIRMED','READY','SCHEDULED',
                          'OUT_FOR_DELIVERY','DELIVERED','FAILED','CANCELLED')
                     NOT NULL DEFAULT 'PENDING',
  note               VARCHAR(255)  NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customer(id),
  INDEX idx_orders_date_status (delivery_date, status),
  INDEX idx_orders_warehouse (warehouse_id)
  , INDEX idx_orders_delivery_region (delivery_region, status)
);

CREATE TABLE order_item (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  order_id    INT NOT NULL,
  product_id  INT NOT NULL,
  quantity    INT NOT NULL DEFAULT 1,
  unit_cost_snapshot DECIMAL(12,0) NULL,
  unit_price  DECIMAL(12,0) NOT NULL,
  warranty_months_snapshot INT NULL,
  maintenance_interval_months_snapshot INT NULL,
  CONSTRAINT fk_item_order   FOREIGN KEY (order_id)   REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_item_product FOREIGN KEY (product_id) REFERENCES product(id)
);

CREATE TABLE product_review (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  product_id  INT NOT NULL,
  order_id    INT NOT NULL,
  customer_id INT NOT NULL,
  rating      TINYINT NOT NULL,
  comment     TEXT NULL,
  images      JSON NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_product_review_product FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_review_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_review_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  CONSTRAINT chk_product_review_rating CHECK (rating BETWEEN 1 AND 5),
  UNIQUE KEY uq_product_review_order_product (order_id, product_id),
  INDEX idx_product_review_product_date (product_id, created_at)
);

CREATE TABLE order_history (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  order_id    INT NOT NULL,
  event_type  ENUM('STATUS','PAYMENT','INFO_REQUEST','LOCATION','PRIORITY') NOT NULL,
  from_value  VARCHAR(30) NULL,
  to_value    VARCHAR(30) NULL,
  note        VARCHAR(255) NULL,
  actor       VARCHAR(40) NOT NULL DEFAULT 'SYSTEM',
  created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_order_history_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_order_history_order_date (order_id, created_at)
);

-- Tuyến giao hàng. DRAFT = còn được tối ưu lại; LOCKED = đã chốt, thứ tự không đổi nữa
CREATE TABLE route (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  route_date        DATE NOT NULL,
  shift             ENUM('MORNING','AFTERNOON') NOT NULL DEFAULT 'MORNING',
  warehouse_id      INT  NOT NULL,
  driver_id         INT  NULL,
  vehicle_id        INT  NOT NULL,
  status            ENUM('DRAFT','LOCKED','IN_PROGRESS','DONE') NOT NULL DEFAULT 'DRAFT',
  total_km          DECIMAL(8,2) NOT NULL DEFAULT 0,
  total_minutes     INT          NOT NULL DEFAULT 0,
  baseline_km       DECIMAL(8,2) NULL,     -- quãng đường nếu giao theo thứ tự đặt hàng (để đo KPI)
  routing_matrix    JSON NULL,              -- ma trận và nguồn dùng để tính lại tuyến nháp
  solver            VARCHAR(30)  NOT NULL DEFAULT 'heuristic',
  locked_at         DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_route_wh      FOREIGN KEY (warehouse_id) REFERENCES warehouse(id),
  CONSTRAINT fk_route_driver  FOREIGN KEY (driver_id)    REFERENCES driver(id),
  CONSTRAINT fk_route_vehicle FOREIGN KEY (vehicle_id)   REFERENCES vehicle(id),
  INDEX idx_route_date (route_date),
  UNIQUE KEY uq_route_date_shift_vehicle (route_date, shift, vehicle_id),
  UNIQUE KEY uq_route_date_shift_driver (route_date, shift, driver_id)
);

-- Điểm dừng: sequence là cơ sở của tính năng "còn N đơn trước bạn"
CREATE TABLE delivery_stop (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  route_id        INT NOT NULL,
  order_id        INT NOT NULL,
  sequence        INT NOT NULL,
  eta_start       DATETIME NOT NULL,
  eta_end         DATETIME NOT NULL,
  planned_arrival DATETIME NOT NULL,
  actual_arrival  DATETIME NULL,
  completed_at    DATETIME NULL,
  result          ENUM('DELIVERED','FAILED') NULL,
  result_note     VARCHAR(255) NULL,
  cod_collected   DECIMAL(14,0) NOT NULL DEFAULT 0,
  proof_public_id VARCHAR(255) NULL,
  proof_format    VARCHAR(10) NULL,
  proof_uploaded_by INT NULL,
  proof_uploaded_at DATETIME NULL,
  active_order_id INT GENERATED ALWAYS AS (IF(completed_at IS NULL, order_id, NULL)) STORED,
  UNIQUE KEY uq_stop_active_order (active_order_id),
  UNIQUE KEY uq_stop_route_order (route_id, order_id),
  INDEX idx_stop_order (order_id),
  INDEX idx_stop_completed_result (completed_at, result),
  CONSTRAINT fk_stop_proof_user FOREIGN KEY (proof_uploaded_by) REFERENCES `user`(id) ON DELETE SET NULL,
  CONSTRAINT fk_stop_route FOREIGN KEY (route_id) REFERENCES route(id) ON DELETE CASCADE,
  CONSTRAINT fk_stop_order FOREIGN KEY (order_id) REFERENCES orders(id),
  UNIQUE KEY uq_route_seq (route_id, sequence)
);
CREATE TABLE delivery_stop_proof (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  stop_id          INT NOT NULL,
  proof_public_id  VARCHAR(255) NOT NULL,
  proof_format     VARCHAR(10) NOT NULL,
  uploaded_by      INT NULL,
  uploaded_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stop_proof_public_id (proof_public_id),
  INDEX idx_stop_proof_stop (stop_id, id),
  CONSTRAINT fk_delivery_stop_proof_stop FOREIGN KEY (stop_id) REFERENCES delivery_stop(id) ON DELETE CASCADE,
  CONSTRAINT fk_delivery_stop_proof_user FOREIGN KEY (uploaded_by) REFERENCES `user`(id) ON DELETE SET NULL
);

CREATE TABLE user_session (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_session_user (user_id),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE
);

CREATE TABLE user_notification_read (
  user_id INT NOT NULL,
  history_id INT NOT NULL,
  read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, history_id),
  CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE,
  CONSTRAINT fk_notification_history FOREIGN KEY (history_id) REFERENCES order_history(id) ON DELETE CASCADE
);
CREATE TABLE audit_event (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  method VARCHAR(10) NOT NULL,
  path VARCHAR(255) NOT NULL,
  details JSON NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_audit_created (created_at,id),
  INDEX idx_audit_user (user_id,created_at),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE SET NULL
);

CREATE TABLE maintenance_record (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_item_id INT NOT NULL,
  cycle_no INT NOT NULL,
  due_date DATE NOT NULL,
  completed_date DATE NOT NULL,
  recorded_by INT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_maintenance_cycle (order_item_id, cycle_no),
  CONSTRAINT fk_maintenance_item FOREIGN KEY (order_item_id) REFERENCES order_item(id) ON DELETE CASCADE,
  CONSTRAINT fk_maintenance_user FOREIGN KEY (recorded_by) REFERENCES `user`(id) ON DELETE SET NULL
);
CREATE TABLE maintenance_reminder_read (
  user_id INT NOT NULL,
  order_item_id INT NOT NULL,
  cycle_no INT NOT NULL,
  read_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, order_item_id, cycle_no),
  CONSTRAINT fk_maintenance_read_user FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE,
  CONSTRAINT fk_maintenance_read_item FOREIGN KEY (order_item_id) REFERENCES order_item(id) ON DELETE CASCADE
);

-- Cấu hình hệ thống động (có thể chỉnh sửa qua giao diện Quản lý / Admin)
CREATE TABLE IF NOT EXISTS system_setting (
  id INT PRIMARY KEY DEFAULT 1,
  shipping_fee INT NOT NULL DEFAULT 150000,
  free_ship_from INT NOT NULL DEFAULT 5000000,
  delivery_day_start VARCHAR(10) NOT NULL DEFAULT '08:00',
  delivery_day_end VARCHAR(10) NOT NULL DEFAULT '18:00',
  express_cutoff_time VARCHAR(5) NOT NULL DEFAULT '16:00',
  express_max_minutes INT NOT NULL DEFAULT 300,
  express_max_distance_km DECIMAL(7,2) NOT NULL DEFAULT 10.00,
  express_max_volume_m3 DECIMAL(7,4) NOT NULL DEFAULT 0.1000,
  express_max_weight_kg DECIMAL(8,3) NULL,
  shipping_base_distance_km DECIMAL(7,2) NOT NULL DEFAULT 2.00,
  shipping_base_fee INT NOT NULL DEFAULT 15000,
  shipping_per_km_fee INT NOT NULL DEFAULT 5000,
  shipping_free_distance_km DECIMAL(7,2) NOT NULL DEFAULT 20.00,
  shipping_first_band_end_km DECIMAL(7,2) NOT NULL DEFAULT 30.00,
  shipping_first_band_fee INT NOT NULL DEFAULT 150000,
  shipping_distance_step_km DECIMAL(7,2) NOT NULL DEFAULT 10.00,
  shipping_distance_step_fee INT NOT NULL DEFAULT 50000,
  shipping_express_fee INT NOT NULL DEFAULT 10000,
  shipping_rounding_increment INT NOT NULL DEFAULT 1000,
  shipping_volume_tiers JSON NULL,
  shipping_weight_fee_per_kg INT NULL,
  shipping_additional_delay_minutes INT NOT NULL DEFAULT 0,
  shipping_preparation_minutes INT NOT NULL DEFAULT 10,
  shipping_handover_minutes INT NOT NULL DEFAULT 5,
  shipping_fallback_speed_kmh DECIMAL(5,2) NOT NULL DEFAULT 25.00,
  shipping_rate_version INT NOT NULL DEFAULT 1,
  avg_speed_kmh DECIMAL(5,2) NOT NULL DEFAULT 30.00,
  road_factor DECIMAL(4,2) NOT NULL DEFAULT 1.35,
  weight_km DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  weight_time DECIMAL(4,2) NOT NULL DEFAULT 0.50,
  bank_name VARCHAR(120) NULL,
  bank_account_name VARCHAR(120) NULL,
  bank_account_number VARCHAR(60) NULL,
  bank_transfer_prefix VARCHAR(60) NOT NULL DEFAULT 'THONGVAN',
  warranty_contact VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO system_setting (id, shipping_fee, free_ship_from, delivery_day_start, delivery_day_end, avg_speed_kmh, road_factor, weight_km, weight_time, bank_name, bank_account_name, bank_account_number, bank_transfer_prefix, warranty_contact)
VALUES (1, 150000, 5000000, '08:00', '18:00', 30.00, 1.35, 1.00, 0.50, 'MB Bank', 'CUA HANG THONG VAN', '9999999999', 'THONGVAN', '0988 000 001 - CSKH Thông Vân')
ON DUPLICATE KEY UPDATE id=id;

CREATE TABLE shipping_rate_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  version INT NOT NULL,
  snapshot JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_shipping_rate_history_version (version)
);


-- OTP dùng một lần, được dọn sau khi hết hạn hoặc xác nhận thành công.
CREATE TABLE auth_otp (
  email VARCHAR(120) NOT NULL,
  purpose VARCHAR(20) NOT NULL,
  code CHAR(6) NOT NULL,
  expires_at DATETIME NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  PRIMARY KEY (email, purpose),
  INDEX idx_auth_otp_expiry (expires_at)
);

CREATE TABLE payment_support_request (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  customer_id INT NOT NULL,
  message VARCHAR(1000) NOT NULL,
  image_data MEDIUMBLOB NULL,
  image_mime VARCHAR(30) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_payment_support_order (order_id),
  CONSTRAINT fk_payment_support_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_payment_support_customer FOREIGN KEY (customer_id) REFERENCES customer(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE support_chat_message (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  sender_id INT NOT NULL,
  sender_role VARCHAR(32) NOT NULL,
  sender_name VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  attachment_url VARCHAR(1000) NULL,
  sent_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  edited_at DATETIME(6) NULL,
  deleted_at DATETIME(6) NULL,
  deleted_by INT NULL,
  CONSTRAINT fk_support_chat_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  CONSTRAINT fk_support_chat_sender FOREIGN KEY (sender_id) REFERENCES `user`(id) ON DELETE CASCADE,
  CONSTRAINT fk_support_chat_deleted_by FOREIGN KEY (deleted_by) REFERENCES `user`(id) ON DELETE SET NULL,
  INDEX idx_support_chat_thread (customer_id, id),
  INDEX idx_support_chat_latest (customer_id, sent_at),
  INDEX idx_support_chat_visible (customer_id, deleted_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE support_chat_read_state (
  user_id INT NOT NULL,
  customer_id INT NOT NULL,
  last_read_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  hidden_before_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, customer_id),
  CONSTRAINT fk_support_chat_read_user FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE,
  CONSTRAINT fk_support_chat_read_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  INDEX idx_support_chat_read_customer (customer_id, last_read_message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE business_expense (id INT AUTO_INCREMENT PRIMARY KEY, expense_date DATE NOT NULL, category VARCHAR(80) NOT NULL, description VARCHAR(255) NOT NULL, amount DECIMAL(14,0) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_business_expense_date (expense_date));

-- Cancel unpaid out-of-province PayOS orders after their 30-minute QR expires.
DELIMITER $$
CREATE PROCEDURE cancel_expired_external_payos_orders()
BEGIN
  DECLARE finished TINYINT DEFAULT 0;
  DECLARE current_order_id INT;
  DECLARE has_reserved_stock TINYINT DEFAULT 0;
  DECLARE current_status VARCHAR(30);
  DECLARE expired_orders CURSOR FOR
    SELECT id, client_request_id IS NOT NULL FROM orders
    WHERE delivery_region = 'OUTSIDE'
      AND external_shipping_status = 'AWAITING_PAYMENT'
      AND payment_method = 'PAYOS'
      AND payment_status = 'PENDING'
      AND status IN ('PENDING','CONFIRMED','READY','SCHEDULED')
      AND payos_order_code IS NOT NULL
      AND payos_expires_at IS NOT NULL
      AND payos_expires_at <= CURRENT_TIMESTAMP;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET finished = 1;

  OPEN expired_orders;
  expire_loop: LOOP
    FETCH expired_orders INTO current_order_id, has_reserved_stock;
    IF finished = 1 THEN LEAVE expire_loop; END IF;
    START TRANSACTION;
    SET current_status = NULL;
    SELECT status INTO current_status FROM orders WHERE id = current_order_id FOR UPDATE;
    IF current_status IN ('PENDING','CONFIRMED','READY','SCHEDULED') THEN
      UPDATE orders SET status = 'CANCELLED'
      WHERE id = current_order_id
        AND delivery_region = 'OUTSIDE'
        AND external_shipping_status = 'AWAITING_PAYMENT'
        AND payment_method = 'PAYOS'
        AND payment_status = 'PENDING'
        AND payos_expires_at <= CURRENT_TIMESTAMP
        AND status = current_status;
      IF ROW_COUNT() = 1 THEN
        IF has_reserved_stock = 1 THEN
          UPDATE product p
          JOIN (SELECT product_id, SUM(quantity) quantity FROM order_item WHERE order_id = current_order_id GROUP BY product_id) items ON items.product_id = p.id
          SET p.stock = p.stock + items.quantity;
        END IF;
        INSERT INTO order_history(order_id, event_type, from_value, to_value, note, actor)
        VALUES(current_order_id, 'STATUS', current_status, 'CANCELLED', 'Tự động huỷ sau 30 phút: yêu cầu thanh toán PayOS đã hết hạn', 'SYSTEM');
      END IF;
    END IF;
    COMMIT;
  END LOOP;
  CLOSE expired_orders;
END$$
CREATE EVENT ev_cancel_expired_external_payos
  ON SCHEDULE EVERY 1 MINUTE
  STARTS CURRENT_TIMESTAMP + INTERVAL 1 MINUTE
  DO CALL cancel_expired_external_payos_orders()$$
DELIMITER ;
