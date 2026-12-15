package com.figlms.activity.internal;

import static com.figlms.Sql.instant;
import static com.figlms.Sql.nullableDouble;
import static com.figlms.Sql.nullableLong;
import static com.figlms.Sql.ts;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

/** The {@code act_*} tables of V15: activities, forum discussions and posts, quiz questions and attempts. */
@Repository
class ActivityRepository {

    record ActivityRow(long id, long courseId, ActivityType type, String name, String intro, boolean visible,
            String completion, String content, String externalUrl, Instant openAt, Instant closeAt,
            Integer timeLimitSeconds, Integer attemptsAllowed, Double gradeMax, Double gradePass,
            String gradingMethod, Long gradeItemId, long createdBy, Instant timeCreated, Instant timeModified) {

        String key() {
            return type.key(id);
        }
    }

    record DiscussionRow(long id, long activityId, String subject, long userId, Instant timeCreated,
            Instant timeModified) {
    }

    record PostRow(long id, long discussionId, Long parentId, long userId, String message, Instant timeCreated,
            Instant timeModified) {
    }

    record QuestionRow(long id, long activityId, int position, String type, String text, double points) {
    }

    record ChoiceRow(long id, long questionId, int position, String text, boolean correct) {
    }

    record AttemptRow(long id, long activityId, long userId, int attemptNumber, String state, Instant startedAt,
            Instant deadline, Instant finishedAt, Double points, Double grade, boolean autoFinished) {

        boolean finished() {
            return "FINISHED".equals(state);
        }
    }

    record AnswerRow(long attemptId, long questionId, Long choiceId, String textAnswer) {
    }

    private final JdbcClient jdbc;

    ActivityRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- activities

    long insert(ActivityRow r, Instant now) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("""
                INSERT INTO act_activity (course_id, type, name, intro, visible, completion, content, external_url,
                    open_at, close_at, time_limit_seconds, attempts_allowed, grade_max, grade_pass, grading_method,
                    created_by, time_created, time_modified)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(r.courseId(), r.type().name(), r.name(), r.intro(), r.visible(), r.completion(), r.content(),
                        r.externalUrl(), ts(r.openAt()), ts(r.closeAt()), r.timeLimitSeconds(), r.attemptsAllowed(),
                        r.gradeMax(), r.gradePass(), r.gradingMethod(), r.createdBy(), ts(now), ts(now))
                .update(keys, "id");
        return keys.getKey().longValue();
    }

    void update(ActivityRow r, Instant now) {
        jdbc.sql("""
                UPDATE act_activity SET name = ?, intro = ?, visible = ?, completion = ?, content = ?, external_url = ?,
                    open_at = ?, close_at = ?, time_limit_seconds = ?, attempts_allowed = ?, grade_max = ?,
                    grade_pass = ?, grading_method = ?, time_modified = ?
                WHERE id = ?""")
                .params(r.name(), r.intro(), r.visible(), r.completion(), r.content(), r.externalUrl(),
                        ts(r.openAt()), ts(r.closeAt()), r.timeLimitSeconds(), r.attemptsAllowed(), r.gradeMax(),
                        r.gradePass(), r.gradingMethod(), ts(now), r.id())
                .update();
    }

    void setGradeItem(long id, long itemId) {
        jdbc.sql("UPDATE act_activity SET grade_item_id = ? WHERE id = ?").params(itemId, id).update();
    }

    void delete(long id) {
        jdbc.sql("DELETE FROM act_activity WHERE id = ?").param(id).update();
    }

    Optional<ActivityRow> find(long id) {
        return jdbc.sql("SELECT * FROM act_activity WHERE id = ?").param(id).query(ActivityRepository::activity).optional();
    }

    List<ActivityRow> inCourse(long courseId) {
        return jdbc.sql("SELECT * FROM act_activity WHERE course_id = ? ORDER BY id").param(courseId)
                .query(ActivityRepository::activity).list();
    }

    // ---- forum

    long insertDiscussion(long activityId, String subject, long userId, Instant now) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO act_forum_discussion (activity_id, subject, user_id, time_created, time_modified) VALUES (?, ?, ?, ?, ?)")
                .params(activityId, subject, userId, ts(now), ts(now)).update(keys, "id");
        return keys.getKey().longValue();
    }

    Optional<DiscussionRow> discussion(long id) {
        return jdbc.sql("SELECT * FROM act_forum_discussion WHERE id = ?").param(id)
                .query(ActivityRepository::discussion).optional();
    }

    /** Discussions of a forum, the one with the newest post first (Moodle's default order). */
    List<DiscussionRow> discussions(long activityId) {
        return jdbc.sql("SELECT * FROM act_forum_discussion WHERE activity_id = ? ORDER BY time_modified DESC, id DESC")
                .param(activityId).query(ActivityRepository::discussion).list();
    }

    void touchDiscussion(long id, Instant now) {
        jdbc.sql("UPDATE act_forum_discussion SET time_modified = ? WHERE id = ?").params(ts(now), id).update();
    }

    void renameDiscussion(long id, String subject) {
        jdbc.sql("UPDATE act_forum_discussion SET subject = ? WHERE id = ?").params(subject, id).update();
    }

    void deleteDiscussion(long id) {
        jdbc.sql("DELETE FROM act_forum_discussion WHERE id = ?").param(id).update();
    }

    long insertPost(long discussionId, Long parentId, long userId, String message, Instant now) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO act_forum_post (discussion_id, parent_id, user_id, message, time_created, time_modified) VALUES (?, ?, ?, ?, ?, ?)")
                .params(discussionId, parentId, userId, message, ts(now), ts(now)).update(keys, "id");
        return keys.getKey().longValue();
    }

    Optional<PostRow> post(long id) {
        return jdbc.sql("SELECT * FROM act_forum_post WHERE id = ?").param(id).query(ActivityRepository::post).optional();
    }

    List<PostRow> posts(long discussionId) {
        return jdbc.sql("SELECT * FROM act_forum_post WHERE discussion_id = ? ORDER BY time_created, id").param(discussionId)
                .query(ActivityRepository::post).list();
    }

    int replyCount(long discussionId) {
        return jdbc.sql("SELECT COUNT(*) FROM act_forum_post WHERE discussion_id = ? AND parent_id IS NOT NULL")
                .param(discussionId).query(Integer.class).single();
    }

    boolean hasReplies(long postId) {
        return jdbc.sql("SELECT COUNT(*) FROM act_forum_post WHERE parent_id = ?").param(postId).query(Integer.class).single() > 0;
    }

    void updatePost(long id, String message, Instant now) {
        jdbc.sql("UPDATE act_forum_post SET message = ?, time_modified = ? WHERE id = ?").params(message, ts(now), id).update();
    }

    void deletePost(long id) {
        jdbc.sql("DELETE FROM act_forum_post WHERE id = ?").param(id).update();
    }

    /** Users who wrote in a discussion, for notifications. */
    List<Long> postersIn(long discussionId) {
        return jdbc.sql("SELECT DISTINCT user_id FROM act_forum_post WHERE discussion_id = ?").param(discussionId)
                .query(Long.class).list();
    }

    // ---- quiz questions

    List<QuestionRow> questions(long activityId) {
        return jdbc.sql("SELECT * FROM act_quiz_question WHERE activity_id = ? ORDER BY position").param(activityId)
                .query((rs, n) -> new QuestionRow(rs.getLong("id"), rs.getLong("activity_id"), rs.getInt("position"),
                        rs.getString("type"), rs.getString("text"), rs.getDouble("points")))
                .list();
    }

    List<ChoiceRow> choices(long activityId) {
        return jdbc.sql("""
                SELECT c.* FROM act_quiz_choice c JOIN act_quiz_question q ON q.id = c.question_id
                WHERE q.activity_id = ? ORDER BY c.question_id, c.position""").param(activityId)
                .query((rs, n) -> new ChoiceRow(rs.getLong("id"), rs.getLong("question_id"), rs.getInt("position"),
                        rs.getString("text"), rs.getBoolean("correct")))
                .list();
    }

    void deleteQuestions(long activityId) {
        jdbc.sql("DELETE FROM act_quiz_question WHERE activity_id = ?").param(activityId).update();
    }

    long insertQuestion(long activityId, int position, String type, String text, double points) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO act_quiz_question (activity_id, position, type, text, points) VALUES (?, ?, ?, ?, ?)")
                .params(activityId, position, type, text, points).update(keys, "id");
        return keys.getKey().longValue();
    }

    void insertChoice(long questionId, int position, String text, boolean correct) {
        jdbc.sql("INSERT INTO act_quiz_choice (question_id, position, text, correct) VALUES (?, ?, ?, ?)")
                .params(questionId, position, text, correct).update();
    }

    // ---- quiz attempts

    List<AttemptRow> attempts(long activityId, long userId) {
        return jdbc.sql("SELECT * FROM act_quiz_attempt WHERE activity_id = ? AND user_id = ? ORDER BY attempt_number")
                .params(activityId, userId).query(ActivityRepository::attempt).list();
    }

    List<AttemptRow> allAttempts(long activityId) {
        return jdbc.sql("SELECT * FROM act_quiz_attempt WHERE activity_id = ? ORDER BY user_id, attempt_number")
                .param(activityId).query(ActivityRepository::attempt).list();
    }

    boolean hasAttempts(long activityId) {
        return jdbc.sql("SELECT COUNT(*) FROM act_quiz_attempt WHERE activity_id = ?").param(activityId)
                .query(Integer.class).single() > 0;
    }

    Optional<AttemptRow> attempt(long id) {
        return jdbc.sql("SELECT * FROM act_quiz_attempt WHERE id = ?").param(id).query(ActivityRepository::attempt).optional();
    }

    long insertAttempt(long activityId, long userId, int number, Instant startedAt, Instant deadline) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO act_quiz_attempt (activity_id, user_id, attempt_number, state, started_at, deadline) VALUES (?, ?, ?, 'IN_PROGRESS', ?, ?)")
                .params(activityId, userId, number, ts(startedAt), ts(deadline)).update(keys, "id");
        return keys.getKey().longValue();
    }

    /** Finishes an attempt that is still in progress; false when another call finished it first. */
    boolean finishAttempt(long id, Instant finishedAt, double points, double grade, boolean auto) {
        return jdbc.sql("UPDATE act_quiz_attempt SET state = 'FINISHED', finished_at = ?, points = ?, grade = ?, auto_finished = ? WHERE id = ? AND state = 'IN_PROGRESS'")
                .params(ts(finishedAt), points, grade, auto, id).update() == 1;
    }

    void setAttemptGrade(long id, double grade) {
        jdbc.sql("UPDATE act_quiz_attempt SET grade = ? WHERE id = ?").params(grade, id).update();
    }

    List<AnswerRow> answers(long attemptId) {
        return jdbc.sql("SELECT * FROM act_quiz_answer WHERE attempt_id = ?").param(attemptId)
                .query((rs, n) -> new AnswerRow(rs.getLong("attempt_id"), rs.getLong("question_id"),
                        nullableLong(rs, "choice_id"), rs.getString("text_answer")))
                .list();
    }

    void saveAnswer(long attemptId, long questionId, Long choiceId, String text) {
        jdbc.sql("DELETE FROM act_quiz_answer WHERE attempt_id = ? AND question_id = ?").params(attemptId, questionId).update();
        if (choiceId != null || (text != null && !text.isBlank())) {
            jdbc.sql("INSERT INTO act_quiz_answer (attempt_id, question_id, choice_id, text_answer) VALUES (?, ?, ?, ?)")
                    .params(attemptId, questionId, choiceId, text).update();
        }
    }

    // ---- mapping

    private static ActivityRow activity(ResultSet rs, int n) throws SQLException {
        return new ActivityRow(rs.getLong("id"), rs.getLong("course_id"), ActivityType.valueOf(rs.getString("type")),
                rs.getString("name"), rs.getString("intro"), rs.getBoolean("visible"), rs.getString("completion"),
                rs.getString("content"), rs.getString("external_url"), instant(rs, "open_at"), instant(rs, "close_at"),
                nullableInt(rs, "time_limit_seconds"), nullableInt(rs, "attempts_allowed"),
                nullableDouble(rs, "grade_max"), nullableDouble(rs, "grade_pass"), rs.getString("grading_method"),
                nullableLong(rs, "grade_item_id"), rs.getLong("created_by"), instant(rs, "time_created"),
                instant(rs, "time_modified"));
    }

    private static DiscussionRow discussion(ResultSet rs, int n) throws SQLException {
        return new DiscussionRow(rs.getLong("id"), rs.getLong("activity_id"), rs.getString("subject"),
                rs.getLong("user_id"), instant(rs, "time_created"), instant(rs, "time_modified"));
    }

    private static PostRow post(ResultSet rs, int n) throws SQLException {
        return new PostRow(rs.getLong("id"), rs.getLong("discussion_id"), nullableLong(rs, "parent_id"),
                rs.getLong("user_id"), rs.getString("message"), instant(rs, "time_created"), instant(rs, "time_modified"));
    }

    private static AttemptRow attempt(ResultSet rs, int n) throws SQLException {
        return new AttemptRow(rs.getLong("id"), rs.getLong("activity_id"), rs.getLong("user_id"),
                rs.getInt("attempt_number"), rs.getString("state"), instant(rs, "started_at"), instant(rs, "deadline"),
                instant(rs, "finished_at"), nullableDouble(rs, "points"), nullableDouble(rs, "grade"),
                rs.getBoolean("auto_finished"));
    }

    private static Integer nullableInt(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }
}
