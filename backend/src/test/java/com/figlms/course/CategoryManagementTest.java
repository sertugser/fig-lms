package com.figlms.course;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import org.junit.jupiter.api.BeforeEach;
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

/** REQ-CRS-04 (categories), the course form checks of REQ-CRS-02 and the course page, through {@code /api/course}. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class CategoryManagementTest {

    static final String PASSWORD = CourseEnrolmentTest.PASSWORD;

    @Autowired
    MockMvc mvc;

    @Autowired
    TestClock clock;

    @Autowired
    ObjectMapper json;

    @BeforeEach
    void resetClock() {
        clock.reset();
    }

    private ResultActions as(String user, MockHttpServletRequestBuilder request, String body) throws Exception {
        request.with(httpBasic(user, PASSWORD));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request);
    }

    private long category(String body) throws Exception {
        String answer = as("admin", post("/api/course/categories"), body).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(answer).path("id").asLong();
    }

    @Test
    void normal_subcategoryGetsDepthAndPathFromItsParent() throws Exception {
        long parent = category("{\"name\":\"Faculty\"}");
        as("admin", post("/api/course/categories"), "{\"name\":\"Department\",\"parentId\":" + parent + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.depth").value(2))
                .andExpect(jsonPath("$.parentId").value(parent))
                .andExpect(jsonPath("$.path").value(org.hamcrest.Matchers.startsWith("/" + parent + "/")));
    }

    @Test
    void normal_aVisibleCategoryUnderAHiddenParentIsHidden() throws Exception {
        long hidden = category("{\"name\":\"Archive\",\"visible\":false}");
        as("admin", post("/api/course/categories"), "{\"name\":\"Old\",\"parentId\":" + hidden + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.visible").value(false))
                .andExpect(jsonPath("$.visibleOld").value(true));
    }

    @Test
    void invalid_categoryFormChecks() throws Exception {
        as("admin", post("/api/course/categories"), "{\"name\":\"  \"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("CATEGORY_NAME_REQUIRED"));
        as("admin", post("/api/course/categories"), "{\"name\":\"" + "x".repeat(256) + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("CATEGORY_TOO_LONG"));
        as("admin", post("/api/course/categories"), "{\"name\":\"A\",\"idnumber\":\"" + "x".repeat(101) + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("IDNUMBER_TOO_LONG"));
        category("{\"name\":\"A\",\"idnumber\":\"CAT-1\"}");
        as("admin", post("/api/course/categories"), "{\"name\":\"B\",\"idnumber\":\"CAT-1\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("CATEGORY_IDNUMBER_TAKEN"));
        as("admin", post("/api/course/categories"), "{\"name\":\"C\",\"parentId\":999999}")
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("UNKNOWN_CATEGORY"));
    }

    @Test
    void unauthorized_onlyTheAdministratorManagesCategories() throws Exception {
        long id = category("{\"name\":\"Mine\"}");
        as("teacher1", post("/api/course/categories"), "{\"name\":\"X\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("FORBIDDEN"));
        as("teacher1", put("/api/course/categories/" + id + "/parent"), "{\"parentId\":null}")
                .andExpect(status().isForbidden());
        as("student1", delete("/api/course/categories/" + id), null).andExpect(status().isForbidden());
    }

    @Test
    void normal_movingACategoryMovesItsSubtree() throws Exception {
        long a = category("{\"name\":\"A\"}");
        long b = category("{\"name\":\"B\",\"parentId\":" + a + "}");
        long c = category("{\"name\":\"C\",\"parentId\":" + b + "}");
        long target = category("{\"name\":\"Target\",\"visible\":false}");
        as("admin", put("/api/course/categories/" + b + "/parent"), "{\"parentId\":" + target + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.depth").value(2))
                .andExpect(jsonPath("$.path").value("/" + target + "/" + b))
                .andExpect(jsonPath("$.visible").value(false));
        as("admin", get("/api/course/categories/" + c), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.depth").value(3))
                .andExpect(jsonPath("$.path").value("/" + target + "/" + b + "/" + c))
                .andExpect(jsonPath("$.visible").value(false));
        // Back to the top: visible again, because its own setting is visible.
        as("admin", put("/api/course/categories/" + b + "/parent"), "{\"parentId\":null}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.depth").value(1))
                .andExpect(jsonPath("$.path").value("/" + b))
                .andExpect(jsonPath("$.visible").value(true));
    }

    @Test
    void invalid_aCategoryCannotMoveIntoItsOwnSubtree() throws Exception {
        long a = category("{\"name\":\"A\"}");
        long b = category("{\"name\":\"B\",\"parentId\":" + a + "}");
        as("admin", put("/api/course/categories/" + a + "/parent"), "{\"parentId\":" + b + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("CANNOT_MOVE_CATEGORY"));
        as("admin", put("/api/course/categories/" + a + "/parent"), "{\"parentId\":" + a + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("CANNOT_MOVE_CATEGORY"));
    }

    @Test
    void normal_deletingAnEmptyCategory() throws Exception {
        long id = category("{\"name\":\"Empty\"}");
        as("admin", delete("/api/course/categories/" + id), null).andExpect(status().isNoContent());
        as("admin", get("/api/course/categories/" + id), null)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("UNKNOWN_CATEGORY"));
    }

    @Test
    void boundary_aCategoryWithContentIsDeletedOnlyAfterMovingItsContent() throws Exception {
        long full = category("{\"name\":\"Full\"}");
        long sub = category("{\"name\":\"Sub\",\"parentId\":" + full + "}");
        long target = category("{\"name\":\"Target\"}");
        as("admin", post("/api/course/courses"), "{\"fullname\":\"Moved\",\"shortname\":\"MOVE1\",\"categoryId\":" + full
                + ",\"startdate\":\"2026-09-28T00:00:00Z\"}").andExpect(status().isCreated());

        as("admin", delete("/api/course/categories/" + full), null)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("CATEGORY_NOT_EMPTY"));
        as("admin", delete("/api/course/categories/" + full).param("moveContentTo", String.valueOf(sub)), null)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("CANNOT_MOVE_CATEGORY"));
        as("admin", delete("/api/course/categories/" + full).param("moveContentTo", String.valueOf(target)), null)
                .andExpect(status().isNoContent());

        as("admin", get("/api/course/courses/MOVE1"), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.course.categoryId").value(target));
        as("admin", get("/api/course/categories/" + sub), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.parentId").value(target))
                .andExpect(jsonPath("$.path").value("/" + target + "/" + sub));
    }

    @Test
    void normal_categoryViewHidesHiddenCategoriesFromStudentsButNotFromTheAdmin() throws Exception {
        long hidden = category("{\"name\":\"Hidden one\",\"visible\":false}");
        as("student1", get("/api/course/categories/" + hidden), null).andExpect(status().isNotFound());
        as("admin", get("/api/course/categories/" + hidden), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Hidden one"));
    }

    @Test
    void invalid_courseFormChecks() throws Exception {
        String start = ",\"startdate\":\"2026-09-28T00:00:00Z\"";
        as("admin", post("/api/course/courses"), "{\"fullname\":\" \",\"shortname\":\"X1\",\"categoryId\":1" + start + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("FULLNAME_REQUIRED"));
        as("admin", post("/api/course/courses"), "{\"fullname\":\"X\",\"categoryId\":1" + start + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("SHORTNAME_REQUIRED"));
        as("admin", post("/api/course/courses"), "{\"fullname\":\"X\",\"shortname\":\"" + "s".repeat(256)
                + "\",\"categoryId\":1" + start + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("FIELD_TOO_LONG"));
        as("admin", post("/api/course/courses"), "{\"fullname\":\"X\",\"shortname\":\"X1\"" + start + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("CATEGORY_REQUIRED"));
        as("admin", post("/api/course/courses"), "{\"fullname\":\"X\",\"shortname\":\"X1\",\"idnumber\":\"ID-X\","
                + "\"categoryId\":1" + start + "}").andExpect(status().isCreated());
        as("admin", post("/api/course/courses"), "{\"fullname\":\"Y\",\"shortname\":\"Y1\",\"idnumber\":\"ID-X\","
                + "\"categoryId\":1" + start + "}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("COURSE_IDNUMBER_TAKEN"));
    }

    @Test
    void unauthorized_onlyTheAdministratorCreatesCourses() throws Exception {
        as("teacher1", post("/api/course/courses"), "{\"fullname\":\"X\",\"shortname\":\"X2\",\"categoryId\":1,"
                + "\"startdate\":\"2026-09-28T00:00:00Z\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("FORBIDDEN"));
    }

    @Test
    void normal_newCourseFormProposesStartTomorrowAndAnEndDate() throws Exception {
        as("admin", get("/api/course/courses/defaults"), null)
                .andExpect(status().isOk())
                // TestClock: 2026-11-27 12:00 UTC. Start tomorrow 00:00 UTC, end one course duration (365 days) later.
                .andExpect(jsonPath("$.startdate").value("2026-11-28T00:00:00Z"))
                .andExpect(jsonPath("$.enddate").value("2027-11-28T00:00:00Z"));
    }

    @Test
    void normal_coursePageListsTheTeachersAsContacts() throws Exception {
        as("student1", get("/api/course/courses/CS101"), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.course.shortname").value("CS101"))
                .andExpect(jsonPath("$.contacts[0]").value(org.hamcrest.Matchers.startsWith("Teacher: ")));
    }

    @Test
    void normal_teacherTurnsTheGradebookForStudentsOffAndOn() throws Exception {
        as("teacher1", put("/api/course/courses/CS101/show-grades"), "{\"showGrades\":false}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.showGrades").value(false));
        as("teacher1", put("/api/course/courses/CS101/show-grades"), "{\"showGrades\":true}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.showGrades").value(true));
        as("student1", put("/api/course/courses/CS101/show-grades"), "{\"showGrades\":false}")
                .andExpect(status().isForbidden());
    }

    @Test
    void invalid_unknownCourseIs404() throws Exception {
        as("admin", get("/api/course/courses/NOPE404"), null).andExpect(status().isNotFound());
    }
}
