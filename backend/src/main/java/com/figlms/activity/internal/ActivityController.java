package com.figlms.activity.internal;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Activities and resources, under {@code /api/activity} (REQ-ACT-01..05).
 *
 * <pre>
 * GET    /courses/{c}/activities           the activities the caller may see                    course access
 * POST   /courses/{c}/activities           {type, name, intro, section, visible, completion, ...}  moodle/course:manageactivities
 * GET    /activities/{id}                  settings and content
 * PUT    /activities/{id}                  change settings (null keeps)                          moodle/course:manageactivities
 * DELETE /activities/{id}                                                                        moodle/course:manageactivities
 * POST   /activities/{id}/view             the caller opened it (completion "view")
 * POST   /activities/{id}/files            multipart files: add files to a file resource         moodle/course:manageactivities
 * POST   /activities/{id}/files/private    {fileIds}: copy the caller's private files in          moodle/course:manageactivities
 * DELETE /activities/{id}/files/{fileId}                                                         moodle/course:manageactivities
 *
 * GET    /activities/{id}/discussions      forum: discussions
 * POST   /activities/{id}/discussions      {subject, message}                                    mod/forum:startdiscussion
 * GET    /discussions/{id}                 the posts
 * POST   /discussions/{id}/posts           {parentId, message}                                   mod/forum:replypost
 * PUT    /posts/{id}                       {message, subject}   author (30 min) or editor
 * DELETE /posts/{id}                       author (30 min, no replies) or mod/forum:deleteanypost
 *
 * GET    /activities/{id}/quiz             the quiz page: attempts, grade, may the caller start
 * GET    /activities/{id}/questions        with the right answers                                moodle/course:manageactivities
 * PUT    /activities/{id}/questions        [{type, text, points, choices: [{text, correct}]}]    moodle/course:manageactivities
 * POST   /activities/{id}/attempts         start or continue                                     mod/quiz:attempt
 * GET    /attempts/{id}                    the owner, or mod/quiz:viewreports
 * PUT    /attempts/{id}/answers            {answers: [{questionId, choiceId, text}]}             owner, before the deadline
 * POST   /attempts/{id}/finish             {answers} (optional): submit all and finish           owner
 * GET    /activities/{id}/results          every student's attempts and grade                    mod/quiz:viewreports
 * </pre>
 */
@RestController
@RequestMapping("/api/activity")
class ActivityController {

    record NewDiscussion(String subject, String message) {
    }

    record NewPost(Long parentId, String message) {
    }

    record PostChange(String message, String subject) {
    }

    record Deleted(boolean discussionDeleted) {
    }

    record PrivateFileIds(List<Long> fileIds) {
    }

    private final ActivityService activities;
    private final ForumService forums;
    private final QuizService quizzes;

    ActivityController(ActivityService activities, ForumService forums, QuizService quizzes) {
        this.activities = activities;
        this.forums = forums;
        this.quizzes = quizzes;
    }

    // ---- activities

    @GetMapping("/courses/{shortname}/activities")
    List<ActivityService.ActivitySummary> list(@PathVariable String shortname, Authentication caller) {
        return activities.list(caller.getName(), shortname);
    }

    @PostMapping("/courses/{shortname}/activities")
    @ResponseStatus(HttpStatus.CREATED)
    ActivityService.ActivityView create(@PathVariable String shortname, @RequestBody ActivityService.ActivityInput body,
            Authentication caller) {
        return activities.create(caller.getName(), shortname, body);
    }

    @GetMapping("/activities/{id}")
    ActivityService.ActivityView get(@PathVariable long id, Authentication caller) {
        return activities.get(caller.getName(), id);
    }

    @PutMapping("/activities/{id}")
    ActivityService.ActivityView update(@PathVariable long id, @RequestBody ActivityService.ActivityInput body,
            Authentication caller) {
        return activities.update(caller.getName(), id, body);
    }

    @DeleteMapping("/activities/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id, Authentication caller) {
        activities.delete(caller.getName(), id);
    }

    @PostMapping("/activities/{id}/view")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void viewed(@PathVariable long id, Authentication caller) {
        activities.viewed(caller.getName(), id);
    }

    @PostMapping(path = "/activities/{id}/files", consumes = "multipart/form-data")
    List<ActivityService.FileView> addFiles(@PathVariable long id,
            @RequestPart(name = "files", required = false) List<MultipartFile> files, Authentication caller) {
        return activities.addFiles(caller.getName(), id, files);
    }

    @PostMapping("/activities/{id}/files/private")
    List<ActivityService.FileView> addPrivateFiles(@PathVariable long id, @RequestBody PrivateFileIds body,
            Authentication caller) {
        return activities.addPrivateFiles(caller.getName(), id, body.fileIds());
    }

    @DeleteMapping("/activities/{id}/files/{fileId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteFile(@PathVariable long id, @PathVariable long fileId, Authentication caller) {
        activities.deleteFile(caller.getName(), id, fileId);
    }

    // ---- forum

    @GetMapping("/activities/{id}/discussions")
    ForumService.ForumView discussions(@PathVariable long id, Authentication caller) {
        return forums.discussions(caller.getName(), id);
    }

    @PostMapping("/activities/{id}/discussions")
    @ResponseStatus(HttpStatus.CREATED)
    ForumService.DiscussionView start(@PathVariable long id, @RequestBody NewDiscussion body, Authentication caller) {
        return forums.start(caller.getName(), id, body.subject(), body.message());
    }

    @GetMapping("/discussions/{id}")
    ForumService.DiscussionView discussion(@PathVariable long id, Authentication caller) {
        return forums.discussion(caller.getName(), id);
    }

    @PostMapping("/discussions/{id}/posts")
    @ResponseStatus(HttpStatus.CREATED)
    ForumService.DiscussionView reply(@PathVariable long id, @RequestBody NewPost body, Authentication caller) {
        return forums.reply(caller.getName(), id, body.parentId(), body.message());
    }

    @PutMapping("/posts/{id}")
    ForumService.DiscussionView edit(@PathVariable long id, @RequestBody PostChange body, Authentication caller) {
        return forums.edit(caller.getName(), id, body.message(), body.subject());
    }

    @DeleteMapping("/posts/{id}")
    Deleted deletePost(@PathVariable long id, Authentication caller) {
        return new Deleted(forums.delete(caller.getName(), id));
    }

    // ---- quiz

    @GetMapping("/activities/{id}/quiz")
    QuizService.QuizView quiz(@PathVariable long id, Authentication caller) {
        return quizzes.view(caller.getName(), id);
    }

    @GetMapping("/activities/{id}/questions")
    List<QuizService.QuestionView> questions(@PathVariable long id, Authentication caller) {
        return quizzes.questions(caller.getName(), id);
    }

    @PutMapping("/activities/{id}/questions")
    List<QuizService.QuestionView> setQuestions(@PathVariable long id, @RequestBody List<QuizService.QuestionInput> body,
            Authentication caller) {
        return quizzes.setQuestions(caller.getName(), id, body);
    }

    @PostMapping("/activities/{id}/attempts")
    QuizService.AttemptView startAttempt(@PathVariable long id, Authentication caller) {
        return quizzes.start(caller.getName(), id);
    }

    @GetMapping("/attempts/{id}")
    QuizService.AttemptView attempt(@PathVariable long id, Authentication caller) {
        return quizzes.attempt(caller.getName(), id);
    }

    @PutMapping("/attempts/{id}/answers")
    QuizService.AttemptView saveAnswers(@PathVariable long id, @RequestBody QuizService.AnswersInput body,
            Authentication caller) {
        return quizzes.saveAnswers(caller.getName(), id, body == null ? List.of() : body.answers());
    }

    @PostMapping("/attempts/{id}/finish")
    QuizService.AttemptView finish(@PathVariable long id, @RequestBody(required = false) QuizService.AnswersInput body,
            Authentication caller) {
        return quizzes.finish(caller.getName(), id, body == null ? null : body.answers());
    }

    @GetMapping("/activities/{id}/results")
    List<QuizService.ResultRow> results(@PathVariable long id, Authentication caller) {
        return quizzes.results(caller.getName(), id);
    }
}
