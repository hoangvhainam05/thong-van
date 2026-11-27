ALTER TABLE order_item ADD COLUMN unit_cost_snapshot DECIMAL(12,0) NULL;
CREATE TABLE business_expense (
 id INT AUTO_INCREMENT PRIMARY KEY,
 expense_date DATE NOT NULL,
 category VARCHAR(80) NOT NULL,
 description VARCHAR(255) NOT NULL,
 amount DECIMAL(14,0) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_business_expense_date (expense_date)
);
