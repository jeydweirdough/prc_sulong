use chrono::NaiveDate;
use sqlx::{FromRow, PgExecutor};
use uuid::Uuid;

use crate::error::AppResult;

#[derive(Debug, Clone, Default, FromRow)]
pub struct ProfileRow {
    pub level: Option<String>,
    pub specialization_id: Option<Uuid>,
    pub specialization_name: Option<String>,
    pub target_exam_date: Option<NaiveDate>,
    pub daily_goal_size: String,
    pub leaderboard_opt_in: bool,
    pub setup_completed: bool,
}

pub async fn profile<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<ProfileRow> {
    let row: Option<ProfileRow> = sqlx::query_as(
        "SELECT p.level, p.specialization_id, s.name AS specialization_name, p.target_exam_date,
                p.daily_goal_size, p.leaderboard_opt_in, (p.setup_completed_at IS NOT NULL) AS setup_completed
         FROM learner_profiles p LEFT JOIN subjects s ON s.id = p.specialization_id
         WHERE p.user_id = $1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(row.unwrap_or(ProfileRow {
        daily_goal_size: "standard".into(),
        ..Default::default()
    }))
}

#[allow(clippy::too_many_arguments)]
pub async fn upsert_profile<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    level: Option<&str>,
    specialization_id: Option<Uuid>,
    target_exam_date: Option<NaiveDate>,
    daily_goal_size: &str,
    leaderboard_opt_in: bool,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO learner_profiles (user_id, level, specialization_id, target_exam_date, daily_goal_size,
                                       leaderboard_opt_in, setup_completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         ON CONFLICT (user_id) DO UPDATE SET
            level = EXCLUDED.level, specialization_id = EXCLUDED.specialization_id,
            target_exam_date = EXCLUDED.target_exam_date, daily_goal_size = EXCLUDED.daily_goal_size,
            leaderboard_opt_in = EXCLUDED.leaderboard_opt_in,
            setup_completed_at = COALESCE(learner_profiles.setup_completed_at, now()),
            updated_at = now()",
    )
    .bind(user_id)
    .bind(level)
    .bind(specialization_id)
    .bind(target_exam_date)
    .bind(daily_goal_size)
    .bind(leaderboard_opt_in)
    .execute(db)
    .await?;
    Ok(())
}
