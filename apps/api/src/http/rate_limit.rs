//! In-memory token bucket, keyed by e.g. `sign-in:{ip}:{email}`. Good enough for a single instance;
//! a multi-instance deployment should move this to Postgres or Redis.

use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, Instant},
};

pub struct RateLimiter {
    capacity: f64,
    refill_per_sec: f64,
    buckets: Mutex<HashMap<String, (f64, Instant)>>,
}

impl RateLimiter {
    /// `capacity` requests per `window_secs`, refilled continuously.
    pub fn new(capacity: u32, window_secs: u64) -> Self {
        Self {
            capacity: capacity as f64,
            refill_per_sec: capacity as f64 / window_secs as f64,
            buckets: Mutex::new(HashMap::new()),
        }
    }

    /// Returns true when the request is allowed (and consumes a token).
    pub fn check(&self, key: &str) -> bool {
        self.check_at(key, Instant::now())
    }

    fn check_at(&self, key: &str, now: Instant) -> bool {
        let mut map = match self.buckets.lock() {
            Ok(m) => m,
            Err(p) => p.into_inner(),
        };
        if map.len() > 50_000 {
            let full_after = Duration::from_secs_f64(self.capacity / self.refill_per_sec);
            map.retain(|_, (_, t)| now.duration_since(*t) < full_after);
        }
        let entry = map.entry(key.to_string()).or_insert((self.capacity, now));
        let elapsed = now.duration_since(entry.1).as_secs_f64();
        entry.0 = (entry.0 + elapsed * self.refill_per_sec).min(self.capacity);
        entry.1 = now;
        if entry.0 >= 1.0 {
            entry.0 -= 1.0;
            true
        } else {
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn five_per_minute_then_refills() {
        let rl = RateLimiter::new(5, 60);
        let t0 = Instant::now();
        for _ in 0..5 {
            assert!(rl.check_at("k", t0));
        }
        assert!(!rl.check_at("k", t0));
        assert!(rl.check_at("other", t0), "keys are independent");
        assert!(!rl.check_at("k", t0 + Duration::from_secs(5)));
        assert!(rl.check_at("k", t0 + Duration::from_secs(13)));
    }
}
