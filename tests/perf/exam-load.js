// k6 load test: concurrent learners taking a practice exam.
// Run: k6 run -e BASE_URL=http://127.0.0.1:8080 tests/perf/exam-load.js
// Use a staging database only. It creates one learner account per virtual user.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = `${__ENV.BASE_URL || "http://127.0.0.1:8080"}/api/v1`;

export const options = {
  scenarios: {
    learners: { executor: "ramping-vus", startVUs: 0, stages: [
      { duration: "1m", target: 50 },
      { duration: "3m", target: 200 },
      { duration: "1m", target: 0 },
    ] },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:save_answer}": ["p(95)<200"],
    "http_req_duration{name:overview}": ["p(95)<400"],
  },
};

function csrf(jar) {
  const r = http.get(`${BASE}/auth/csrf`, { jar });
  return r.json("csrf_token");
}

export default function () {
  const jar = http.cookieJar();
  let token = csrf(jar);
  const headers = () => ({ "Content-Type": "application/json", "X-CSRF-Token": token });
  const email = `k6-${__VU}-${__ITER}-${Date.now()}@load.test`;

  http.post(`${BASE}/auth/sign-up`, JSON.stringify({ email, password: "load-test-password", display_name: "Load Test" }), { headers: headers(), jar });
  token = csrf(jar);
  const specs = http.get(`${BASE}/catalog/specializations`, { jar }).json();
  http.put(`${BASE}/me/profile`, JSON.stringify({
    level: "secondary", specialization_id: specs[0].id, target_exam_date: null,
    daily_goal_size: "standard", leaderboard_opt_in: false,
  }), { headers: headers(), jar });

  check(http.get(`${BASE}/me/overview`, { jar, tags: { name: "overview" } }), { "overview 200": (r) => r.status === 200 });

  const exams = http.get(`${BASE}/exams?mode=practice`, { jar }).json();
  if (!exams.length) return;
  const start = http.post(`${BASE}/exams/${exams[0].id}/attempts`, null, { headers: headers(), jar });
  if (!check(start, { "attempt started": (r) => r.status === 201 })) return;
  const attempt = start.json();

  for (const item of attempt.items) {
    const res = http.put(`${BASE}/attempts/${attempt.id}/items/${item.position}`,
      JSON.stringify({ selected_key: item.choices[0].key, op_id: crypto.randomUUID() }),
      { headers: headers(), jar, tags: { name: "save_answer" } });
    check(res, { "answer saved": (r) => r.status === 200 });
    sleep(Math.random() * 2);
  }
  check(http.post(`${BASE}/attempts/${attempt.id}/submit`, JSON.stringify({ op_id: crypto.randomUUID() }), { headers: headers(), jar }),
    { "submitted": (r) => r.status === 200 });
}
