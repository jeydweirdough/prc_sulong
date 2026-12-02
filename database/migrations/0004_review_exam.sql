-- System exam backing POST /review/attempts (reference data, not sample content).
-- Review sets are built per learner from the review queue, so the pool is empty.
DO $do$
DECLARE
    v_exam uuid := sulong_uuid_v7();
    v_cfg  uuid := sulong_uuid_v7();
BEGIN
    INSERT INTO exams (id, title, description, mode, subject_id, status, current_config_id, sort_order, published_at)
    VALUES (v_exam, 'Recommended Review', 'Questions you answered incorrectly, spaced over time so they stick.',
            'review', NULL, 'published', v_cfg, 100, now());
    INSERT INTO exam_configs (id, exam_id, version, duration_seconds, item_count, passing_score, part_floor,
                              randomize_questions, randomize_choices, hints_enabled, feedback_policy, pool_rules)
    VALUES (v_cfg, v_exam, 1, NULL, 20, NULL, 50, true, false, true, 'immediate', '[]'::jsonb);
END $do$;
