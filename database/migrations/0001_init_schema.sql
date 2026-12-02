-- Sulong schema v1. Enums are TEXT + CHECK so the runtime-query API maps them as plain strings.

-- UUID v7 generator (time-ordered). Portable to Postgres < 18 (Neon).
CREATE OR REPLACE FUNCTION sulong_uuid_v7() RETURNS uuid
LANGUAGE sql VOLATILE AS $fn$
  SELECT encode(
    set_bit(set_bit(
      overlay(uuid_send(gen_random_uuid())
              placing substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
              FROM 1 FOR 6),
      52, 1), 53, 1),
    'hex')::uuid
$fn$;

-- ---------------------------------------------------------------- identity
CREATE TABLE users (
    id                uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    email             text NOT NULL,
    display_name      text NOT NULL,
    password_hash     text NOT NULL,
    role              text NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'admin')),
    status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    email_verified_at timestamptz,
    last_seen_at      timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_email_lower CHECK (email = lower(email)),
    CONSTRAINT users_display_name_len CHECK (char_length(display_name) BETWEEN 1 AND 80)
);
CREATE UNIQUE INDEX users_email_key ON users (email);
CREATE INDEX users_role_created_idx ON users (role, created_at DESC, id DESC);
CREATE INDEX users_created_idx ON users (created_at DESC, id DESC);

CREATE TABLE sessions (
    id           uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash   text NOT NULL UNIQUE,          -- hex SHA-256 of the opaque cookie token
    csrf_token   text NOT NULL,                 -- double-submit token bound to this session
    user_agent   text,
    ip           text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE email_tokens (
    id         uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    purpose    text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_tokens_user_purpose_idx ON email_tokens (user_id, purpose, created_at DESC);

-- ---------------------------------------------------------------- catalog
CREATE TABLE subjects (
    id                 uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    code               text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_]{2,32}$'),
    name               text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    kind               text NOT NULL CHECK (kind IN ('gen_ed', 'prof_ed', 'specialization')),
    applies_elementary boolean NOT NULL DEFAULT true,
    applies_secondary  boolean NOT NULL DEFAULT true,
    status             text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
    sort_order         integer NOT NULL DEFAULT 0,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subjects_kind_idx ON subjects (kind, status);

CREATE TABLE topics (
    id         uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    subject_id uuid NOT NULL REFERENCES subjects (id) ON DELETE RESTRICT,
    code       text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9-]{2,64}$'),
    name       text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
    status     text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX topics_subject_idx ON topics (subject_id, sort_order);

CREATE TABLE competencies (
    id          uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    topic_id    uuid NOT NULL REFERENCES topics (id) ON DELETE RESTRICT,
    code        text NOT NULL CHECK (char_length(code) BETWEEN 1 AND 64),
    description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500),
    status      text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (topic_id, code)
);

-- ---------------------------------------------------------------- learner profile
CREATE TABLE learner_profiles (
    user_id            uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    level              text CHECK (level IN ('elementary', 'secondary')),
    specialization_id  uuid REFERENCES subjects (id) ON DELETE SET NULL,
    target_exam_date   date,
    daily_goal_size    text NOT NULL DEFAULT 'standard' CHECK (daily_goal_size IN ('light', 'standard', 'intensive')),
    leaderboard_opt_in boolean NOT NULL DEFAULT false,
    setup_completed_at timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX learner_profiles_leaderboard_idx ON learner_profiles (user_id) WHERE leaderboard_opt_in;

-- ---------------------------------------------------------------- question bank
CREATE TABLE questions (
    id                 uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    subject_id         uuid NOT NULL REFERENCES subjects (id) ON DELETE RESTRICT,
    topic_id           uuid NOT NULL REFERENCES topics (id) ON DELETE RESTRICT,
    competency_id      uuid REFERENCES competencies (id) ON DELETE SET NULL,
    difficulty         text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
    status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    current_version_id uuid,
    version_count      integer NOT NULL DEFAULT 0,
    created_by         uuid REFERENCES users (id) ON DELETE SET NULL,
    published_at       timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_list_idx ON questions (created_at DESC, id DESC);
CREATE INDEX questions_status_idx ON questions (status, created_at DESC, id DESC);
CREATE INDEX questions_subject_idx ON questions (subject_id, status, difficulty);
CREATE INDEX questions_topic_idx ON questions (topic_id, status, difficulty);

CREATE TABLE question_versions (
    id           uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    question_id  uuid NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
    version      integer NOT NULL CHECK (version >= 1),
    stem         text NOT NULL CHECK (char_length(stem) BETWEEN 1 AND 4000),
    choices      jsonb NOT NULL CHECK (jsonb_typeof(choices) = 'array' AND jsonb_array_length(choices) BETWEEN 2 AND 6),
    correct_key  text NOT NULL CHECK (correct_key ~ '^[A-F]$'),
    explanation  text NOT NULL DEFAULT '',
    hint         text,
    source       text,
    content_hash text NOT NULL,                 -- sha256(lower(collapsed whitespace stem))
    created_by   uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (question_id, version)
);
CREATE INDEX question_versions_hash_idx ON question_versions (content_hash);
CREATE INDEX question_versions_question_idx ON question_versions (question_id, version DESC);

ALTER TABLE questions
    ADD CONSTRAINT questions_current_version_fk
    FOREIGN KEY (current_version_id) REFERENCES question_versions (id) ON DELETE SET NULL
    DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE question_imports (
    id           uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    created_by   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'committed')),
    rows         jsonb NOT NULL,
    imported     integer NOT NULL DEFAULT 0,
    created_at   timestamptz NOT NULL DEFAULT now(),
    committed_at timestamptz
);

-- ---------------------------------------------------------------- exams
CREATE TABLE exams (
    id                uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    title             text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
    description       text NOT NULL DEFAULT '',
    mode              text NOT NULL CHECK (mode IN ('practice', 'challenge', 'mock_board', 'review')),
    subject_id        uuid REFERENCES subjects (id) ON DELETE RESTRICT,
    status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    current_config_id uuid,
    sort_order        integer NOT NULL DEFAULT 0,
    created_by        uuid REFERENCES users (id) ON DELETE SET NULL,
    published_at      timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exams_mode_status_idx ON exams (mode, status, sort_order);
CREATE INDEX exams_list_idx ON exams (created_at DESC, id DESC);

CREATE TABLE exam_configs (
    id                  uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    exam_id             uuid NOT NULL REFERENCES exams (id) ON DELETE CASCADE,
    version             integer NOT NULL CHECK (version >= 1),
    duration_seconds    integer CHECK (duration_seconds IS NULL OR duration_seconds BETWEEN 60 AND 43200),
    item_count          integer NOT NULL CHECK (item_count BETWEEN 1 AND 500),
    passing_score       integer CHECK (passing_score IS NULL OR passing_score BETWEEN 0 AND 100),
    part_floor          integer NOT NULL DEFAULT 50 CHECK (part_floor BETWEEN 0 AND 100),
    randomize_questions boolean NOT NULL DEFAULT true,
    randomize_choices   boolean NOT NULL DEFAULT false,
    hints_enabled       boolean NOT NULL DEFAULT false,
    feedback_policy     text NOT NULL CHECK (feedback_policy IN ('immediate', 'end', 'after_submit')),
    attempt_limit       integer CHECK (attempt_limit IS NULL OR attempt_limit >= 1),
    attempt_period      text CHECK (attempt_period IS NULL OR attempt_period IN ('day', 'week', 'month')),
    pool_rules          jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(pool_rules) = 'array'),
    created_by          uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (exam_id, version),
    CONSTRAINT exam_configs_limit_period CHECK ((attempt_limit IS NULL) = (attempt_period IS NULL))
);

ALTER TABLE exams
    ADD CONSTRAINT exams_current_config_fk
    FOREIGN KEY (current_config_id) REFERENCES exam_configs (id) ON DELETE SET NULL
    DEFERRABLE INITIALLY DEFERRED;

-- ---------------------------------------------------------------- attempts
CREATE TABLE attempts (
    id                    uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    user_id               uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    exam_id               uuid NOT NULL REFERENCES exams (id) ON DELETE RESTRICT,
    exam_config_id        uuid NOT NULL REFERENCES exam_configs (id) ON DELETE RESTRICT,
    mode                  text NOT NULL CHECK (mode IN ('practice', 'challenge', 'mock_board', 'review')),
    feedback_policy       text NOT NULL CHECK (feedback_policy IN ('immediate', 'end', 'after_submit')),
    hints_enabled         boolean NOT NULL DEFAULT false,
    passing_score         integer CHECK (passing_score IS NULL OR passing_score BETWEEN 0 AND 100),
    status                text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'expired')),
    source                text NOT NULL DEFAULT 'online' CHECK (source IN ('online', 'offline_sync')),
    started_at            timestamptz NOT NULL DEFAULT now(),
    deadline_at           timestamptz,
    submitted_at          timestamptz,
    current_position      integer NOT NULL DEFAULT 1 CHECK (current_position >= 1),
    total                 integer NOT NULL CHECK (total >= 1),
    correct_count         integer CHECK (correct_count IS NULL OR correct_count >= 0),
    score_pct             integer CHECK (score_pct IS NULL OR score_pct BETWEEN 0 AND 100),
    passed                boolean,
    duration_seconds_used integer CHECK (duration_seconds_used IS NULL OR duration_seconds_used >= 0),
    goals_completed       jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT attempts_deadline_after_start CHECK (deadline_at IS NULL OR deadline_at > started_at),
    CONSTRAINT attempts_finalized_fields CHECK (
        (status = 'in_progress' AND submitted_at IS NULL)
        OR (status <> 'in_progress' AND submitted_at IS NOT NULL AND score_pct IS NOT NULL))
);
CREATE INDEX attempts_user_list_idx ON attempts (user_id, started_at DESC, id DESC);
CREATE INDEX attempts_user_exam_idx ON attempts (user_id, exam_id, started_at);
CREATE INDEX attempts_list_idx ON attempts (started_at DESC, id DESC);
CREATE INDEX attempts_status_list_idx ON attempts (status, started_at DESC, id DESC);
CREATE INDEX attempts_exam_idx ON attempts (exam_id, started_at DESC);
CREATE INDEX attempts_overdue_idx ON attempts (deadline_at) WHERE status = 'in_progress' AND deadline_at IS NOT NULL;
-- Only one live timed (challenge or mock_board) attempt per learner.
CREATE UNIQUE INDEX attempts_one_live_timed ON attempts (user_id)
    WHERE status = 'in_progress' AND mode IN ('challenge', 'mock_board');

CREATE TABLE attempt_items (
    attempt_id          uuid NOT NULL REFERENCES attempts (id) ON DELETE CASCADE,
    position            integer NOT NULL CHECK (position >= 1),
    question_id         uuid NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
    question_version_id uuid NOT NULL REFERENCES question_versions (id) ON DELETE RESTRICT,
    subject_id          uuid NOT NULL REFERENCES subjects (id) ON DELETE RESTRICT,
    topic_id            uuid NOT NULL REFERENCES topics (id) ON DELETE RESTRICT,
    choice_order        text[] NOT NULL,         -- original choice keys in display order
    selected_key        text CHECK (selected_key IS NULL OR selected_key ~ '^[A-F]$'), -- original key
    marked              boolean NOT NULL DEFAULT false,
    is_correct          boolean,
    answered_at         timestamptz,
    PRIMARY KEY (attempt_id, position),
    UNIQUE (attempt_id, question_id)
);
CREATE INDEX attempt_items_question_idx ON attempt_items (question_id);
CREATE INDEX attempt_items_version_idx ON attempt_items (question_version_id);
CREATE INDEX attempt_items_topic_idx ON attempt_items (topic_id);

-- Stored responses for retried mutations (answer saves, submits, practice sync).
CREATE TABLE idempotency_keys (
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    op_id       uuid NOT NULL,
    scope       text NOT NULL,
    status_code integer NOT NULL,
    response    jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, op_id)
);
CREATE INDEX idempotency_keys_created_idx ON idempotency_keys (created_at);

-- ---------------------------------------------------------------- gamification
CREATE TABLE xp_config (
    event      text PRIMARY KEY CHECK (event IN ('correct_answer', 'daily_goal', 'weekly_goal', 'practice_complete',
                                                 'mock_pass', 'score_90_bonus', 'subject_mastery')),
    amount     integer NOT NULL CHECK (amount BETWEEN 0 AND 100000),
    daily_cap  integer CHECK (daily_cap IS NULL OR daily_cap >= 0),
    enabled    boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE xp_ledger (
    id              uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    event           text NOT NULL REFERENCES xp_config (event),
    amount          integer NOT NULL CHECK (amount >= 0),
    idempotency_key text NOT NULL UNIQUE,
    attempt_id      uuid REFERENCES attempts (id) ON DELETE SET NULL,
    ref_id          uuid,                       -- exam, goal or subject the event refers to
    local_date      date NOT NULL,              -- learner day (Asia/Manila)
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX xp_ledger_user_idx ON xp_ledger (user_id, created_at DESC);
CREATE INDEX xp_ledger_user_event_day_idx ON xp_ledger (user_id, event, local_date);
CREATE INDEX xp_ledger_attempt_idx ON xp_ledger (attempt_id);
CREATE INDEX xp_ledger_day_idx ON xp_ledger (local_date);

-- Append-only: forbid UPDATE and DELETE on the ledger.
CREATE OR REPLACE FUNCTION xp_ledger_append_only() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  RAISE EXCEPTION 'xp_ledger is append-only';
END $fn$;
CREATE TRIGGER xp_ledger_no_update BEFORE UPDATE OR DELETE ON xp_ledger
    FOR EACH ROW EXECUTE FUNCTION xp_ledger_append_only();

CREATE TABLE level_config (
    id         integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    base_xp    integer NOT NULL CHECK (base_xp BETWEEN 1 AND 1000000),
    growth_pct double precision NOT NULL CHECK (growth_pct BETWEEN 0 AND 500),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ranks (
    id         uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    name       text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 1 AND 60),
    min_xp     integer NOT NULL UNIQUE CHECK (min_xp >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE goal_definitions (
    id         uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    title      text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    period     text NOT NULL CHECK (period IN ('daily', 'weekly')),
    kind       text NOT NULL CHECK (kind IN ('answer_questions', 'review_incorrect', 'complete_practice',
                                            'complete_challenge', 'complete_mock', 'study_minutes')),
    target     integer NOT NULL CHECK (target BETWEEN 1 AND 100000),
    xp         integer NOT NULL CHECK (xp BETWEEN 0 AND 100000),
    active     boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX goal_definitions_period_idx ON goal_definitions (period, active, sort_order);

CREATE TABLE goal_progress (
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    goal_id      uuid NOT NULL REFERENCES goal_definitions (id) ON DELETE CASCADE,
    period_start date NOT NULL,
    progress     integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
    completed_at timestamptz,
    updated_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, goal_id, period_start)
);
CREATE INDEX goal_progress_user_period_idx ON goal_progress (user_id, period_start);

CREATE TABLE achievements (
    id          uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    code        text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]{2,64}$'),
    name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    description text NOT NULL DEFAULT '',
    requirement text NOT NULL DEFAULT '',
    criteria    jsonb NOT NULL CHECK (jsonb_typeof(criteria) = 'object'),
    active      boolean NOT NULL DEFAULT true,
    sort_order  integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_achievements (
    user_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    achievement_id uuid NOT NULL REFERENCES achievements (id) ON DELETE CASCADE,
    earned_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE rewards (
    id          uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    code        text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]{2,64}$'),
    name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    description text NOT NULL DEFAULT '',
    requirement text NOT NULL DEFAULT '',
    criteria    jsonb NOT NULL CHECK (jsonb_typeof(criteria) = 'object'),
    active      boolean NOT NULL DEFAULT true,
    sort_order  integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE study_days (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day        date NOT NULL,
    answers    integer NOT NULL DEFAULT 0 CHECK (answers >= 0),
    PRIMARY KEY (user_id, day)
);

-- ---------------------------------------------------------------- learning
CREATE TABLE review_queue (
    user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    question_id   uuid NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
    interval_days integer NOT NULL DEFAULT 1 CHECK (interval_days IN (1, 2, 4, 8, 16)),
    due_on        date NOT NULL,
    lapses        integer NOT NULL DEFAULT 0 CHECK (lapses >= 0),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, question_id)
);
CREATE INDEX review_queue_due_idx ON review_queue (user_id, due_on);

-- ---------------------------------------------------------------- comms
CREATE TABLE notifications (
    id         uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('goal_completed', 'achievement_earned', 'level_up', 'exam_expired', 'system')),
    title      text NOT NULL,
    body       text NOT NULL DEFAULT '',
    link       text,
    read_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;

CREATE TABLE announcements (
    id           uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
    body         text NOT NULL DEFAULT '',
    status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    published_at timestamptz,
    created_by   uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX announcements_status_idx ON announcements (status, published_at DESC);
CREATE INDEX announcements_list_idx ON announcements (created_at DESC, id DESC);

-- ---------------------------------------------------------------- ops
CREATE TABLE audit_logs (
    id          uuid PRIMARY KEY DEFAULT sulong_uuid_v7(),
    actor_id    uuid REFERENCES users (id) ON DELETE SET NULL,
    action      text NOT NULL,
    entity_type text NOT NULL,
    entity_id   text,
    before      jsonb,
    after       jsonb,
    ip          text,
    request_id  text,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_list_idx ON audit_logs (created_at DESC, id DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_id, created_at DESC, id DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, created_at DESC, id DESC);

CREATE TABLE system_settings (
    key        text PRIMARY KEY CHECK (key ~ '^[a-z0-9_.]{2,80}$'),
    value      jsonb NOT NULL,
    updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
