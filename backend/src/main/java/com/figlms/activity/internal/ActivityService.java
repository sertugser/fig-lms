package com.figlms.activity.internal;

import com.figlms.ApiException;
import com.figlms.activity.internal.ActivityRepository.ActivityRow;
import com.figlms.advising.api.CompletionService;
import com.figlms.advising.api.CompletionState;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseStructure;
import com.figlms.course.api.CourseSummary;
import com.figlms.files.api.FileNames;
import com.figlms.files.api.FileStore;
import com.figlms.files.api.PrivateFiles;
import com.figlms.files.api.StoredFile;
import com.figlms.grading.api.GradebookService;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Adding, changing, hiding and deleting activities and resources (REQ-ACT-01), pages (REQ-ACT-04), URLs (REQ-ACT-05)
 * and the files of a file resource (REQ-ACT-04). Forums and quizzes have their own services for what happens inside
 * them.
 *
 * <p>Who sees what: users who may enter the course see the visible activities of the sections they may see; hidden
 * activities are for {@code moodle/course:viewhiddenactivities}. Everything else answers 404, so the answer does not
 * tell that a hidden activity exists (Moodle's {@code require_course_login()} with {@code $cm->uservisible}).
 */
@Service
@Transactional
class ActivityService {

    static final String FILE_COMPONENT = "activity";
    static final String FILE_AREA = "content";

    /** Moodle's limit on the attempts setting of a quiz. */
    static final int MAX_ATTEMPTS = 30;
    /** Most files one resource holds. */
    static final int MAX_FILES = 20;

    /**
     * Settings sent by the teacher; {@code null} keeps the old value (on update) or takes the default (on create). A
     * date of {@code 1970-01-01T00:00:00Z} removes it, as for assignments; a time limit or grade to pass of 0 removes
     * it.
     */
    record ActivityInput(ActivityType type, String name, String intro, Integer section, Boolean visible,
            String completion, String content, String url, Instant openAt, Instant closeAt, Integer timeLimitMinutes,
            Integer attemptsAllowed, Double gradeMax, Double gradePass, String gradingMethod) {
    }

    /** An activity on the course page. {@code done}: the caller completed it (activity completion). */
    record ActivitySummary(long id, String course, ActivityType type, String name, boolean visible, int section,
            String completion, boolean done, Instant openAt, Instant closeAt, String url) {
    }

    record FileView(long id, String filename, String mimetype, long size, String url) {
    }

    /** One activity with everything its page shows. */
    record ActivityView(long id, String course, String courseName, ActivityType type, String name, String intro,
            boolean visible, int section, String completion, boolean done, String content, String url,
            List<FileView> files, Instant openAt, Instant closeAt, Integer timeLimitMinutes, Integer attemptsAllowed,
            Double gradeMax, Double gradePass, String gradingMethod, boolean canManage, Instant timeModified) {
    }

    private final ActivityRepository repository;
    private final CourseCatalog courses;
    private final AccessControl access;
    private final CourseStructure structure;
    private final UserDirectory users;
    private final CompletionService completion;
    private final GradebookService gradebook;
    private final FileStore files;
    private final QuizGrader grader;
    private final PrivateFiles privateFiles;
    private final Clock clock;

    ActivityService(ActivityRepository repository, CourseCatalog courses, AccessControl access,
            CourseStructure structure, UserDirectory users, CompletionService completion, GradebookService gradebook,
            FileStore files, QuizGrader grader, PrivateFiles privateFiles, Clock clock) {
        this.privateFiles = privateFiles;
        this.repository = repository;
        this.courses = courses;
        this.access = access;
        this.structure = structure;
        this.users = users;
        this.completion = completion;
        this.gradebook = gradebook;
        this.files = files;
        this.grader = grader;
        this.clock = clock;
    }

    // ---- reading

    @Transactional(readOnly = true)
    List<ActivitySummary> list(String caller, String shortname) {
        CourseSummary course = courses.require(shortname);
        access.requireCourseAccess(caller, course.id());
        UserAccount user = users.require(caller);
        List<ActivitySummary> result = new ArrayList<>();
        for (ActivityRow row : repository.inCourse(course.id())) {
            if (mayView(caller, row)) {
                result.add(new ActivitySummary(row.id(), course.shortname(), row.type(), row.name(), row.visible(),
                        structure.sectionOf(row.key()), row.completion(), done(row, user.id()), row.openAt(),
                        row.closeAt(), row.externalUrl()));
            }
        }
        return result;
    }

    @Transactional(readOnly = true)
    ActivityView get(String caller, long id) {
        ActivityRow row = requireView(caller, id);
        return view(caller, row);
    }

    /** The row, when the caller may see it; otherwise 404 {@code ACTIVITY_NOT_FOUND}. */
    ActivityRow requireView(String caller, long id) {
        ActivityRow row = repository.find(id).orElseThrow(ActivityService::notFound);
        access.requireCourseAccess(caller, row.courseId());
        if (!mayView(caller, row)) {
            throw notFound();
        }
        return row;
    }

    ActivityRow requireType(ActivityRow row, ActivityType type) {
        if (row.type() != type) {
            throw ApiException.invalid("WRONG_ACTIVITY_TYPE", "This activity is not a " + type.name().toLowerCase(Locale.ROOT) + ".");
        }
        return row;
    }

    boolean mayView(String caller, ActivityRow row) {
        if (!row.visible() && !access.has(caller, row.courseId(), Capability.VIEW_HIDDEN_ACTIVITIES)) {
            return false;
        }
        return structure.sectionVisibleTo(caller, row.courseId(), structure.sectionOf(row.key()));
    }

    static ApiException notFound() {
        return ApiException.notFound("ACTIVITY_NOT_FOUND", "There is no such activity, or you may not see it.");
    }

    // ---- changing

    ActivityView create(String caller, String shortname, ActivityInput in) {
        CourseSummary course = courses.require(shortname);
        access.require(caller, course.id(), Capability.MANAGE_ACTIVITIES);
        UserAccount user = users.require(caller);
        if (in == null || in.type() == null) {
            throw ApiException.invalid("TYPE_REQUIRED", "Choose the type of the activity or resource.");
        }
        ActivityType type = in.type();
        boolean quiz = type == ActivityType.QUIZ;
        Instant now = clock.instant();
        ActivityRow defaults = new ActivityRow(0, course.id(), type, null, "", true, "NONE", null, null, null, null,
                null, quiz ? 1 : null, quiz ? 10.0 : null, null, quiz ? "HIGHEST" : null, null, user.id(), now, now);
        ActivityRow row = merge(defaults, in);
        int section = in.section() == null ? 0 : in.section();
        requireSection(course.id(), section);
        long id = repository.insert(row, now);
        String key = type.key(id);
        completion.registerActivity(course.id(), key, row.name());
        structure.place(course.id(), key, section);
        if (quiz) {
            long itemId = gradebook.createActivityItem(course.id(), key, row.name(), 0, row.gradeMax(), row.gradePass());
            repository.setGradeItem(id, itemId);
        }
        return view(caller, repository.find(id).orElseThrow());
    }

    ActivityView update(String caller, long id, ActivityInput in) {
        ActivityRow old = repository.find(id).orElseThrow(ActivityService::notFound);
        access.require(caller, old.courseId(), Capability.MANAGE_ACTIVITIES);
        if (in.type() != null && in.type() != old.type()) {
            throw ApiException.invalid("TYPE_CANNOT_CHANGE", "The type of an activity cannot be changed.");
        }
        ActivityRow row = merge(old, in);
        if (in.section() != null) {
            requireSection(row.courseId(), in.section());
            structure.place(row.courseId(), row.key(), in.section());
        }
        repository.update(row, clock.instant());
        completion.registerActivity(row.courseId(), row.key(), row.name());
        if (row.gradeItemId() != null) {
            gradebook.updateActivityItem(row.gradeItemId(), row.name(), row.gradeMax(), row.gradePass());
            if (!Objects.equals(old.gradeMax(), row.gradeMax()) || !Objects.equals(old.gradePass(), row.gradePass())
                    || !Objects.equals(old.gradingMethod(), row.gradingMethod())) {
                grader.regrade(repository.find(id).orElseThrow());
            }
        }
        return view(caller, repository.find(id).orElseThrow());
    }

    void delete(String caller, long id) {
        ActivityRow row = repository.find(id).orElseThrow(ActivityService::notFound);
        access.require(caller, row.courseId(), Capability.MANAGE_ACTIVITIES);
        completion.removeActivity(row.key());
        files.deleteArea(FILE_COMPONENT, FILE_AREA, id);
        repository.delete(id);
        if (row.gradeItemId() != null) {
            gradebook.deleteActivityItem(row.gradeItemId());
        }
    }

    /** The caller opened a page, file or URL: with the completion rule "view" this completes it (REQ-ADV-02). */
    void viewed(String caller, long id) {
        ActivityRow row = requireView(caller, id);
        UserAccount user = users.require(caller);
        if ("VIEW".equals(row.completion()) && access.isEnrolled(user.id(), row.courseId(), true)) {
            completion.recordActivityCompletion(row.key(), user.id(), CompletionState.COMPLETE);
        }
    }

    // ---- files of a file resource

    List<FileView> addFiles(String caller, long id, List<MultipartFile> uploads) {
        ActivityRow row = repository.find(id).orElseThrow(ActivityService::notFound);
        access.require(caller, row.courseId(), Capability.MANAGE_ACTIVITIES);
        requireType(row, ActivityType.RESOURCE);
        UserAccount user = users.require(caller);
        List<MultipartFile> nonEmpty = uploads == null ? List.of() : uploads.stream().filter(u -> !u.isEmpty()).toList();
        if (nonEmpty.isEmpty()) {
            throw ApiException.invalid("NO_FILES", "Choose at least one file.");
        }
        List<StoredFile> existing = files.list(FILE_COMPONENT, FILE_AREA, id);
        Set<String> names = new HashSet<>();
        existing.forEach(f -> names.add(f.filename()));
        long max = files.maxUploadBytes(0, 0);
        for (MultipartFile upload : nonEmpty) {
            String name = FileNames.clean(upload.getOriginalFilename());
            if (name.isEmpty()) {
                throw ApiException.invalid("INVALID_FILENAME", "The file name is not valid.");
            }
            if (upload.getSize() > max) {
                throw ApiException.invalid("FILE_TOO_LARGE", name + " is larger than the maximum size of " + max + " bytes.");
            }
            names.add(name);
        }
        if (names.size() > MAX_FILES) {
            throw ApiException.invalid("TOO_MANY_FILES", "A file resource can hold at most " + MAX_FILES + " files.");
        }
        for (MultipartFile upload : nonEmpty) {
            try (InputStream in = upload.getInputStream()) {
                files.store(FILE_COMPONENT, FILE_AREA, id, upload.getOriginalFilename(), contentType(upload), in, user.id());
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        repository.update(row, clock.instant());
        return fileViews(id);
    }

    /**
     * Copies files of the caller's private files into a file resource (REQ-FIL-08, Moodle's file picker with the
     * "Private files" repository). The content is shared, not stored twice (REQ-FIL-01); a file of the same name is
     * replaced.
     */
    List<FileView> addPrivateFiles(String caller, long id, List<Long> fileIds) {
        ActivityRow row = repository.find(id).orElseThrow(ActivityService::notFound);
        access.require(caller, row.courseId(), Capability.MANAGE_ACTIVITIES);
        requireType(row, ActivityType.RESOURCE);
        UserAccount user = users.require(caller);
        if (fileIds == null || fileIds.isEmpty()) {
            throw ApiException.invalid("NO_FILES", "Choose at least one file.");
        }
        List<StoredFile> sources = fileIds.stream().distinct()
                .map(fileId -> privateFiles.ownedBy(user.id(), fileId).orElseThrow(
                        () -> ApiException.notFound("FILE_NOT_FOUND", "Sorry, the requested file could not be found")))
                .toList();
        Set<String> names = new HashSet<>();
        files.list(FILE_COMPONENT, FILE_AREA, id).forEach(f -> names.add(f.filename()));
        sources.forEach(f -> names.add(f.filename()));
        if (names.size() > MAX_FILES) {
            throw ApiException.invalid("TOO_MANY_FILES", "A file resource can hold at most " + MAX_FILES + " files.");
        }
        for (StoredFile source : sources) {
            try (InputStream in = files.open(source)) {
                files.store(FILE_COMPONENT, FILE_AREA, id, source.filename(), source.mimetype(), in, user.id());
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        repository.update(row, clock.instant());
        return fileViews(id);
    }

    void deleteFile(String caller, long id, long fileId) {
        ActivityRow row = repository.find(id).orElseThrow(ActivityService::notFound);
        access.require(caller, row.courseId(), Capability.MANAGE_ACTIVITIES);
        StoredFile file = files.find(fileId)
                .filter(f -> FILE_COMPONENT.equals(f.component()) && FILE_AREA.equals(f.area()) && f.itemId() == id)
                .orElseThrow(() -> ApiException.notFound("FILE_NOT_FOUND", "Sorry, the requested file could not be found"));
        files.delete(file.id());
        repository.update(row, clock.instant());
    }

    List<FileView> fileViews(long id) {
        return files.list(FILE_COMPONENT, FILE_AREA, id).stream()
                .map(f -> new FileView(f.id(), f.filename(), f.mimetype(), f.size(), "/api/files/" + f.id())).toList();
    }

    // ---- helpers

    private ActivityView view(String caller, ActivityRow row) {
        CourseSummary course = courses.findById(row.courseId()).orElseThrow();
        UserAccount user = users.require(caller);
        return new ActivityView(row.id(), course.shortname(), course.fullname(), row.type(), row.name(), row.intro(),
                row.visible(), structure.sectionOf(row.key()), row.completion(), done(row, user.id()), row.content(),
                row.externalUrl(), row.type() == ActivityType.RESOURCE ? fileViews(row.id()) : List.of(), row.openAt(),
                row.closeAt(), row.timeLimitSeconds() == null ? null : row.timeLimitSeconds() / 60,
                row.attemptsAllowed(), row.gradeMax(), row.gradePass(), row.gradingMethod(),
                access.has(caller, row.courseId(), Capability.MANAGE_ACTIVITIES), row.timeModified());
    }

    private boolean done(ActivityRow row, long userId) {
        if ("NONE".equals(row.completion())) {
            return false;
        }
        CompletionState state = completion.activityState(row.key(), userId);
        return state == CompletionState.COMPLETE || state == CompletionState.COMPLETE_PASS;
    }

    private void requireSection(long courseId, int section) {
        if (!structure.sectionExists(courseId, section)) {
            throw ApiException.invalid("UNKNOWN_SECTION", "There is no section " + section + " in this course.");
        }
    }

    /** The old row with the given settings applied, checked as Moodle's settings forms check them. */
    private ActivityRow merge(ActivityRow old, ActivityInput in) {
        ActivityType type = old.type();
        String name = validName(first(in.name() == null ? null : in.name().strip(), old.name()));
        String intro = first(in.intro(), old.intro());
        if (intro.length() > 20_000) {
            throw ApiException.invalid("FIELD_TOO_LONG", "The description can have at most 20000 characters.");
        }
        boolean visible = first(in.visible(), old.visible());
        String completionRule = in.completion() != null ? in.completion().toUpperCase(Locale.ROOT) : old.completion();
        if (!type.allows(completionRule)) {
            throw ApiException.invalid("INVALID_COMPLETION", "This completion rule is not available for this type.");
        }
        String content = type == ActivityType.PAGE ? validContent(first(in.content(), old.content())) : old.content();
        String url = type == ActivityType.URL ? validUrl(first(in.url(), old.externalUrl())) : old.externalUrl();
        QuizSettings quiz = type == ActivityType.QUIZ ? quizSettings(old, in, completionRule) : QuizSettings.of(old);
        return new ActivityRow(old.id(), old.courseId(), type, name, intro, visible, completionRule, content, url,
                quiz.openAt(), quiz.closeAt(), quiz.timeLimit(), quiz.attempts(), quiz.gradeMax(), quiz.gradePass(),
                quiz.gradingMethod(), old.gradeItemId(), old.createdBy(), old.timeCreated(), old.timeModified());
    }

    /** The quiz columns of a row. */
    private record QuizSettings(Instant openAt, Instant closeAt, Integer timeLimit, Integer attempts, Double gradeMax,
            Double gradePass, String gradingMethod) {

        static QuizSettings of(ActivityRow row) {
            return new QuizSettings(row.openAt(), row.closeAt(), row.timeLimitSeconds(), row.attemptsAllowed(),
                    row.gradeMax(), row.gradePass(), row.gradingMethod());
        }
    }

    private static QuizSettings quizSettings(ActivityRow old, ActivityInput in, String completionRule) {
        Instant openAt = in.openAt() != null ? noneIfEpoch(in.openAt()) : old.openAt();
        Instant closeAt = in.closeAt() != null ? noneIfEpoch(in.closeAt()) : old.closeAt();
        if (openAt != null && closeAt != null && !closeAt.isAfter(openAt)) {
            throw ApiException.invalid("CLOSE_BEFORE_OPEN", "You have specified a close date before the open date.");
        }
        Integer timeLimit = in.timeLimitMinutes() == null ? old.timeLimitSeconds() : timeLimitSeconds(in.timeLimitMinutes());
        int attempts = validAttempts(first(in.attemptsAllowed(), old.attemptsAllowed()));
        double gradeMax = validGradeMax(first(in.gradeMax(), old.gradeMax()));
        Double gradePass = validGradePass(in.gradePass() != null ? (in.gradePass() == 0 ? null : in.gradePass()) : old.gradePass(),
                gradeMax);
        String gradingMethod = in.gradingMethod() != null ? in.gradingMethod().toUpperCase(Locale.ROOT) : old.gradingMethod();
        if (!List.of("HIGHEST", "AVERAGE", "FIRST", "LAST").contains(gradingMethod)) {
            throw ApiException.invalid("INVALID_GRADING_METHOD", "Grading method must be HIGHEST, AVERAGE, FIRST or LAST.");
        }
        if ("PASS".equals(completionRule) && gradePass == null) {
            throw ApiException.invalid("PASS_GRADE_REQUIRED", "This quiz does not have a grade to pass set. Set one first.");
        }
        return new QuizSettings(openAt, closeAt, timeLimit, attempts, gradeMax, gradePass, gradingMethod);
    }

    private static String validName(String name) {
        if (name == null || name.isEmpty()) {
            throw ApiException.invalid("NAME_REQUIRED", "You must supply a value here.");
        }
        if (name.length() > 255) {
            throw ApiException.invalid("NAME_TOO_LONG", "The name can have at most 255 characters.");
        }
        return name;
    }

    private static String validContent(String content) {
        if (content == null || content.isBlank()) {
            throw ApiException.invalid("CONTENT_REQUIRED", "A page needs content.");
        }
        if (content.length() > 200_000) {
            throw ApiException.invalid("FIELD_TOO_LONG", "The page content is too long.");
        }
        return content;
    }

    private static Integer timeLimitSeconds(int minutes) {
        if (minutes < 0 || minutes > 24 * 60) {
            throw ApiException.invalid("INVALID_TIME_LIMIT", "The time limit must be from 0 to 1440 minutes.");
        }
        return minutes == 0 ? null : minutes * 60;
    }

    private static int validAttempts(Integer attempts) {
        if (attempts == null || attempts < 0 || attempts > MAX_ATTEMPTS) {
            throw ApiException.invalid("INVALID_ATTEMPTS", "Attempts allowed must be from 0 (unlimited) to " + MAX_ATTEMPTS + ".");
        }
        return attempts;
    }

    private static double validGradeMax(Double gradeMax) {
        if (gradeMax == null || gradeMax <= 0 || gradeMax > 1000) {
            throw ApiException.invalid("INVALID_MAX_GRADE", "The maximum grade must be greater than 0 and at most 1000.");
        }
        return gradeMax;
    }

    private static Double validGradePass(Double gradePass, double gradeMax) {
        if (gradePass != null && (gradePass < 0 || gradePass > gradeMax)) {
            throw ApiException.invalid("INVALID_GRADE_PASS", "The grade to pass can not be greater than the maximum possible grade " + gradeMax);
        }
        return gradePass;
    }

    private static <T> T first(T value, T fallback) {
        return value != null ? value : fallback;
    }

    /** Moodle {@code url} accepts many schemes; only web addresses are allowed here, so a link can never run script. */
    static String validUrl(String value) {
        if (value == null || value.isBlank()) {
            throw ApiException.invalid("INVALID_URL", "Enter a valid web address that starts with http:// or https://.");
        }
        String url = value.strip();
        try {
            URI uri = new URI(url);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if (!(scheme.equals("http") || scheme.equals("https")) || uri.getHost() == null || url.length() > 2048) {
                throw ApiException.invalid("INVALID_URL", "Enter a valid web address that starts with http:// or https://.");
            }
        } catch (URISyntaxException e) {
            throw ApiException.invalid("INVALID_URL", "Enter a valid web address that starts with http:// or https://.");
        }
        return url;
    }

    private static Instant noneIfEpoch(Instant instant) {
        return instant.equals(Instant.EPOCH) ? null : instant;
    }

    private static String contentType(MultipartFile upload) {
        String type = upload.getContentType();
        return type == null || type.isBlank() ? "application/octet-stream" : type;
    }
}
