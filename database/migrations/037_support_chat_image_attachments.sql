ALTER TABLE support_chat_message
  ADD COLUMN attachment_url VARCHAR(1000) NULL AFTER body;
