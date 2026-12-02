-- Reference configuration. Every value here is admin-editable; nothing is hardcoded in the API.

INSERT INTO xp_config (event, amount, daily_cap, enabled) VALUES
    ('correct_answer',     10,  500, true),   -- once per question per day, at most 500 XP/day
    ('daily_goal',         50, NULL, true),
    ('weekly_goal',       750, NULL, true),
    ('practice_complete', 100,  300, true),   -- at most 3 practice completions/day earn XP
    ('mock_pass',         300, NULL, true),
    ('score_90_bonus',    200, NULL, true),
    ('subject_mastery',   500, NULL, true);

INSERT INTO level_config (id, base_xp, growth_pct) VALUES (1, 100, 15);

INSERT INTO ranks (name, min_xp) VALUES
    ('Recruit', 0), ('Bronze', 1000), ('Silver', 3000), ('Gold', 5000),
    ('Emerald', 7000), ('Diamond', 15000), ('Master', 30000), ('Legend', 50000);

INSERT INTO goal_definitions (title, period, kind, target, xp, sort_order) VALUES
    ('Answer 20 questions',          'daily',  'answer_questions',   20,  50, 1),
    ('Review 5 incorrect answers',   'daily',  'review_incorrect',    5,  50, 2),
    ('Complete 1 practice set',      'daily',  'complete_practice',   1,  50, 3),
    ('Complete 1 Mock Board Exam',   'weekly', 'complete_mock',       1, 750, 1),
    ('Study for 120 minutes',        'weekly', 'study_minutes',     120, 750, 2);

INSERT INTO achievements (code, name, description, requirement, criteria, sort_order) VALUES
    ('first_answer',   'First Step',        'You answered your first question.',          'Answer 1 question',              '{"type":"answers_total","threshold":1}', 1),
    ('answers_100',    'Steady Learner',    'You answered 100 questions.',                'Answer 100 questions',           '{"type":"answers_total","threshold":100}', 2),
    ('first_practice', 'Warmed Up',         'You completed your first practice set.',     'Complete 1 practice set',        '{"type":"attempts_completed","mode":"practice","threshold":1}', 3),
    ('first_mock',     'Exam Ready Mindset','You finished your first Mock Board Exam.',   'Finish 1 Mock Board Exam',       '{"type":"attempts_completed","mode":"mock_board","threshold":1}', 4),
    ('mock_passed',    'Passed',            'You reached the passing mark in a Mock Board Exam.', 'Pass 1 Mock Board Exam', '{"type":"mock_passed","threshold":1}', 5),
    ('score_90',       'High Achiever',     'You scored 90% or higher in a timed exam.',  'Score 90% in a Challenge or Mock Board Exam', '{"type":"score_at_least","threshold":90}', 6),
    ('streak_7',       'Consistent',        'You studied for 7 days in a streak.',        'Reach a 7-day study streak',     '{"type":"streak_days","threshold":7}', 7);

INSERT INTO rewards (code, name, description, requirement, criteria, sort_order) VALUES
    ('badge_bronze',    'Bronze Badge',        'A profile badge for reaching Bronze rank.', 'Earn 1,000 XP',          '{"type":"total_xp","threshold":1000}', 1),
    ('theme_night',     'Night Study Theme',   'A calm dark theme for late study sessions.', 'Reach level 5',         '{"type":"level","threshold":5}', 2),
    ('frame_consistent','Consistency Frame',   'A profile frame for steady study habits.',   'Reach a 7-day streak',  '{"type":"streak_days","threshold":7}', 3),
    ('badge_gold',      'Gold Badge',          'A profile badge for reaching Gold rank.',    'Earn 5,000 XP',         '{"type":"total_xp","threshold":5000}', 4);

INSERT INTO system_settings (key, value) VALUES
    ('readiness.passing_mark', '75'),
    ('readiness.part_floor', '50'),
    ('readiness.mock_recency_decay', '0.8'),
    ('readiness.practice_weight', '0.25'),
    ('mastery.min_answers', '50'),
    ('mastery.accuracy_pct', '85'),
    ('review.set_size', '20');
