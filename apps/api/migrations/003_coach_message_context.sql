-- Keeps the in-workout coach conversation separate from the main ZAK chat.
ALTER TABLE coach_messages ADD COLUMN IF NOT EXISTS context text NOT NULL DEFAULT 'chat';
CREATE INDEX IF NOT EXISTS coach_messages_context_idx ON coach_messages(user_id, context);
