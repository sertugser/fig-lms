package com.figlms.activity;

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

/**
 * REQ-ACT-01..05 through {@code /api/activity}: page, URL, file, forum and quiz in CS101 (editing teacher teacher1,
 * students student1..5) and MATH101 (teacher2; student4, student5).
 */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class ActivityFlowTest {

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

    ResultActions call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String user,
            String body) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request.with(httpBasic(user, PASSWORD)));
    }

    long create(String course, String user, String body) throws Exception {
        String answer = call(post("/api/activity/courses/" + course + "/activities"), user, body)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(answer).get("id").asLong();
    }

    JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    // ---- REQ-ACT-01: adding, hiding, deleting

    @Test
    void normal_teacherAddsAPageToASectionAndStudentsReadIt() throws Exception {
        long id = create("CS101", "teacher1",
                "{\"type\":\"PAGE\",\"name\":\"Course rules\",\"intro\":\"Read first\",\"content\":\"Be on time.\",\"section\":1,\"completion\":\"VIEW\"}");
        call(get("/api/activity/courses/CS101/activities"), "student1", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Course rules"))
                .andExpect(jsonPath("$[0].type").value("PAGE"))
                .andExpect(jsonPath("$[0].section").value(1))
                .andExpect(jsonPath("$[0].done").value(false));
        call(get("/api/activity/activities/" + id), "student1", null)
                .andExpect(jsonPath("$.content").value("Be on time."))
                .andExpect(jsonPath("$.canManage").value(false));
        call(post("/api/activity/activities/" + id + "/view"), "student1", null).andExpect(status().isNoContent());
        call(get("/api/activity/courses/CS101/activities"), "student1", null)
                .andExpect(jsonPath("$[0].done").value(true));
        // The page is an activity of the completion criteria (REQ-ADV-02).
        call(get("/api/advising/courses/CS101/completion-settings"), "teacher1", null)
                .andExpect(jsonPath("$.activities[*].key").value(hasItem("page:" + id)));
    }

    @Test
    void normal_hiddenActivitiesAreForStaffOnly() throws Exception {
        long id = create("CS101", "teacher1", "{\"type\":\"PAGE\",\"name\":\"Draft\",\"content\":\"x\",\"visible\":false}");
        call(get("/api/activity/courses/CS101/activities"), "student2", null)
                .andExpect(jsonPath("$[*].id").value(not(hasItem((int) id))));
        call(get("/api/activity/activities/" + id), "student2", null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("ACTIVITY_NOT_FOUND"));
        call(get("/api/activity/activities/" + id), "teacher1", null).andExpect(status().isOk());
        call(put("/api/activity/activities/" + id), "teacher1", "{\"visible\":true}").andExpect(status().isOk());
        call(get("/api/activity/activities/" + id), "student2", null).andExpect(status().isOk());
    }

    @Test
    void normal_deleteRemovesTheActivity() throws Exception {
        long id = create("CS101", "teacher1", "{\"type\":\"URL\",\"name\":\"Docs\",\"url\":\"https://docs.oracle.com/javase/21/\"}");
        call(delete("/api/activity/activities/" + id), "teacher1", null).andExpect(status().isNoContent());
        call(get("/api/activity/activities/" + id), "teacher1", null).andExpect(status().isNotFound());
    }

    @Test
    void unauthorized_studentsAndOtherCoursesTeachersCannotAdd() throws Exception {
        call(post("/api/activity/courses/CS101/activities"), "student1", "{\"type\":\"PAGE\",\"name\":\"x\",\"content\":\"x\"}")
                .andExpect(status().isForbidden());
        call(post("/api/activity/courses/CS101/activities"), "teacher2", "{\"type\":\"PAGE\",\"name\":\"x\",\"content\":\"x\"}")
                .andExpect(status().isForbidden());
        // A student of another course does not even see the list.
        call(get("/api/activity/courses/CS101/activities"), "teacher2", null).andExpect(status().isForbidden());
    }

    @Test
    void invalid_settingsAreCheckedAsMoodleForms() throws Exception {
        String base = "/api/activity/courses/CS101/activities";
        call(post(base), "teacher1", "{\"name\":\"x\"}").andExpect(jsonPath("$.error").value("TYPE_REQUIRED"));
        call(post(base), "teacher1", "{\"type\":\"PAGE\",\"name\":\" \",\"content\":\"x\"}")
                .andExpect(jsonPath("$.error").value("NAME_REQUIRED"));
        call(post(base), "teacher1", "{\"type\":\"PAGE\",\"name\":\"x\"}").andExpect(jsonPath("$.error").value("CONTENT_REQUIRED"));
        call(post(base), "teacher1", "{\"type\":\"URL\",\"name\":\"x\",\"url\":\"javascript:alert(1)\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_URL"));
        call(post(base), "teacher1", "{\"type\":\"URL\",\"name\":\"x\",\"url\":\"ftp://example.com/a\"}")
                .andExpect(jsonPath("$.error").value("INVALID_URL"));
        call(post(base), "teacher1", "{\"type\":\"PAGE\",\"name\":\"x\",\"content\":\"x\",\"section\":40}")
                .andExpect(jsonPath("$.error").value("UNKNOWN_SECTION"));
        call(post(base), "teacher1", "{\"type\":\"PAGE\",\"name\":\"x\",\"content\":\"x\",\"completion\":\"PASS\"}")
                .andExpect(jsonPath("$.error").value("INVALID_COMPLETION"));
        call(post(base), "teacher1", "{\"type\":\"QUIZ\",\"name\":\"q\",\"openAt\":\"2026-12-02T00:00:00Z\",\"closeAt\":\"2026-12-01T00:00:00Z\"}")
                .andExpect(jsonPath("$.error").value("CLOSE_BEFORE_OPEN"));
        call(post(base), "teacher1", "{\"type\":\"QUIZ\",\"name\":\"q\",\"attemptsAllowed\":31}")
                .andExpect(jsonPath("$.error").value("INVALID_ATTEMPTS"));
        call(post(base), "teacher1", "{\"type\":\"QUIZ\",\"name\":\"q\",\"gradeMax\":10,\"gradePass\":11}")
                .andExpect(jsonPath("$.error").value("INVALID_GRADE_PASS"));
        call(post(base), "teacher1", "{\"type\":\"QUIZ\",\"name\":\"q\",\"completion\":\"PASS\"}")
                .andExpect(jsonPath("$.error").value("PASS_GRADE_REQUIRED"));
        long page = create("CS101", "teacher1", "{\"type\":\"PAGE\",\"name\":\"x\",\"content\":\"x\"}");
        call(put("/api/activity/activities/" + page), "teacher1", "{\"type\":\"URL\"}")
                .andExpect(jsonPath("$.error").value("TYPE_CANNOT_CHANGE"));
    }

    // ---- REQ-ACT-04: file resource

    @Test
    void normal_fileResourceIsReadableByTheCourseOnly() throws Exception {
        long id = create("CS101", "teacher1", "{\"type\":\"RESOURCE\",\"name\":\"Slides\"}");
        MockMultipartFile slides = new MockMultipartFile("files", "week1.pdf", "application/pdf", "%PDF-1.4 week 1".getBytes());
        String answer = mvc.perform(multipart("/api/activity/activities/" + id + "/files").file(slides)
                        .with(httpBasic("teacher1", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].filename").value("week1.pdf"))
                .andReturn().getResponse().getContentAsString();
        long fileId = json.readTree(answer).get(0).get("id").asLong();
        call(get("/api/files/" + fileId), "student3", null).andExpect(status().isOk());
        call(get("/api/files/" + fileId), "teacher2", null).andExpect(status().isNotFound());
        mvc.perform(multipart("/api/activity/activities/" + id + "/files").file(slides).with(httpBasic("student3", PASSWORD)))
                .andExpect(status().isForbidden());
        call(delete("/api/activity/activities/" + id + "/files/" + fileId), "teacher1", null).andExpect(status().isNoContent());
        call(get("/api/activity/activities/" + id), "student3", null).andExpect(jsonPath("$.files.length()").value(0));
    }

    // ---- REQ-ACT-03: forum

    @Test
    void normal_forumDiscussionWithReplies() throws Exception {
        long forum = create("CS101", "teacher1", "{\"type\":\"FORUM\",\"name\":\"Q&A\",\"completion\":\"POST\"}");
        JsonNode d = read(call(post("/api/activity/activities/" + forum + "/discussions"), "student3",
                "{\"subject\":\"Lab hours?\",\"message\":\"When is the lab open?\"}").andExpect(status().isCreated()));
        long discussion = d.get("id").asLong();
        long first = d.get("posts").get(0).get("id").asLong();
        call(post("/api/activity/discussions/" + discussion + "/posts"), "teacher1",
                "{\"parentId\":" + first + ",\"message\":\"Mondays 10-12.\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.posts.length()").value(2))
                .andExpect(jsonPath("$.posts[1].parentId").value(first))
                .andExpect(jsonPath("$.posts[1].author").value("teacher1"));
        call(get("/api/activity/activities/" + forum + "/discussions"), "student4", null)
                .andExpect(jsonPath("$.discussions[0].subject").value("Lab hours?"))
                .andExpect(jsonPath("$.discussions[0].replies").value(1))
                .andExpect(jsonPath("$.canStart").value(true));
        // Posting completes the forum for student3 (completion rule "post").
        call(get("/api/activity/courses/CS101/activities"), "student3", null)
                .andExpect(jsonPath("$[?(@.id==" + forum + ")].done").value(hasItem(true)));
    }

    @Test
    void boundary_authorsEditAndDeleteFor30MinutesStaffAlways() throws Exception {
        long forum = create("CS101", "teacher1", "{\"type\":\"FORUM\",\"name\":\"General\"}");
        JsonNode d = read(call(post("/api/activity/activities/" + forum + "/discussions"), "student3",
                "{\"subject\":\"Hello\",\"message\":\"First\"}"));
        long discussion = d.get("id").asLong();
        JsonNode withReply = read(call(post("/api/activity/discussions/" + discussion + "/posts"), "student4",
                "{\"message\":\"Reply\"}"));
        long reply = withReply.get("posts").get(1).get("id").asLong();
        long first = withReply.get("posts").get(0).get("id").asLong();

        call(put("/api/activity/posts/" + reply), "student4", "{\"message\":\"Reply, edited\"}").andExpect(status().isOk());
        call(put("/api/activity/posts/" + reply), "student3", "{\"message\":\"not mine\"}").andExpect(status().isForbidden());
        // The first post has a reply: its author may no longer delete it.
        call(delete("/api/activity/posts/" + first), "student3", null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("CANNOT_DELETE_POST"));

        clock.set(clock.instant().plusSeconds(31 * 60));
        call(put("/api/activity/posts/" + reply), "student4", "{\"message\":\"late edit\"}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("EDIT_TIME_OVER"));
        call(delete("/api/activity/posts/" + reply), "student4", null).andExpect(status().isForbidden());

        call(delete("/api/activity/posts/" + first), "teacher1", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.discussionDeleted").value(true));
        call(get("/api/activity/discussions/" + discussion), "student3", null).andExpect(status().isNotFound());
    }

    @Test
    void invalid_forumPosts() throws Exception {
        long forum = create("CS101", "teacher1", "{\"type\":\"FORUM\",\"name\":\"General\"}");
        call(post("/api/activity/activities/" + forum + "/discussions"), "student3", "{\"subject\":\"\",\"message\":\"x\"}")
                .andExpect(jsonPath("$.error").value("INVALID_SUBJECT"));
        call(post("/api/activity/activities/" + forum + "/discussions"), "student3", "{\"subject\":\"x\",\"message\":\" \"}")
                .andExpect(jsonPath("$.error").value("INVALID_MESSAGE"));
        long page = create("CS101", "teacher1", "{\"type\":\"PAGE\",\"name\":\"p\",\"content\":\"x\"}");
        call(get("/api/activity/activities/" + page + "/discussions"), "student3", null)
                .andExpect(jsonPath("$.error").value("WRONG_ACTIVITY_TYPE"));
    }

    // ---- REQ-ACT-02: quiz

    static final String QUESTIONS = """
            [{"type":"MULTICHOICE","text":"2 + 2 = ?","points":2,"choices":[{"text":"3","correct":false},{"text":"4","correct":true},{"text":"5","correct":false}]},
             {"type":"TRUEFALSE","text":"Java is compiled to bytecode.","points":1,"choices":[{"text":"True","correct":true}]},
             {"type":"SHORTANSWER","text":"Capital of Türkiye?","points":1,"choices":[{"text":"Ankara"}]}]""";

    long quizWithQuestions(String extra) throws Exception {
        long quiz = create("CS101", "teacher1", "{\"type\":\"QUIZ\",\"name\":\"Quiz 1\",\"gradeMax\":10,\"gradePass\":5" + extra + "}");
        call(put("/api/activity/activities/" + quiz + "/questions"), "teacher1", QUESTIONS)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[1].choices[0].text").value("True"));
        return quiz;
    }

    @Test
    void normal_studentAttemptsAndGetsMarkedAndGraded() throws Exception {
        long quiz = quizWithQuestions(",\"completion\":\"PASS\"");
        JsonNode attempt = read(call(post("/api/activity/activities/" + quiz + "/attempts"), "student3", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("IN_PROGRESS"))
                // No right answers while the attempt is open; no accepted answers of the short answer question.
                .andExpect(jsonPath("$.questions[0].choices[0].correct").doesNotExist())
                .andExpect(jsonPath("$.questions[2].choices.length()").value(0)));
        long id = attempt.get("id").asLong();
        JsonNode q = attempt.get("questions");
        long right = q.get(0).get("choices").get(1).get("id").asLong();
        long trueChoice = q.get(1).get("choices").get(0).get("id").asLong();

        call(put("/api/activity/attempts/" + id + "/answers"), "student3",
                "{\"answers\":[{\"questionId\":" + q.get(0).get("id") + ",\"choiceId\":" + right + "}]}")
                .andExpect(jsonPath("$.questions[0].choiceId").value(right));
        call(post("/api/activity/attempts/" + id + "/finish"), "student3",
                "{\"answers\":[{\"questionId\":" + q.get(1).get("id") + ",\"choiceId\":" + trueChoice + "},"
                        + "{\"questionId\":" + q.get(2).get("id") + ",\"text\":\"  ankara \"}]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("FINISHED"))
                .andExpect(jsonPath("$.points").value(4.0))
                .andExpect(jsonPath("$.grade").value(10.0))
                .andExpect(jsonPath("$.questions[2].right").value(true))
                .andExpect(jsonPath("$.questions[2].rightAnswers[0]").value("Ankara"));

        call(get("/api/activity/activities/" + quiz + "/quiz"), "student3", null)
                .andExpect(jsonPath("$.quizGrade").value(10.0))
                .andExpect(jsonPath("$.attempts.length()").value(1))
                .andExpect(jsonPath("$.canAttempt").value(false))
                .andExpect(jsonPath("$.refusal").value("NO_ATTEMPTS_LEFT"));
        // The grade is in the gradebook and the teacher's results.
        call(get("/api/activity/activities/" + quiz + "/results"), "teacher1", null)
                .andExpect(jsonPath("$[?(@.username=='student3')].quizGrade").value(hasItem(10.0)));
        call(get("/api/grading/courses/CS101/users/student3"), "student3", null)
                .andExpect(jsonPath("$.items[*].name").value(hasItem("Quiz 1")));
        // Passed: activity completion is "complete and passed".
        call(get("/api/activity/courses/CS101/activities"), "student3", null)
                .andExpect(jsonPath("$[?(@.id==" + quiz + ")].done").value(hasItem(true)));
    }

    @Test
    void boundary_wrongAnswersAndGradingMethods() throws Exception {
        long quiz = quizWithQuestions(",\"attemptsAllowed\":0,\"gradingMethod\":\"LAST\"");
        long first = read(call(post("/api/activity/activities/" + quiz + "/attempts"), "student4", null)).get("id").asLong();
        call(post("/api/activity/attempts/" + first + "/finish"), "student4", "{}")
                .andExpect(jsonPath("$.points").value(0.0))
                .andExpect(jsonPath("$.questions[0].right").value(false));
        JsonNode second = read(call(post("/api/activity/activities/" + quiz + "/attempts"), "student4", null));
        long secondId = second.get("id").asLong();
        long right = second.get("questions").get(0).get("choices").get(1).get("id").asLong();
        call(post("/api/activity/attempts/" + secondId + "/finish"), "student4",
                "{\"answers\":[{\"questionId\":" + second.get("questions").get(0).get("id") + ",\"choiceId\":" + right + "}]}")
                .andExpect(jsonPath("$.attemptNumber").value(2))
                .andExpect(jsonPath("$.grade").value(5.0));
        call(get("/api/activity/activities/" + quiz + "/quiz"), "student4", null)
                .andExpect(jsonPath("$.quizGrade").value(5.0))
                .andExpect(jsonPath("$.canAttempt").value(true));
        // FIRST counts the first attempt: the teacher changes the method and the grade follows.
        call(put("/api/activity/activities/" + quiz), "teacher1", "{\"gradingMethod\":\"FIRST\"}").andExpect(status().isOk());
        call(get("/api/activity/activities/" + quiz + "/quiz"), "student4", null).andExpect(jsonPath("$.quizGrade").value(0.0));
        // Doubling the maximum grade rescales the attempts.
        call(put("/api/activity/activities/" + quiz), "teacher1", "{\"gradeMax\":20,\"gradingMethod\":\"HIGHEST\"}")
                .andExpect(status().isOk());
        call(get("/api/activity/activities/" + quiz + "/quiz"), "student4", null).andExpect(jsonPath("$.quizGrade").value(10.0));
    }

    @Test
    void boundary_timeLimitFinishesTheAttemptWithTheSavedAnswers() throws Exception {
        long quiz = quizWithQuestions(",\"timeLimitMinutes\":10");
        JsonNode attempt = read(call(post("/api/activity/activities/" + quiz + "/attempts"), "student5", null)
                .andExpect(jsonPath("$.secondsLeft").value(600)));
        long id = attempt.get("id").asLong();
        long right = attempt.get("questions").get(0).get("choices").get(1).get("id").asLong();
        call(put("/api/activity/attempts/" + id + "/answers"), "student5",
                "{\"answers\":[{\"questionId\":" + attempt.get("questions").get(0).get("id") + ",\"choiceId\":" + right + "}]}")
                .andExpect(status().isOk());
        clock.set(clock.instant().plusSeconds(11 * 60));
        call(put("/api/activity/attempts/" + id + "/answers"), "student5", "{\"answers\":[]}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ATTEMPT_OVERDUE"));
        call(get("/api/activity/attempts/" + id), "student5", null)
                .andExpect(jsonPath("$.state").value("FINISHED"))
                .andExpect(jsonPath("$.autoFinished").value(true))
                .andExpect(jsonPath("$.points").value(2.0));
    }

    @Test
    void invalid_quizWindowAttemptsAndQuestions() throws Exception {
        long quiz = quizWithQuestions(",\"openAt\":\"2026-12-01T00:00:00Z\",\"closeAt\":\"2026-12-02T00:00:00Z\"");
        call(post("/api/activity/activities/" + quiz + "/attempts"), "student1", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("QUIZ_NOT_OPEN"));
        clock.set("2026-12-03T00:00:00Z");
        call(post("/api/activity/activities/" + quiz + "/attempts"), "student1", null)
                .andExpect(jsonPath("$.error").value("QUIZ_CLOSED"));
        clock.set("2026-12-01T12:00:00Z");
        long id = read(call(post("/api/activity/activities/" + quiz + "/attempts"), "student1", null)).get("id").asLong();
        // Teachers do not attempt; nobody else answers student1's attempt.
        call(post("/api/activity/activities/" + quiz + "/attempts"), "teacher1", null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("NO_ATTEMPT_PERMISSION"));
        call(put("/api/activity/attempts/" + id + "/answers"), "student2", "{\"answers\":[]}").andExpect(status().isNotFound());
        call(get("/api/activity/attempts/" + id), "student2", null).andExpect(status().isNotFound());
        call(get("/api/activity/attempts/" + id), "teacher1", null).andExpect(status().isOk());
        // Questions are frozen once attempted.
        call(put("/api/activity/activities/" + quiz + "/questions"), "teacher1", QUESTIONS).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("QUIZ_HAS_ATTEMPTS"));
        long empty = create("CS101", "teacher1", "{\"type\":\"QUIZ\",\"name\":\"Empty\"}");
        call(post("/api/activity/activities/" + empty + "/attempts"), "student1", null)
                .andExpect(jsonPath("$.error").value("QUIZ_EMPTY"));
        call(put("/api/activity/activities/" + empty + "/questions"), "teacher1",
                "[{\"type\":\"MULTICHOICE\",\"text\":\"?\",\"choices\":[{\"text\":\"a\",\"correct\":true},{\"text\":\"b\",\"correct\":true}]}]")
                .andExpect(jsonPath("$.error").value("INVALID_CHOICES"));
        call(put("/api/activity/activities/" + empty + "/questions"), "teacher1",
                "[{\"type\":\"ESSAY\",\"text\":\"?\"}]").andExpect(jsonPath("$.error").value("INVALID_QUESTION"));
        call(put("/api/activity/activities/" + empty + "/questions"), "student1", QUESTIONS).andExpect(status().isForbidden());
    }

    @Test
    void normal_deletingAQuizRemovesItsGradeItem() throws Exception {
        long quiz = quizWithQuestions("");
        call(delete("/api/activity/activities/" + quiz), "teacher1", null).andExpect(status().isNoContent());
        call(get("/api/grading/courses/CS101/items"), "teacher1", null)
                .andExpect(jsonPath("$[*].name").value(not(hasItem("Quiz 1"))));
    }
}
