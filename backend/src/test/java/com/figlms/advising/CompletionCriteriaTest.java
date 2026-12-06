package com.figlms.advising;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/** Prerequisites and course completion criteria (REQ-ADV-01..05, REQ-ADV-09) through {@code /api/advising/courses}. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Transactional
class CompletionCriteriaTest {

    static final String PASSWORD = "test-password";

    @Autowired
    MockMvc mvc;

    private ResultActions as(String user, MockHttpServletRequestBuilder request, String body) throws Exception {
        request.with(httpBasic(user, PASSWORD));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request);
    }

    private ResultActions criteria(String user, String course, String body) throws Exception {
        return as(user, put("/api/advising/courses/" + course + "/completion-criteria"), body);
    }

    @Test
    void normal_prerequisitesAreReplacedAndListedOnce() throws Exception {
        as("admin", put("/api/advising/courses/MATH101/prerequisites"), "{\"prerequisites\":[\"CS101\",\"CS101\"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.prerequisites.length()").value(1))
                .andExpect(jsonPath("$.prerequisites[0]").value("CS101"));
        as("student1", get("/api/advising/courses/MATH101/prerequisites"), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.prerequisites[0]").value("CS101"));
        as("admin", put("/api/advising/courses/MATH101/prerequisites"), "{\"prerequisites\":[]}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.prerequisites.length()").value(0));
    }

    @Test
    void invalid_aCourseCannotRequireItselfDirectlyOrThroughOthers() throws Exception {
        as("admin", put("/api/advising/courses/CS101/prerequisites"), "{\"prerequisites\":[\"CS101\"]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("PREREQUISITE_CYCLE"));
        // CS201 requires CS101 in the sample data, so CS101 cannot require CS201.
        as("admin", put("/api/advising/courses/CS101/prerequisites"), "{\"prerequisites\":[\"CS201\"]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("PREREQUISITE_CYCLE"));
    }

    @Test
    void unauthorized_aStudentCannotChangePrerequisitesOrCriteria() throws Exception {
        as("student1", put("/api/advising/courses/MATH101/prerequisites"), "{\"prerequisites\":[\"CS101\"]}")
                .andExpect(status().isForbidden());
        as("student1", get("/api/advising/courses/CS101/completion-criteria"), null).andExpect(status().isForbidden());
        criteria("student1", "CS101", "{\"criteria\":[{\"type\":\"SELF\"}]}").andExpect(status().isForbidden());
    }

    @Test
    void invalid_criterionChecks() throws Exception {
        criteria("teacher1", "CS101", "{\"criteria\":[{}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CRITERION"))
                .andExpect(jsonPath("$.message").value("Every criterion needs a type"));
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"ACTIVITY\",\"activityKey\":\"nope\"}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CRITERION"))
                .andExpect(jsonPath("$.message").value("Unknown activity in this course: nope"));
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"COURSE\",\"otherCourse\":\"CS101\"}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CRITERION"))
                .andExpect(jsonPath("$.message").value("A course cannot depend on its own completion"));
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"ROLE\",\"role\":\"STUDENT\"}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CRITERION"))
                .andExpect(jsonPath("$.message").value("A role criterion needs a teacher or manager role"));
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"GRADE\"}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CRITERION"))
                .andExpect(jsonPath("$.message").value("A grade criterion needs gradePass"));
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"DATE\"}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CRITERION"))
                .andExpect(jsonPath("$.message").value("A date criterion needs timeEnd"));
        criteria("teacher1", "CS101", "{\"overall\":\"SOME\",\"criteria\":[{\"type\":\"SELF\"}]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_AGGREGATION"));
    }

    @Test
    void normal_criteriaOfEveryTypeAreSaved() throws Exception {
        criteria("teacher1", "CS201", """
                {"overall":"ANY","methods":{"ROLE":"ALL"},"criteria":[
                  {"type":"SELF"},
                  {"type":"COURSE","otherCourse":"CS101"},
                  {"type":"ROLE","role":"EDITING_TEACHER"},
                  {"type":"GRADE","gradePass":50},
                  {"type":"DATE","timeEnd":"2027-01-31T00:00:00Z"}]}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5));
        as("teacher1", get("/api/advising/courses/CS201/completion-criteria"), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5));
    }

    @Test
    void normal_theSettingsFormReadsTheCriteriaInTheShapeItSends() throws Exception {
        criteria("teacher1", "CS201", """
                {"overall":"ANY","methods":{"ROLE":"ANY"},"criteria":[
                  {"type":"COURSE","otherCourse":"CS101"},
                  {"type":"ROLE","role":"EDITING_TEACHER"}]}""")
                .andExpect(status().isOk());
        as("teacher1", get("/api/advising/courses/CS201/completion-settings"), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overall").value("ANY"))
                .andExpect(jsonPath("$.methods.ROLE").value("ANY"))
                .andExpect(jsonPath("$.methods.ACTIVITY").value("ALL"))
                .andExpect(jsonPath("$.criteria[0].type").value("COURSE"))
                .andExpect(jsonPath("$.criteria[0].otherCourse").value("CS101"))
                .andExpect(jsonPath("$.criteria[1].role").value("EDITING_TEACHER"))
                .andExpect(jsonPath("$.activities").isArray());
        as("student1", get("/api/advising/courses/CS201/completion-settings"), null).andExpect(status().isForbidden());
    }

    @Test
    void normal_theTeacherMarksAStudentCompleteThroughARoleCriterion() throws Exception {
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"ROLE\",\"role\":\"EDITING_TEACHER\"}]}")
                .andExpect(status().isOk());
        as("teacher1", post("/api/advising/courses/CS101/completion/student1/mark"), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tracked").value(true))
                .andExpect(jsonPath("$.complete").value(true));
        as("student1", get("/api/advising/courses/CS101/completion/student1"), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.complete").value(true));
    }

    @Test
    void normal_theStudentMarksThemselvesCompleteThroughSelfCompletion() throws Exception {
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"SELF\"}]}").andExpect(status().isOk());
        as("student2", post("/api/advising/courses/CS101/completion/self"), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.complete").value(true));
    }

    @Test
    void boundary_nothingToMarkWithoutAMatchingCriterion() throws Exception {
        criteria("teacher1", "CS101", "{\"criteria\":[{\"type\":\"GRADE\",\"gradePass\":50}]}").andExpect(status().isOk());
        as("teacher1", post("/api/advising/courses/CS101/completion/student1/mark"), null)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("NOTHING_TO_MARK"));
        as("student1", post("/api/advising/courses/CS101/completion/self"), null)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("NOTHING_TO_MARK"));
    }

    @Test
    void unauthorized_aStudentCannotSeeOrMarkAnotherStudentsCompletion() throws Exception {
        as("student2", get("/api/advising/courses/CS101/completion/student1"), null)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("CANNOT_VIEW_REPORT"));
        as("student2", post("/api/advising/courses/CS101/completion/student1/mark"), null)
                .andExpect(status().isForbidden());
    }
}
