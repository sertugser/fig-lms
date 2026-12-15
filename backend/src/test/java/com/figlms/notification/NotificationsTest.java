package com.figlms.notification;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** REQ-NTF-01..03: the notification centre, who is told about what, and turning types off. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class NotificationsTest {

    static final String PASSWORD = "test-password";

    @Autowired
    MockMvc mvc;

    @Autowired
    TestClock clock;

    @Autowired
    ObjectMapper json;

    @BeforeEach
    void resetClock() {
        clock.set("2026-11-10T12:00:00Z");
    }

    ResultActions call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String user,
            String body) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request.with(httpBasic(user, PASSWORD)));
    }

    JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    JsonNode inbox(String user) throws Exception {
        return read(call(get("/api/notifications"), user, null).andExpect(status().isOk()));
    }

    void announce(String subject) throws Exception {
        call(post("/api/course/courses/CS101/announcements"), "teacher1",
                "{\"subject\":\"" + subject + "\",\"message\":\"See you there.\"}").andExpect(status().isCreated());
    }

    // ---- REQ-NTF-01: the centre

    @Test
    void normal_announcementReachesTheCourseAndIsReadAndUnread() throws Exception {
        announce("Room change");
        JsonNode inbox = inbox("student3");
        JsonNode n = inbox.get("notifications").get(0);
        org.assertj.core.api.Assertions.assertThat(n.get("type").asText()).isEqualTo("ANNOUNCEMENT");
        org.assertj.core.api.Assertions.assertThat(n.get("params").get("subject").asText()).isEqualTo("Room change");
        org.assertj.core.api.Assertions.assertThat(n.get("course").asText()).isEqualTo("CS101");
        org.assertj.core.api.Assertions.assertThat(n.get("actorName").asText()).isEqualTo("Ayse Yilmaz");
        org.assertj.core.api.Assertions.assertThat(n.get("link").asText()).isEqualTo("/courses/CS101");
        org.assertj.core.api.Assertions.assertThat(n.get("read").asBoolean()).isFalse();
        long id = n.get("id").asLong();

        call(get("/api/notifications/unread-count"), "student3", null).andExpect(jsonPath("$.unread").value(1));
        call(post("/api/notifications/" + id + "/read"), "student3", null).andExpect(jsonPath("$.read").value(true));
        call(get("/api/notifications/unread-count"), "student3", null).andExpect(jsonPath("$.unread").value(0));
        call(get("/api/notifications?unread=true"), "student3", null).andExpect(jsonPath("$.notifications.length()").value(0));
        call(post("/api/notifications/" + id + "/unread"), "student3", null).andExpect(jsonPath("$.read").value(false));
        // The author is not told about their own post; a user outside the course hears nothing.
        call(get("/api/notifications"), "teacher1", null).andExpect(jsonPath("$.notifications.length()").value(0));
        call(get("/api/notifications"), "teacher2", null).andExpect(jsonPath("$.notifications.length()").value(0));
    }

    @Test
    void normal_readAllDeleteAndPaging() throws Exception {
        announce("One");
        announce("Two");
        announce("Three");
        JsonNode page = read(call(get("/api/notifications?limit=2"), "student1", null)
                .andExpect(jsonPath("$.notifications.length()").value(2))
                .andExpect(jsonPath("$.notifications[0].params.subject").value("Three"))
                .andExpect(jsonPath("$.unread").value(3)));
        long next = page.get("next").asLong();
        call(get("/api/notifications?limit=2&before=" + next), "student1", null)
                .andExpect(jsonPath("$.notifications.length()").value(1))
                .andExpect(jsonPath("$.notifications[0].params.subject").value("One"))
                .andExpect(jsonPath("$.next").doesNotExist());
        call(post("/api/notifications/read-all"), "student1", null).andExpect(jsonPath("$.changed").value(3));
        long first = page.get("notifications").get(0).get("id").asLong();
        call(delete("/api/notifications/" + first), "student1", null).andExpect(status().isNoContent());
        call(delete("/api/notifications/read"), "student1", null).andExpect(jsonPath("$.deleted").value(2));
        call(get("/api/notifications"), "student1", null).andExpect(jsonPath("$.notifications.length()").value(0));
    }

    @Test
    void unauthorized_onlyTheOwnerTouchesANotification() throws Exception {
        announce("Mine");
        long id = inbox("student2").get("notifications").get(0).get("id").asLong();
        call(post("/api/notifications/" + id + "/read"), "student3", null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("NOTIFICATION_NOT_FOUND"));
        call(delete("/api/notifications/" + id), "student3", null).andExpect(status().isNotFound());
        call(get("/api/notifications"), "nobody", null).andExpect(status().isUnauthorized());
    }

    // ---- REQ-NTF-02: who hears about what

    @Test
    void normal_assignmentCreatedSubmittedAndGraded() throws Exception {
        String created = call(post("/api/assignment/courses/CS101/assignments"), "teacher1",
                "{\"name\":\"Lab 9\",\"allowSubmissionsFrom\":\"2026-11-01T00:00:00Z\",\"dueDate\":\"2026-11-15T23:59:00Z\"}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();
        call(get("/api/notifications"), "student4", null)
                .andExpect(jsonPath("$.notifications[0].type").value("ASSIGNMENT_CREATED"))
                .andExpect(jsonPath("$.notifications[0].params.name").value("Lab 9"))
                .andExpect(jsonPath("$.notifications[0].link").value("/assignments/" + id));

        mvc.perform(multipart("/api/assignment/assignments/{id}/submission", id)
                        .file(new MockMultipartFile("files", "lab9.pdf", "application/pdf", "x".getBytes()))
                        .with(httpBasic("student4", PASSWORD)))
                .andExpect(status().isOk());
        call(get("/api/notifications"), "teacher1", null)
                .andExpect(jsonPath("$.notifications[0].type").value("ASSIGNMENT_SUBMITTED"))
                .andExpect(jsonPath("$.notifications[0].params.student").value("Elif Arslan"));

        call(put("/api/assignment/assignments/" + id + "/submissions/student4/grade"), "teacher1", "{\"grade\":88}")
                .andExpect(status().isOk());
        call(get("/api/notifications"), "student4", null)
                .andExpect(jsonPath("$.notifications[0].type").value("ASSIGNMENT_GRADED"))
                .andExpect(jsonPath("$.notifications[0].params.grade").value(88.0))
                .andExpect(jsonPath("$.notifications[0].params.max").value(100.0));
        // Only student4 hears about their grade.
        call(get("/api/notifications"), "student5", null)
                .andExpect(jsonPath("$.notifications[*].type").value(not(hasItem("ASSIGNMENT_GRADED"))));
    }

    @Test
    void normal_approvalAskedAndDecided() throws Exception {
        call(put("/api/course/courses/MATH101/self-enrolment"), "teacher2", "{\"enabled\":true}").andExpect(status().isOk());
        call(put("/api/advising/courses/MATH101/approval"), "teacher2", "{\"required\":true}").andExpect(status().isOk());
        long id = read(call(post("/api/advising/approvals"), "student3", "{\"course\":\"MATH101\"}")).get("id").asLong();
        call(get("/api/notifications"), "teacher1", null)
                .andExpect(jsonPath("$.notifications[0].type").value("APPROVAL_REQUESTED"))
                .andExpect(jsonPath("$.notifications[0].params.student").value("Can Sahin"))
                .andExpect(jsonPath("$.notifications[0].link").value("/approvals"));
        call(post("/api/advising/approvals/" + id + "/decision"), "teacher1", "{\"approved\":false,\"note\":\"Next term\"}")
                .andExpect(status().isOk());
        call(get("/api/notifications"), "student3", null)
                .andExpect(jsonPath("$.notifications[0].type").value("APPROVAL_DECIDED"))
                .andExpect(jsonPath("$.notifications[0].params.approved").value(false))
                .andExpect(jsonPath("$.notifications[0].params.note").value("Next term"));
    }

    @Test
    void normal_advisorChangeTellsTheStudentAndTheNewAdvisor() throws Exception {
        call(put("/api/advising/advisor-assignments"), "admin", "{\"advisor\":\"teacher2\",\"students\":[\"student5\"]}")
                .andExpect(status().isOk());
        call(get("/api/notifications"), "student5", null)
                .andExpect(jsonPath("$.notifications[0].type").value("ADVISOR_CHANGED"))
                .andExpect(jsonPath("$.notifications[0].params.advisor").value("Mehmet Kaya"));
        call(get("/api/notifications"), "teacher2", null)
                .andExpect(jsonPath("$.notifications[0].type").value("ADVISEE_ADDED"))
                .andExpect(jsonPath("$.notifications[0].params.student").value("Emre Dogan"));
    }

    @Test
    void normal_forumReplyAndCourseEventAndEnrolment() throws Exception {
        long forum = read(call(post("/api/activity/courses/CS101/activities"), "teacher1", "{\"type\":\"FORUM\",\"name\":\"Q&A\"}"))
                .get("id").asLong();
        long discussion = read(call(post("/api/activity/activities/" + forum + "/discussions"), "student3",
                "{\"subject\":\"Exam?\",\"message\":\"When?\"}")).get("id").asLong();
        // A new discussion goes to the course's staff.
        call(get("/api/notifications"), "teacher1", null)
                .andExpect(jsonPath("$.notifications[0].type").value("FORUM_POST"))
                .andExpect(jsonPath("$.notifications[0].params.newDiscussion").value(true));
        call(post("/api/activity/discussions/" + discussion + "/posts"), "teacher1", "{\"message\":\"Friday.\"}")
                .andExpect(status().isCreated());
        call(get("/api/notifications"), "student3", null)
                .andExpect(jsonPath("$.notifications[0].type").value("FORUM_POST"))
                .andExpect(jsonPath("$.notifications[0].link").value("/discussions/" + discussion));

        call(post("/api/calendar/events"), "teacher1",
                "{\"type\":\"COURSE\",\"course\":\"CS101\",\"name\":\"Review\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .andExpect(status().isCreated());
        call(get("/api/notifications"), "student2", null)
                .andExpect(jsonPath("$.notifications[0].type").value("CALENDAR_EVENT"))
                .andExpect(jsonPath("$.notifications[0].params.name").value("Review"));

        call(post("/api/course/courses/MATH101/enrolments"), "teacher2", "{\"username\":\"student3\",\"role\":\"STUDENT\"}")
                .andExpect(status().isCreated());
        call(get("/api/notifications"), "student3", null)
                .andExpect(jsonPath("$.notifications[0].type").value("ENROLLED"))
                .andExpect(jsonPath("$.notifications[0].course").value("MATH101"));
    }

    // ---- REQ-NTF-03: preferences

    @Test
    void boundary_aTypeTurnedOffIsNotWritten() throws Exception {
        call(get("/api/notifications/preferences"), "student1", null)
                .andExpect(jsonPath("$[?(@.type=='ANNOUNCEMENT')].enabled").value(hasItem(true)));
        call(put("/api/notifications/preferences"), "student1", "{\"ANNOUNCEMENT\":false}")
                .andExpect(jsonPath("$[?(@.type=='ANNOUNCEMENT')].enabled").value(hasItem(false)));
        announce("Quiet");
        call(get("/api/notifications"), "student1", null).andExpect(jsonPath("$.notifications.length()").value(0));
        call(get("/api/notifications"), "student2", null).andExpect(jsonPath("$.notifications.length()").value(1));
        call(put("/api/notifications/preferences"), "student1", "{\"PARTY\":true}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("UNKNOWN_NOTIFICATION_TYPE"));
    }
}
