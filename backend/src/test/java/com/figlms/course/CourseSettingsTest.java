package com.figlms.course;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/** REQ-CRS-12..15: course options, sections, groups, role names and tags. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class CourseSettingsTest {

    static final String PASSWORD = "test-password";

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    ResultActions as(String user, MockHttpServletRequestBuilder request, String body) throws Exception {
        MockHttpServletRequestBuilder r = request.with(httpBasic(user, PASSWORD));
        return mvc.perform(body == null ? r : r.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    long engineering() throws Exception {
        for (JsonNode c : read(as("admin", get("/api/course/categories"), null))) {
            if (c.get("name").asText().equals("Engineering")) {
                return c.get("id").asLong();
            }
        }
        throw new AssertionError("no Engineering category");
    }

    // ---- REQ-CRS-12: options at creation and their defaults

    @Test
    void normal_aNewCourseTakesItsOptionsAndSections() throws Exception {
        as("admin", post("/api/course/courses"), """
                {"fullname":"Options","shortname":"OPT1","categoryId":%d,"startdate":"2027-02-01T00:00:00Z","showGrades":false,
                 "options":{"summary":" About it ","format":"WEEKS","numSections":2,"lang":"tr","newsItems":3,
                 "showActivityDates":false,"enableCompletion":false,"groupMode":"VISIBLE",
                 "roleNames":{"EDITING_TEACHER":"Instructor","STUDENT":" "},"tags":["ai","AI","  data "]}}""".formatted(engineering()))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.showGrades").value(false));
        as("admin", get("/api/course/courses/OPT1"), null)
                .andExpect(jsonPath("$.options.summary").value("About it"))
                .andExpect(jsonPath("$.options.format").value("WEEKS"))
                .andExpect(jsonPath("$.options.lang").value("tr"))
                .andExpect(jsonPath("$.options.newsItems").value(3))
                .andExpect(jsonPath("$.options.showActivityDates").value(false))
                .andExpect(jsonPath("$.options.enableCompletion").value(false))
                .andExpect(jsonPath("$.options.groupMode").value("VISIBLE"))
                .andExpect(jsonPath("$.options.roleNames.EDITING_TEACHER").value("Instructor"))
                .andExpect(jsonPath("$.options.roleNames.STUDENT").doesNotExist())
                .andExpect(jsonPath("$.options.tags.length()").value(2))
                .andExpect(jsonPath("$.contacts[0]").value("Instructor: Admin User"));
        JsonNode sections = read(as("admin", get("/api/course/courses/OPT1/sections"), null));
        assertThat(sections).hasSize(3);
        assertThat(sections.get(1).get("weekStart").asText()).isEqualTo("2027-02-01T00:00:00Z");
        assertThat(sections.get(2).get("weekStart").asText()).isEqualTo("2027-02-08T00:00:00Z");
    }

    @Test
    void boundary_withoutOptionsACourseGetsMoodleDefaults() throws Exception {
        as("admin", post("/api/course/courses"), """
                {"fullname":"Plain","shortname":"PLAIN1","categoryId":%d,"startdate":"2027-02-01T00:00:00Z"}""".formatted(engineering()))
                .andExpect(status().isCreated());
        as("admin", get("/api/course/courses/PLAIN1"), null)
                .andExpect(jsonPath("$.options.format").value("TOPICS"))
                .andExpect(jsonPath("$.options.newsItems").value(5))
                .andExpect(jsonPath("$.options.enableCompletion").value(true))
                .andExpect(jsonPath("$.options.groupMode").value("NONE"))
                .andExpect(jsonPath("$.options.lang").doesNotExist());
        as("admin", get("/api/course/courses/PLAIN1/sections"), null).andExpect(jsonPath("$.length()").value(5));
    }

    @Test
    void invalid_optionsOutsideTheirRangeAreRefused() throws Exception {
        String base = """
                {"fullname":"Bad","shortname":"BAD%s","categoryId":%d,"startdate":"2027-02-01T00:00:00Z","options":%s}""";
        long cat = engineering();
        as("admin", post("/api/course/courses"), base.formatted("1", cat, "{\"format\":\"SOCIAL\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_FORMAT"));
        as("admin", post("/api/course/courses"), base.formatted("2", cat, "{\"newsItems\":11}"))
                .andExpect(jsonPath("$.error").value("INVALID_NEWS_ITEMS"));
        as("admin", post("/api/course/courses"), base.formatted("3", cat, "{\"lang\":\"de\"}"))
                .andExpect(jsonPath("$.error").value("INVALID_LANGUAGE"));
        as("admin", post("/api/course/courses"), base.formatted("4", cat, "{\"numSections\":53}"))
                .andExpect(jsonPath("$.error").value("INVALID_SECTION_COUNT"));
        // A tag longer than Moodle's TAG_MAX_LENGTH is cut, not refused.
        as("admin", post("/api/course/courses"), base.formatted("5", cat, "{\"tags\":[\"" + "x".repeat(300) + "\"]}"))
                .andExpect(status().isCreated());
        as("admin", get("/api/course/courses/BAD5"), null).andExpect(jsonPath("$.options.tags[0]").value("x".repeat(255)));
    }

    // ---- editing a course after it was created

    @Test
    void normal_theTeacherEditsTheCourseAndItsTagsShowInTheCategories() throws Exception {
        as("teacher1", put("/api/course/courses/CS101"), """
                {"fullname":"Programming 1","options":{"summary":"Learn to program.","tags":["intro"],
                 "roleNames":{"EDITING_TEACHER":"Lecturer"}}}""")
                .andExpect(status().isOk()).andExpect(jsonPath("$.fullname").value("Programming 1"))
                .andExpect(jsonPath("$.shortname").value("CS101"));
        as("student1", get("/api/course/courses/CS101"), null)
                .andExpect(jsonPath("$.options.summary").value("Learn to program."))
                .andExpect(jsonPath("$.contacts[0]").value("Lecturer: Ayse Yilmaz"));
        JsonNode categories = read(as("student1", get("/api/course/categories"), null));
        List<String> tags = new ArrayList<>();
        categories.forEach(c -> c.get("courses").forEach(x -> {
            if (x.get("shortname").asText().equals("CS101")) {
                x.get("tags").forEach(t -> tags.add(t.asText()));
            }
        }));
        assertThat(tags).containsExactly("intro");
    }

    @Test
    void invalid_editingKeepsNamesUniqueAndDatesInOrder() throws Exception {
        as("teacher1", put("/api/course/courses/CS101"), "{\"shortname\":\"CS201\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("SHORTNAME_TAKEN"));
        as("teacher1", put("/api/course/courses/CS101"), "{\"startdate\":\"2027-02-01T00:00:00Z\",\"enddate\":\"2027-01-01T00:00:00Z\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("END_BEFORE_START"));
    }

    @Test
    void unauthorized_aStudentCannotEditTheCourse() throws Exception {
        as("student1", put("/api/course/courses/CS101"), "{\"fullname\":\"Mine\"}").andExpect(status().isForbidden());
    }

    // ---- REQ-CRS-13: sections

    @Test
    void normal_aHiddenSectionAndItsAssignmentAreInvisibleToStudents() throws Exception {
        as("teacher1", put("/api/course/courses/CS101/sections/2"), "{\"name\":\"Projects\",\"visible\":false}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Projects"));
        long id = read(as("teacher1", post("/api/assignment/courses/CS101/assignments"), "{\"name\":\"Secret\",\"section\":2}")
                .andExpect(status().isCreated())).get("id").asLong();

        assertThat(read(as("teacher1", get("/api/course/courses/CS101/sections"), null))).hasSize(5);
        assertThat(read(as("student1", get("/api/course/courses/CS101/sections"), null))).hasSize(4);
        as("teacher1", get("/api/assignment/assignments/" + id), null).andExpect(jsonPath("$.section").value(2));
        JsonNode list = read(as("student1", get("/api/assignment/courses/CS101/assignments"), null));
        list.forEach(a -> assertThat(a.get("name").asText()).isNotEqualTo("Secret"));
        as("student1", get("/api/assignment/assignments/" + id), null)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("NOT_AVAILABLE"));
    }

    @Test
    void boundary_onlyTheLastEmptySectionCanBeDeletedAndGeneralStaysVisible() throws Exception {
        as("teacher1", post("/api/course/courses/CS101/sections"), null)
                .andExpect(status().isCreated()).andExpect(jsonPath("$.section").value(5));
        as("teacher1", delete("/api/course/courses/CS101/sections/3"), null).andExpect(jsonPath("$.error").value("ONLY_LAST_SECTION"));
        as("teacher1", delete("/api/course/courses/CS101/sections/0"), null).andExpect(jsonPath("$.error").value("CANNOT_DELETE_GENERAL"));
        as("teacher1", put("/api/course/courses/CS101/sections/0"), "{\"visible\":false}")
                .andExpect(jsonPath("$.error").value("CANNOT_HIDE_GENERAL"));
        as("teacher1", post("/api/assignment/courses/CS101/assignments"), "{\"name\":\"Late work\",\"section\":5}")
                .andExpect(status().isCreated());
        as("teacher1", delete("/api/course/courses/CS101/sections/5"), null)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("SECTION_NOT_EMPTY"));
        as("teacher1", post("/api/assignment/courses/CS101/assignments"), "{\"name\":\"Nowhere\",\"section\":9}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("UNKNOWN_SECTION"));
        as("teacher1", post("/api/course/courses/CS101/sections"), null).andExpect(status().isCreated());
        as("teacher1", delete("/api/course/courses/CS101/sections/6"), null).andExpect(status().isNoContent());
    }

    @Test
    void unauthorized_aStudentCannotChangeSections() throws Exception {
        as("student1", post("/api/course/courses/CS101/sections"), null).andExpect(status().isForbidden());
        as("student1", put("/api/course/courses/CS101/sections/1"), "{\"name\":\"x\"}").andExpect(status().isForbidden());
    }

    // ---- REQ-CRS-14: groups

    long group(String name, String... members) throws Exception {
        long id = read(as("teacher1", post("/api/course/courses/CS101/groups"), "{\"name\":\"" + name + "\"}")
                .andExpect(status().isCreated())).get("id").asLong();
        as("teacher1", put("/api/course/courses/CS101/groups/" + id + "/members"),
                "{\"usernames\":[" + String.join(",", java.util.Arrays.stream(members).map(m -> "\"" + m + "\"").toList()) + "]}")
                .andExpect(status().isOk());
        return id;
    }

    @Test
    void normal_withSeparateGroupsANonEditingTeacherSeesOnlyTheirGroup() throws Exception {
        as("admin", post("/api/course/courses/CS101/enrolments"), "{\"username\":\"teacher2\",\"role\":\"TEACHER\"}")
                .andExpect(status().isCreated());
        long a = group("Group A", "student1", "student2", "teacher2");
        long b = group("Group B", "student3");
        as("teacher1", put("/api/course/courses/CS101"), "{\"options\":{\"groupMode\":\"SEPARATE\"}}").andExpect(status().isOk());

        long assignment = read(as("teacher1", get("/api/assignment/courses/CS101/assignments"), null)).get(0).get("id").asLong();
        assertThat(usernames(read(as("teacher2", get("/api/assignment/assignments/" + assignment + "/submissions"), null))))
                .containsExactlyInAnyOrder("student1", "student2");
        JsonNode report = read(as("teacher2", get("/api/grading/courses/CS101/report"), null));
        assertThat(usernames(report.get("students"))).containsExactlyInAnyOrder("student1", "student2");
        as("teacher2", get("/api/grading/courses/CS101/report?group=" + b), null)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("GROUP_NOT_ALLOWED"));
        assertThat(read(as("teacher2", get("/api/course/courses/CS101/groups"), null))).hasSize(1);

        // The editing teacher may access all groups; a group filter narrows the list.
        assertThat(usernames(read(as("teacher1", get("/api/course/courses/CS101/participants?group=" + b), null))))
                .containsExactly("student3");
        assertThat(read(as("teacher1", get("/api/assignment/assignments/" + assignment + "/submissions"), null))).hasSize(5);

        // Visible groups: everyone may look at every group.
        as("teacher1", put("/api/course/courses/CS101"), "{\"options\":{\"groupMode\":\"VISIBLE\"}}").andExpect(status().isOk());
        assertThat(read(as("teacher2", get("/api/grading/courses/CS101/report?group=" + b), null)).get("students")).hasSize(1);
        as("teacher1", get("/api/course/courses/CS101/participants"), null)
                .andExpect(jsonPath("$[?(@.username == 'student1')].groups[0]").value("Group A"));
        assertThat(a).isNotEqualTo(b);
    }

    @Test
    void invalid_groupNamesAreUniqueAndMembersMustBeParticipants() throws Exception {
        group("Lab", "student1");
        as("teacher1", post("/api/course/courses/CS101/groups"), "{\"name\":\" Lab \"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("GROUP_NAME_TAKEN"));
        as("teacher1", post("/api/course/courses/CS101/groups"), "{\"name\":\" \"}")
                .andExpect(jsonPath("$.error").value("GROUP_NAME_REQUIRED"));
        long id = group("Other");
        as("teacher1", put("/api/course/courses/CS101/groups/" + id + "/members"), "{\"usernames\":[\"teacher2\"]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("NOT_ENROLLED"));
        as("teacher1", delete("/api/course/courses/CS101/groups/" + id), null).andExpect(status().isNoContent());
        as("teacher1", put("/api/course/courses/CS201/groups/" + id), "{\"name\":\"x\"}").andExpect(status().isNotFound());
    }

    @Test
    void unauthorized_aStudentCannotManageGroups() throws Exception {
        as("student1", post("/api/course/courses/CS101/groups"), "{\"name\":\"Mine\"}").andExpect(status().isForbidden());
    }

    // ---- REQ-CRS-12: completion tracking off

    @Test
    void normal_withCompletionTrackingOffACompletedCourseNoLongerCountsAsComplete() throws Exception {
        as("student1", get("/api/advising/prerequisite-check?student=student1&course=CS201"), null)
                .andExpect(jsonPath("$.allowed").value(true));
        as("teacher1", put("/api/course/courses/CS101"), "{\"options\":{\"enableCompletion\":false}}").andExpect(status().isOk());
        as("student1", get("/api/advising/courses/CS101/completion/student1"), null)
                .andExpect(jsonPath("$.tracked").value(false)).andExpect(jsonPath("$.complete").value(false));
        as("student1", get("/api/advising/prerequisite-check?student=student1&course=CS201"), null)
                .andExpect(jsonPath("$.allowed").value(false));
    }

    static List<String> usernames(JsonNode rows) {
        List<String> names = new ArrayList<>();
        rows.forEach(r -> names.add(r.get("username").asText()));
        return names;
    }
}
