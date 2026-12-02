-- LET catalog: subjects and topics (reference data).
-- Elementary = GenEd + ProfEd (+ optional specialization). Secondary = GenEd + ProfEd + major.

INSERT INTO subjects (code, name, kind, applies_elementary, applies_secondary, sort_order) VALUES
    ('GENED',   'General Education',      'gen_ed',         true, true, 1),
    ('PROFED',  'Professional Education', 'prof_ed',        true, true, 2),
    ('ENG',     'English',                'specialization', true, true, 10),
    ('FIL',     'Filipino',               'specialization', true, true, 11),
    ('MATH',    'Mathematics',            'specialization', true, true, 12),
    ('SCI',     'Science',                'specialization', true, true, 13),
    ('SOCSTUD', 'Social Studies',         'specialization', true, true, 14),
    ('VALUES',  'Values Education',       'specialization', true, true, 15),
    ('MAPEH',   'MAPEH',                  'specialization', true, true, 16),
    ('TLE',     'Technology and Livelihood Education', 'specialization', true, true, 17);

INSERT INTO topics (subject_id, code, name, sort_order)
SELECT s.id, t.code, t.name, t.ord
FROM (VALUES
    ('GENED',   'gened-english',     'English Communication', 1),
    ('GENED',   'gened-math',        'Mathematics', 2),
    ('GENED',   'gened-science',     'Science', 3),
    ('GENED',   'gened-socsci',      'Social Science and Philippine History', 4),
    ('GENED',   'gened-filipino',    'Filipino', 5),
    ('PROFED',  'profed-child',      'Child and Adolescent Development', 1),
    ('PROFED',  'profed-assessment', 'Assessment of Learning', 2),
    ('PROFED',  'profed-curriculum', 'Curriculum Development', 3),
    ('PROFED',  'profed-strategies', 'Principles and Strategies of Teaching', 4),
    ('ENG',     'eng-grammar',       'Grammar and Structure', 1),
    ('ENG',     'eng-literature',    'Literature', 2),
    ('ENG',     'eng-linguistics',   'Introduction to Linguistics', 3),
    ('ENG',     'eng-teaching',      'Teaching of Language Skills', 4),
    ('FIL',     'fil-gramatika',     'Gramatika at Retorika', 1),
    ('FIL',     'fil-panitikan',     'Panitikang Filipino', 2),
    ('FIL',     'fil-pagtuturo',     'Pagtuturo ng Filipino', 3),
    ('MATH',    'math-algebra',      'Algebra', 1),
    ('MATH',    'math-geometry',     'Geometry and Trigonometry', 2),
    ('MATH',    'math-statistics',   'Statistics and Probability', 3),
    ('SCI',     'sci-biology',       'Biology', 1),
    ('SCI',     'sci-chemistry',     'Chemistry', 2),
    ('SCI',     'sci-physics',       'Physics', 3),
    ('SOCSTUD', 'socstud-history',   'Philippine and World History', 1),
    ('SOCSTUD', 'socstud-economics', 'Economics', 2),
    ('SOCSTUD', 'socstud-geography', 'Geography', 3),
    ('VALUES',  'values-ethics',     'Ethics and Moral Philosophy', 1),
    ('VALUES',  'values-guidance',   'Guidance and Personhood Development', 2),
    ('MAPEH',   'mapeh-music',       'Music and Arts', 1),
    ('MAPEH',   'mapeh-pe',          'Physical Education', 2),
    ('MAPEH',   'mapeh-health',      'Health', 3),
    ('TLE',     'tle-home-economics','Home Economics', 1),
    ('TLE',     'tle-ict',           'Information and Communications Technology', 2),
    ('TLE',     'tle-agri-fishery',  'Agri-Fishery Arts', 3)
) AS t(subject_code, code, name, ord)
JOIN subjects s ON s.code = t.subject_code;
