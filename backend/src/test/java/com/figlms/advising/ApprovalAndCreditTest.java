package com.figlms.advising;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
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

/** REQ-ADV-10 (advisor approval) and REQ-ADV-11 (credit limit, default 30) through {@code /api/advising}. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class ApprovalAndCreditTest {

    static final String PASSWORD = "test-password";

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

    static MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder request, String user, String content) {
        return request.with(httpBasic(user, PASSWORD)).contentType(MediaType.APPLICATION_JSON).content(content);
    }

    /** MATH101: self enrolment on, approval required (set by its editing teacher, teacher2). */
    void math101NeedsApproval() throws Exception {
        mvc.perform(body(put("/api/course/courses/MATH101/self-enrolment"), "teacher2", "{\"enabled\":true}"))
                .andExpect(status().isOk());
        mvc.perform(body(put("/api/advising/courses/MATH101/approval"), "teacher2", "{\"required\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalRequired").value(true));
    }

    ResultActions selfEnrol(String student) throws Exception {
        return mvc.perform(body(post("/api/course/courses/MATH101/self-enrolment"), student, "{}"));
    }

    long requestApproval(String student) throws Exception {
        String response = mvc.perform(body(post("/api/advising/approvals"), student, "{\"course\":\"MATH101\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.student").value(student))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response).get("id").asLong();
    }

    // ---- REQ-ADV-10

    @Test
    void normal_studentSeesTheirAdvisor() throws Exception {
        mvc.perform(get("/api/advising/advising").with(httpBasic("student2", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.advisor.username").value("teacher1"))
                .andExpect(jsonPath("$.advisor.firstname").isNotEmpty())
                .andExpect(jsonPath("$.advisees.length()").value(0));
    }

    @Test
    void normal_advisorSeesTheStudentsTheyAdvise() throws Exception {
        mvc.perform(get("/api/advising/advising").with(httpBasic("teacher1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.advisor").doesNotExist())
                .andExpect(jsonPath("$.advisees[*].username").value(
                        org.hamcrest.Matchers.contains("student1", "student2", "student3", "student4", "student5")));
    }

    @Test
    void boundary_userWithoutAdvisingRelationSeesNeither() throws Exception {
        mvc.perform(get("/api/advising/advising").with(httpBasic("teacher2", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.advisor").doesNotExist())
                .andExpect(jsonPath("$.advisees.length()").value(0));
    }

    @Test
    void unauthorized_advisingNeedsALogin() throws Exception {
        mvc.perform(get("/api/advising/advising")).andExpect(status().isUnauthorized());
    }

    @Test
    void normal_sampleCoursesHaveCreditsAndNeedNoApproval() throws Exception {
        mvc.perform(get("/api/advising/courses/CS201/settings").with(httpBasic("student1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.credits").value(6))
                .andExpect(jsonPath("$.approvalRequired").value(false));
    }

    @Test
    void normal_studentEnrolsAfterTheAdvisorApproves() throws Exception {
        math101NeedsApproval();
        selfEnrol("student1").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ADVISOR_APPROVAL_REQUIRED"));
        long id = requestApproval("student1");
        mvc.perform(get("/api/advising/approvals").with(httpBasic("teacher1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id));
        mvc.perform(body(post("/api/advising/approvals/" + id + "/decision"), "teacher1",
                        "{\"approved\":true,\"note\":\"ok\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.decidedBy").value("teacher1"));
        selfEnrol("student1").andExpect(status().isCreated());
    }

    @Test
    void invalid_rejectedRequestKeepsTheCourseClosedUntilAskedAgain() throws Exception {
        math101NeedsApproval();
        long id = requestApproval("student2");
        mvc.perform(body(post("/api/advising/approvals/" + id + "/decision"), "teacher1", "{\"approved\":false}"))
                .andExpect(jsonPath("$.status").value("REJECTED"));
        selfEnrol("student2").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ADVISOR_APPROVAL_REQUIRED"));
        // Asking again reopens the same request.
        org.assertj.core.api.Assertions.assertThat(requestApproval("student2")).isEqualTo(id);
    }

    @Test
    void invalid_secondPendingRequestAndSecondDecision() throws Exception {
        math101NeedsApproval();
        long id = requestApproval("student1");
        mvc.perform(body(post("/api/advising/approvals"), "student1", "{\"course\":\"MATH101\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ALREADY_REQUESTED"));
        mvc.perform(body(post("/api/advising/approvals/" + id + "/decision"), "teacher1", "{\"approved\":true}"))
                .andExpect(status().isOk());
        mvc.perform(body(post("/api/advising/approvals/" + id + "/decision"), "teacher1", "{\"approved\":false}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ALREADY_DECIDED"));
        mvc.perform(body(post("/api/advising/approvals"), "student1", "{\"course\":\"MATH101\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ALREADY_APPROVED"));
    }

    @Test
    void invalid_approvalForACourseThatNeedsNone() throws Exception {
        mvc.perform(body(post("/api/advising/approvals"), "student1", "{\"course\":\"MATH101\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("APPROVAL_NOT_REQUIRED"));
    }

    @Test
    void unauthorized_onlyTheAdvisorDecides() throws Exception {
        math101NeedsApproval();
        long id = requestApproval("student1");
        mvc.perform(body(post("/api/advising/approvals/" + id + "/decision"), "teacher2", "{\"approved\":true}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("NOT_ADVISOR"));
        mvc.perform(body(post("/api/advising/approvals/" + id + "/decision"), "student1", "{\"approved\":true}"))
                .andExpect(status().isForbidden());
        // The other student does not see the request.
        mvc.perform(get("/api/advising/approvals").with(httpBasic("student2", PASSWORD)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void unauthorized_onlyCourseEditorsChangeTheSettings() throws Exception {
        mvc.perform(body(put("/api/advising/courses/MATH101/approval"), "student4", "{\"required\":true}"))
                .andExpect(status().isForbidden());
        mvc.perform(body(put("/api/advising/courses/MATH101/credits"), "teacher1", "{\"credits\":5}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void boundary_manualEnrolmentByStaffNeedsNoApproval() throws Exception {
        math101NeedsApproval();
        mvc.perform(body(post("/api/course/courses/MATH101/enrolments"), "teacher2",
                        "{\"username\":\"student1\",\"role\":\"STUDENT\"}"))
                .andExpect(status().isCreated());
    }

    // ---- REQ-ADV-11

    @Test
    void invalid_creditsOutOfRange() throws Exception {
        mvc.perform(body(put("/api/advising/courses/MATH101/credits"), "teacher2", "{\"credits\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_CREDITS"));
        mvc.perform(body(put("/api/advising/courses/MATH101/credits"), "teacher2", "{\"credits\":61}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void boundary_creditsUpToTheLimitAreAllowedAndOneMoreIsRefused() throws Exception {
        // student1: CS101 (6) + CS201 (6) = 12. MATH101 with 19 credits makes 31; with 18 exactly 30, the limit.
        mvc.perform(body(put("/api/advising/courses/MATH101/credits"), "teacher2", "{\"credits\":19}"))
                .andExpect(jsonPath("$.credits").value(19));
        mvc.perform(body(post("/api/course/courses/MATH101/enrolments"), "teacher2",
                        "{\"username\":\"student1\",\"role\":\"STUDENT\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("CREDIT_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.message").value(
                        "Enrolling in MATH101 would bring your credits this term to 31, more than the limit of 30."));
        mvc.perform(body(put("/api/advising/courses/MATH101/credits"), "teacher2", "{\"credits\":18}"));
        mvc.perform(body(post("/api/course/courses/MATH101/enrolments"), "teacher2",
                        "{\"username\":\"student1\",\"role\":\"STUDENT\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void boundary_coursesOfAnotherTermDoNotCount() throws Exception {
        mvc.perform(body(post("/api/course/courses"), "admin", """
                        {"fullname":"Algorithms","shortname":"CS202","categoryId":1,
                         "startdate":"2027-02-01T00:00:00Z","enddate":"2027-06-30T00:00:00Z"}"""))
                .andExpect(status().isCreated());
        mvc.perform(body(put("/api/advising/courses/CS202/credits"), "admin", "{\"credits\":20}"));
        // student1 has 12 credits in the autumn term; 20 in spring does not add to them.
        mvc.perform(body(post("/api/course/courses/CS202/enrolments"), "admin",
                        "{\"username\":\"student1\",\"role\":\"STUDENT\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void boundary_teachersAreNotCounted() throws Exception {
        mvc.perform(body(put("/api/advising/courses/MATH101/credits"), "teacher2", "{\"credits\":60}"));
        mvc.perform(body(post("/api/course/courses/MATH101/enrolments"), "admin",
                        "{\"username\":\"teacher1\",\"role\":\"TEACHER\"}"))
                .andExpect(status().isCreated());
    }
}
