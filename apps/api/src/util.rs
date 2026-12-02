//! Small shared helpers: learner-day time math, random tokens, hashing, content normalisation.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chrono::{DateTime, Datelike, Duration, FixedOffset, NaiveDate, Utc};
use rand::RngCore;
use sha2::{Digest, Sha256};

/// Learner-day clock. All "per day" rules (XP caps, streaks, goals, review due dates)
/// use the configured offset (Asia/Manila by default).
#[derive(Clone, Copy, Debug)]
pub struct Clock {
    offset: FixedOffset,
}

impl Clock {
    pub fn new(offset_minutes: i32) -> Self {
        Self {
            offset: FixedOffset::east_opt(offset_minutes * 60)
                .unwrap_or_else(|| FixedOffset::east_opt(8 * 3600).expect("valid offset")),
        }
    }

    pub fn local_date(&self, at: DateTime<Utc>) -> NaiveDate {
        at.with_timezone(&self.offset).date_naive()
    }

    pub fn today(&self) -> NaiveDate {
        self.local_date(Utc::now())
    }

    /// UTC instant at which the given local date starts.
    pub fn start_of(&self, day: NaiveDate) -> DateTime<Utc> {
        day.and_hms_opt(0, 0, 0)
            .expect("midnight")
            .and_local_timezone(self.offset)
            .single()
            .expect("fixed offset is unambiguous")
            .with_timezone(&Utc)
    }
}

/// Monday of the week containing `day`.
pub fn week_start(day: NaiveDate) -> NaiveDate {
    day - Duration::days(day.weekday().num_days_from_monday() as i64)
}

pub fn month_start(day: NaiveDate) -> NaiveDate {
    NaiveDate::from_ymd_opt(day.year(), day.month(), 1).expect("first of month")
}

pub fn next_month_start(day: NaiveDate) -> NaiveDate {
    let (y, m) = if day.month() == 12 {
        (day.year() + 1, 1)
    } else {
        (day.year(), day.month() + 1)
    };
    NaiveDate::from_ymd_opt(y, m, 1).expect("first of month")
}

/// 32 random bytes, base64url. Used for session, CSRF and email tokens.
pub fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn sha256_hex(input: &str) -> String {
    hex::encode(Sha256::digest(input.as_bytes()))
}

/// Constant-time string comparison (for CSRF tokens).
pub fn ct_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Normalised stem used for duplicate detection. Must match the SQL in migration 0003:
/// `lower(btrim(regexp_replace(stem, '\s+', ' ', 'g')))`.
pub fn normalize_stem(stem: &str) -> String {
    stem.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

pub fn content_hash(stem: &str) -> String {
    sha256_hex(&normalize_stem(stem))
}

pub fn round_pct(numer: i64, denom: i64) -> i32 {
    if denom <= 0 {
        0
    } else {
        ((numer as f64 / denom as f64) * 100.0).round() as i32
    }
}

pub fn is_valid_email(email: &str) -> bool {
    let email = email.trim();
    if email.len() > 254 || email.contains(char::is_whitespace) {
        return false;
    }
    match email.split_once('@') {
        Some((local, domain)) => {
            !local.is_empty()
                && domain.len() >= 3
                && domain.contains('.')
                && !domain.starts_with('.')
                && !domain.ends_with('.')
                && !domain.contains('@')
        }
        None => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn week_and_month_math() {
        let d = NaiveDate::from_ymd_opt(2026, 11, 29).unwrap(); // Sunday
        assert_eq!(
            week_start(d),
            NaiveDate::from_ymd_opt(2026, 11, 23).unwrap()
        );
        assert_eq!(
            month_start(d),
            NaiveDate::from_ymd_opt(2026, 11, 1).unwrap()
        );
        assert_eq!(
            next_month_start(NaiveDate::from_ymd_opt(2026, 12, 5).unwrap()),
            NaiveDate::from_ymd_opt(2027, 1, 1).unwrap()
        );
    }

    #[test]
    fn manila_day_boundary() {
        let c = Clock::new(480);
        let t = DateTime::parse_from_rfc3339("2026-11-29T16:30:00Z")
            .unwrap()
            .with_timezone(&Utc);
        assert_eq!(
            c.local_date(t),
            NaiveDate::from_ymd_opt(2026, 11, 30).unwrap()
        );
        assert_eq!(
            c.start_of(NaiveDate::from_ymd_opt(2026, 11, 30).unwrap())
                .to_rfc3339(),
            "2026-11-29T16:00:00+00:00"
        );
    }

    #[test]
    fn stem_normalisation_and_ct_eq() {
        assert_eq!(normalize_stem("  What  IS\n a noun? "), "what is a noun?");
        assert_eq!(content_hash("A  b"), content_hash("a b"));
        assert!(ct_eq("abc", "abc"));
        assert!(!ct_eq("abc", "abd"));
        assert!(!ct_eq("abc", "ab"));
    }

    #[test]
    fn email_validation() {
        assert!(is_valid_email("a@b.ph"));
        assert!(!is_valid_email("a@b"));
        assert!(!is_valid_email("ab.ph"));
        assert!(!is_valid_email("a b@c.ph"));
    }
}
