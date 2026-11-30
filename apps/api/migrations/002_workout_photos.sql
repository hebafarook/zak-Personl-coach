CREATE TABLE IF NOT EXISTS workout_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workout_id uuid NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  mime_type text NOT NULL,
  image bytea NOT NULL,
  provider text NOT NULL,
  extracted jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workout_photos_workout_idx ON workout_photos(workout_id);
