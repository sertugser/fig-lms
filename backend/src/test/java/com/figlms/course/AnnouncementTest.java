package com.figlms.course;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.web.servlet.MockMvc;

/** REQ-CRS-11: staff post announcements in a course, everyone in the course reads them, others are refused. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Transactional
class AnnouncementTest {

    private static final String PASSWORD = "test-password";

    @Autowired
    MockMvc mvc;

    @Test
    void normal_teacherPostsAndStudentReadsNewestFirst() throws Exception {
        mvc.perform(post("/api/course/courses/CS101/announcements").with(httpBasic("teacher1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"  Exam room  \",\"message\":\"The exam is in room B12.\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.subject").value("Exam room"))
                .andExpect(jsonPath("$.course").value("CS101"))
                .andExpect(jsonPath("$.author").isNotEmpty());

        mvc.perform(get("/api/course/courses/CS101/announcements").with(httpBasic("student1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].subject").value("Exam room"))
                .andExpect(jsonPath("$[1].subject").value("Welcome to CS101"));
    }

    @Test
    void normal_dashboardFeedHasOnlyTheCallersCourses() throws Exception {
        mvc.perform(post("/api/course/courses/MATH101/announcements").with(httpBasic("teacher2", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"Homework\",\"message\":\"Sheet 3 is online.\"}"))
                .andExpect(status().isCreated());

        // student1 is in CS101 and CS201, not in MATH101.
        mvc.perform(get("/api/course/announcements").with(httpBasic("student1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].course").value("CS101"));
        // student4 is in CS101 and MATH101.
        mvc.perform(get("/api/course/announcements").with(httpBasic("student4", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].course").value("MATH101"));
    }

    @Test
    void boundary_limitIsCapped() throws Exception {
        mvc.perform(get("/api/course/courses/CS101/announcements?limit=0").with(httpBasic("student1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void invalid_emptyOrTooLongSubject() throws Exception {
        mvc.perform(post("/api/course/courses/CS101/announcements").with(httpBasic("teacher1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"   \",\"message\":\"text\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_SUBJECT"));
        mvc.perform(post("/api/course/courses/CS101/announcements").with(httpBasic("teacher1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"" + "x".repeat(256) + "\",\"message\":\"text\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_SUBJECT"));
        mvc.perform(post("/api/course/courses/CS101/announcements").with(httpBasic("teacher1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"Hello\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_MESSAGE"));
    }

    @Test
    void unauthorized_studentCannotPostAndOutsiderCannotRead() throws Exception {
        mvc.perform(post("/api/course/courses/CS101/announcements").with(httpBasic("student1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"Hi\",\"message\":\"text\"}"))
                .andExpect(status().isForbidden());
        // teacher2 is not enrolled in CS101.
        mvc.perform(get("/api/course/courses/CS101/announcements").with(httpBasic("teacher2", PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("NOT_ENROLLED"));
        mvc.perform(get("/api/course/courses/CS101/announcements")).andExpect(status().isUnauthorized());
    }
}
