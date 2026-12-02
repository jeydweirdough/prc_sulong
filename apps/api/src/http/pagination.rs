//! Cursor pagination on `(created_at, id)` (or any timestamp + uuid key), newest first.
//! Cursor = base64url("{unix_micros}:{uuid}").

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

#[derive(Debug, Default, Deserialize, IntoParams)]
pub struct PageParams {
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Page<T> {
    pub items: Vec<T>,
    pub next_cursor: Option<String>,
}

#[derive(Debug, Clone, Copy)]
pub struct Cursor {
    pub at: DateTime<Utc>,
    pub id: Uuid,
}

impl Cursor {
    pub fn encode(&self) -> String {
        URL_SAFE_NO_PAD.encode(format!("{}:{}", self.at.timestamp_micros(), self.id))
    }

    pub fn decode(s: &str) -> AppResult<Self> {
        let bad = || AppError::field("cursor", "Invalid cursor.");
        let raw = URL_SAFE_NO_PAD.decode(s.trim()).map_err(|_| bad())?;
        let raw = String::from_utf8(raw).map_err(|_| bad())?;
        let (micros, id) = raw.split_once(':').ok_or_else(bad)?;
        let micros: i64 = micros.parse().map_err(|_| bad())?;
        Ok(Cursor {
            at: DateTime::from_timestamp_micros(micros).ok_or_else(bad)?,
            id: Uuid::parse_str(id).map_err(|_| bad())?,
        })
    }
}

impl PageParams {
    pub fn limit(&self) -> i64 {
        self.limit.unwrap_or(25).clamp(1, 100)
    }

    pub fn cursor(&self) -> AppResult<Option<Cursor>> {
        match self.cursor.as_deref().map(str::trim) {
            None | Some("") => Ok(None),
            Some(c) => Cursor::decode(c).map(Some),
        }
    }

    /// Bind helpers for SQL of the form
    /// `AND ($n::timestamptz IS NULL OR (col_at, id) < ($n, $n+1))`.
    pub fn cursor_parts(&self) -> AppResult<(Option<DateTime<Utc>>, Option<Uuid>)> {
        Ok(match self.cursor()? {
            Some(c) => (Some(c.at), Some(c.id)),
            None => (None, None),
        })
    }

    /// Rows must have been fetched with `LIMIT limit + 1`.
    pub fn page<T>(&self, mut rows: Vec<T>, key: impl Fn(&T) -> (DateTime<Utc>, Uuid)) -> Page<T> {
        let limit = self.limit() as usize;
        let next_cursor = if rows.len() > limit {
            rows.truncate(limit);
            rows.last().map(|r| {
                let (at, id) = key(r);
                Cursor { at, id }.encode()
            })
        } else {
            None
        };
        Page {
            items: rows,
            next_cursor,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cursor_roundtrip_and_paging() {
        let c = Cursor {
            at: Utc::now(),
            id: Uuid::now_v7(),
        };
        let d = Cursor::decode(&c.encode()).unwrap();
        assert_eq!(d.id, c.id);
        assert_eq!(d.at.timestamp_micros(), c.at.timestamp_micros());
        assert!(Cursor::decode("not-a-cursor").is_err());

        let p = PageParams {
            cursor: None,
            limit: Some(2),
        };
        let rows: Vec<(DateTime<Utc>, Uuid)> =
            (0..3).map(|_| (Utc::now(), Uuid::now_v7())).collect();
        let page = p.page(rows, |r| *r);
        assert_eq!(page.items.len(), 2);
        assert!(page.next_cursor.is_some());
        assert_eq!(
            PageParams {
                cursor: None,
                limit: Some(1000)
            }
            .limit(),
            100
        );
    }
}
