package com.figlms.course.internal;

import static com.figlms.Sql.ts;

import com.figlms.course.api.GroupMode;
import com.figlms.identity.api.Role;
import java.time.Instant;
import java.util.Collection;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

/** The course settings beyond names and dates, sections, groups, role names and tags (V12, REQ-CRS-12..15). */
@Repository
class CourseStructureRepository {

    /** The settings of Moodle's course form that V12 adds. */
    record OptionsRow(String summary, String format, String lang, int newsItems, boolean showActivityDates,
            boolean enableCompletion, GroupMode groupMode) {
    }

    record SectionRow(long id, long courseId, int section, String name, String summary, boolean visible) {
    }

    record GroupRow(long id, long courseId, String name, String description) {
    }

    private final JdbcClient jdbc;

    CourseStructureRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- course options and core fields

    Optional<OptionsRow> options(long courseId) {
        return jdbc.sql("""
                        SELECT summary, format, lang, news_items, show_activity_dates, enable_completion, group_mode
                        FROM crs_course WHERE id = ?""")
                .param(courseId)
                .query((rs, n) -> new OptionsRow(rs.getString("summary"), rs.getString("format"), rs.getString("lang"),
                        rs.getInt("news_items"), rs.getBoolean("show_activity_dates"), rs.getBoolean("enable_completion"),
                        GroupMode.valueOf(rs.getString("group_mode"))))
                .optional();
    }

    void setOptions(long courseId, OptionsRow o) {
        jdbc.sql("""
                        UPDATE crs_course SET summary = ?, format = ?, lang = ?, news_items = ?, show_activity_dates = ?,
                               enable_completion = ?, group_mode = ? WHERE id = ?""")
                .params(o.summary(), o.format(), o.lang(), o.newsItems(), o.showActivityDates(), o.enableCompletion(),
                        o.groupMode().name(), courseId)
                .update();
    }

    void updateCourse(long courseId, long categoryId, String fullname, String shortname, String idnumber, Instant start,
            Instant end, boolean visible, boolean showGrades) {
        jdbc.sql("""
                        UPDATE crs_course SET category_id = ?, fullname = ?, shortname = ?, idnumber = ?, startdate = ?,
                               enddate = ?, visible = ?, show_grades = ? WHERE id = ?""")
                .params(categoryId, fullname, shortname, idnumber, ts(start), ts(end), visible, showGrades, courseId)
                .update();
    }

    boolean shortnameTakenByOther(String shortname, long courseId) {
        return jdbc.sql("SELECT COUNT(*) FROM crs_course WHERE shortname = ? AND id <> ?").params(shortname, courseId)
                .query(Integer.class).single() > 0;
    }

    boolean idnumberTakenByOther(String idnumber, long courseId) {
        return jdbc.sql("SELECT COUNT(*) FROM crs_course WHERE idnumber = ? AND id <> ?").params(idnumber, courseId)
                .query(Integer.class).single() > 0;
    }

    // ---- role names and tags

    Map<Role, String> roleNames(long courseId) {
        Map<Role, String> names = new EnumMap<>(Role.class);
        jdbc.sql("SELECT role, name FROM crs_role_name WHERE course_id = ?").param(courseId)
                .query((rs, n) -> names.put(Role.valueOf(rs.getString("role")), rs.getString("name"))).list();
        return names;
    }

    void replaceRoleNames(long courseId, Map<Role, String> names) {
        jdbc.sql("DELETE FROM crs_role_name WHERE course_id = ?").param(courseId).update();
        names.forEach((role, name) -> jdbc.sql("INSERT INTO crs_role_name (course_id, role, name) VALUES (?, ?, ?)")
                .params(courseId, role.name(), name).update());
    }

    List<String> tags(long courseId) {
        return jdbc.sql("SELECT tag FROM crs_course_tag WHERE course_id = ? ORDER BY tag").param(courseId)
                .query(String.class).list();
    }

    /** Course id to its tags, for the courses of a category view. */
    Map<Long, Set<String>> tagsOf(Collection<Long> courseIds) {
        Map<Long, Set<String>> result = new java.util.HashMap<>();
        if (courseIds.isEmpty()) {
            return result;
        }
        jdbc.sql("SELECT course_id, tag FROM crs_course_tag WHERE course_id IN (:ids)").param("ids", courseIds)
                .query((rs, n) -> result.computeIfAbsent(rs.getLong("course_id"), k -> new TreeSet<>()).add(rs.getString("tag")))
                .list();
        return result;
    }

    void replaceTags(long courseId, Collection<String> tags) {
        jdbc.sql("DELETE FROM crs_course_tag WHERE course_id = ?").param(courseId).update();
        tags.forEach(tag -> jdbc.sql("INSERT INTO crs_course_tag (course_id, tag) VALUES (?, ?)").params(courseId, tag).update());
    }

    // ---- sections

    List<SectionRow> sections(long courseId) {
        return jdbc.sql("SELECT id, course_id, section, name, summary, visible FROM crs_section WHERE course_id = ? ORDER BY section")
                .param(courseId).query(CourseStructureRepository::section).list();
    }

    Optional<SectionRow> section(long courseId, int section) {
        return jdbc.sql("SELECT id, course_id, section, name, summary, visible FROM crs_section WHERE course_id = ? AND section = ?")
                .params(courseId, section).query(CourseStructureRepository::section).optional();
    }

    void insertSection(long courseId, int section) {
        jdbc.sql("INSERT INTO crs_section (course_id, section) VALUES (?, ?)").params(courseId, section).update();
    }

    void updateSection(long id, String name, String summary, boolean visible) {
        jdbc.sql("UPDATE crs_section SET name = ?, summary = ?, visible = ? WHERE id = ?").params(name, summary, visible, id)
                .update();
    }

    void deleteSection(long id) {
        jdbc.sql("DELETE FROM crs_section WHERE id = ?").param(id).update();
    }

    int itemsIn(long courseId, int section) {
        return jdbc.sql("SELECT COUNT(*) FROM crs_section_item WHERE course_id = ? AND section = ?").params(courseId, section)
                .query(Integer.class).single();
    }

    void place(long courseId, String activityKey, int section) {
        if (jdbc.sql("UPDATE crs_section_item SET course_id = ?, section = ? WHERE activity_key = ?")
                .params(courseId, section, activityKey).update() == 0) {
            jdbc.sql("INSERT INTO crs_section_item (activity_key, course_id, section) VALUES (?, ?, ?)")
                    .params(activityKey, courseId, section).update();
        }
    }

    Optional<Integer> sectionOf(String activityKey) {
        return jdbc.sql("SELECT section FROM crs_section_item WHERE activity_key = ?").param(activityKey)
                .query(Integer.class).optional();
    }

    private static SectionRow section(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new SectionRow(rs.getLong("id"), rs.getLong("course_id"), rs.getInt("section"), rs.getString("name"),
                rs.getString("summary"), rs.getBoolean("visible"));
    }

    // ---- groups

    List<GroupRow> groups(long courseId) {
        return jdbc.sql("SELECT id, course_id, name, description FROM crs_group WHERE course_id = ? ORDER BY name")
                .param(courseId).query(CourseStructureRepository::group).list();
    }

    Optional<GroupRow> group(long id) {
        return jdbc.sql("SELECT id, course_id, name, description FROM crs_group WHERE id = ?").param(id)
                .query(CourseStructureRepository::group).optional();
    }

    boolean groupNameTaken(long courseId, String name, long exceptId) {
        return jdbc.sql("SELECT COUNT(*) FROM crs_group WHERE course_id = ? AND name = ? AND id <> ?")
                .params(courseId, name, exceptId).query(Integer.class).single() > 0;
    }

    long insertGroup(long courseId, String name, String description) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO crs_group (course_id, name, description) VALUES (?, ?, ?)").params(courseId, name, description)
                .update(keys, "id");
        return keys.getKey().longValue();
    }

    void updateGroup(long id, String name, String description) {
        jdbc.sql("UPDATE crs_group SET name = ?, description = ? WHERE id = ?").params(name, description, id).update();
    }

    void deleteGroup(long id) {
        jdbc.sql("DELETE FROM crs_group_member WHERE group_id = ?").param(id).update();
        jdbc.sql("DELETE FROM crs_group WHERE id = ?").param(id).update();
    }

    Set<Long> members(long groupId) {
        return new TreeSet<>(jdbc.sql("SELECT user_id FROM crs_group_member WHERE group_id = ?").param(groupId)
                .query(Long.class).list());
    }

    void replaceMembers(long groupId, Collection<Long> userIds) {
        jdbc.sql("DELETE FROM crs_group_member WHERE group_id = ?").param(groupId).update();
        userIds.forEach(u -> jdbc.sql("INSERT INTO crs_group_member (group_id, user_id) VALUES (?, ?)").params(groupId, u).update());
    }

    /** The ids of the groups of a course that the user is a member of. */
    Set<Long> groupsOf(long courseId, long userId) {
        return new TreeSet<>(jdbc.sql("""
                        SELECT g.id FROM crs_group g JOIN crs_group_member m ON m.group_id = g.id
                        WHERE g.course_id = ? AND m.user_id = ?""")
                .params(courseId, userId).query(Long.class).list());
    }

    private static GroupRow group(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new GroupRow(rs.getLong("id"), rs.getLong("course_id"), rs.getString("name"), rs.getString("description"));
    }
}
