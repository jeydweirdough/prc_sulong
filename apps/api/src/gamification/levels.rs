//! Level curve and ranks. XP needed for level n -> n+1 is `round(base_xp * (1 + growth_pct/100)^(n-1))`.

use serde::Serialize;
use utoipa::ToSchema;

#[derive(Clone, Copy, Debug)]
pub struct LevelConfig {
    pub base_xp: i64,
    pub growth_pct: f64,
}

impl Default for LevelConfig {
    fn default() -> Self {
        Self {
            base_xp: 100,
            growth_pct: 15.0,
        }
    }
}

const MAX_LEVEL: i32 = 1000;

pub fn xp_for_level(cfg: LevelConfig, level: i32) -> i64 {
    let n = (level.max(1) - 1) as f64;
    let v = (cfg.base_xp as f64) * (1.0 + cfg.growth_pct / 100.0).powf(n);
    (v.round() as i64).max(1)
}

#[derive(Clone, Debug, PartialEq, Serialize, ToSchema)]
pub struct LevelProgress {
    pub level: i32,
    pub xp_into_level: i64,
    pub xp_for_next_level: i64,
    pub xp_to_next_level: i64,
    pub next_level: i32,
}

pub fn progress(cfg: LevelConfig, total_xp: i64) -> LevelProgress {
    let mut level = 1;
    let mut remaining = total_xp.max(0);
    loop {
        let need = xp_for_level(cfg, level);
        if remaining < need || level >= MAX_LEVEL {
            return LevelProgress {
                level,
                xp_into_level: remaining,
                xp_for_next_level: need,
                xp_to_next_level: (need - remaining).max(0),
                next_level: level + 1,
            };
        }
        remaining -= need;
        level += 1;
    }
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct Rank {
    pub name: String,
    pub min_xp: i32,
}

/// Highest rank whose threshold is reached. `ranks` may be in any order.
pub fn rank_for(ranks: &[Rank], total_xp: i64) -> Option<&Rank> {
    ranks
        .iter()
        .filter(|r| (r.min_xp as i64) <= total_xp)
        .max_by_key(|r| r.min_xp)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn curve_matches_contract_formula() {
        let c = LevelConfig::default();
        assert_eq!(xp_for_level(c, 1), 100);
        assert_eq!(xp_for_level(c, 2), 115);
        assert_eq!(xp_for_level(c, 3), 132); // 132.25
        assert_eq!(xp_for_level(c, 4), 152); // 152.0875
    }

    #[test]
    fn progress_walks_levels() {
        let c = LevelConfig::default();
        assert_eq!(
            progress(c, 0),
            LevelProgress {
                level: 1,
                xp_into_level: 0,
                xp_for_next_level: 100,
                xp_to_next_level: 100,
                next_level: 2
            }
        );
        let p = progress(c, 100);
        assert_eq!((p.level, p.xp_into_level), (2, 0));
        let p = progress(c, 100 + 115 + 50);
        assert_eq!(
            (
                p.level,
                p.xp_into_level,
                p.xp_for_next_level,
                p.xp_to_next_level
            ),
            (3, 50, 132, 82)
        );
    }

    #[test]
    fn zero_growth_is_linear() {
        let c = LevelConfig {
            base_xp: 50,
            growth_pct: 0.0,
        };
        assert_eq!(progress(c, 500).level, 11);
    }

    #[test]
    fn rank_selection() {
        let ranks = vec![
            Rank {
                name: "Bronze".into(),
                min_xp: 1000,
            },
            Rank {
                name: "Recruit".into(),
                min_xp: 0,
            },
            Rank {
                name: "Silver".into(),
                min_xp: 3000,
            },
        ];
        assert_eq!(rank_for(&ranks, 0).unwrap().name, "Recruit");
        assert_eq!(rank_for(&ranks, 2999).unwrap().name, "Bronze");
        assert_eq!(rank_for(&ranks, 3350).unwrap().name, "Silver");
    }
}
