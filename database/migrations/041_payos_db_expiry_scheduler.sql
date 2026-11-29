-- Chạy bằng tài khoản quản trị DB có quyền CREATE ROUTINE và EVENT.
-- Máy chủ MySQL phải bật event_scheduler=ON (xem README).
DROP EVENT IF EXISTS ev_cancel_expired_external_payos;
DROP PROCEDURE IF EXISTS cancel_expired_external_payos_orders;

DELIMITER $$
CREATE PROCEDURE cancel_expired_external_payos_orders()
BEGIN
  DECLARE finished TINYINT DEFAULT 0;
  DECLARE current_order_id INT;
  DECLARE has_reserved_stock TINYINT DEFAULT 0;
  DECLARE current_status VARCHAR(30);

  DECLARE expired_orders CURSOR FOR
    SELECT id, client_request_id IS NOT NULL
    FROM orders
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
    IF finished = 1 THEN
      LEAVE expire_loop;
    END IF;

    START TRANSACTION;
    SET current_status = NULL;
    SELECT status INTO current_status FROM orders WHERE id = current_order_id FOR UPDATE;

    IF current_status IN ('PENDING','CONFIRMED','READY','SCHEDULED') THEN
      UPDATE orders
      SET status = 'CANCELLED'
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
          JOIN (
            SELECT product_id, SUM(quantity) AS quantity
            FROM order_item
            WHERE order_id = current_order_id
            GROUP BY product_id
          ) items ON items.product_id = p.id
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
