package com.figlms.activity.internal;

import com.figlms.ApiException;
import com.figlms.activity.internal.ActivityRepository.ActivityRow;
import com.figlms.activity.internal.ActivityRepository.AnswerRow;
import com.figlms.activity.internal.ActivityRepository.AttemptRow;
import com.figlms.activity.internal.ActivityRepository.ChoiceRow;
import com.figlms.activity.internal.ActivityRepository.QuestionRow;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.course.api.CourseStructure;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.Role;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Quizzes (REQ-ACT-02): the teacher writes multiple choice, true/false and short answer questions; students attempt
 * the quiz inside its open window, within the time limit and the allowed number of attempts; answers are saved as they
 * are given and marked when the attempt is finished. An attempt whose time ran out is finished with the answers saved
 * until then (Moodle's default "Open attempts are submitted automatically").
 */
@Service
@Transactional
class QuizService {

    static final int MAX_QUESTIONS = 100;
    static final int MAX_CHOICES = 10;

    record ChoiceInput(String text, Boolean correct) {
    }

    record QuestionInput(String type, String text, Double points, List<ChoiceInput> choices) {
    }

    /** A question as the teacher edits it, with the right answers. */
    record QuestionView(long id, int position, String type, String text, double points, List<ChoiceView> choices) {
    }

    record ChoiceView(long id, String text, Boolean correct) {
    }

    record AttemptSummary(long id, int attemptNumber, String state, Instant startedAt, Instant deadline,
            Instant finishedAt, Double points, Double grade, boolean autoFinished) {
    }

    /** The quiz page: the caller's attempts and whether they may start one. */
    record QuizView(long id, int questionCount, double totalPoints, Double gradeMax, String gradingMethod,
            Integer attemptsAllowed, Instant openAt, Instant closeAt, Integer timeLimitMinutes,
            List<AttemptSummary> attempts, Double quizGrade, boolean canAttempt, String refusal, Long openAttemptId,
            boolean canManage, boolean canViewReports, boolean hasAttempts, List<QuestionView> questions) {
    }

    record AnswerInput(Long questionId, Long choiceId, String text) {
    }

    record AnswersInput(List<AnswerInput> answers) {
    }

    /** One question of an attempt; the marking fields are filled in once the attempt is finished. */
    record AttemptQuestion(long id, String type, String text, double points, List<ChoiceView> choices, Long choiceId,
            String textAnswer, Boolean right, Double earned, List<String> rightAnswers) {
    }

    record AttemptView(long id, long quizId, String quizName, String course, String student, String studentName,
            int attemptNumber, String state, Instant startedAt, Instant deadline, Instant finishedAt,
            Long secondsLeft, Double points, double totalPoints, Double grade, Double gradeMax, boolean autoFinished,
            List<AttemptQuestion> questions) {
    }

    record ResultRow(String username, String fullName, int attempts, Double quizGrade, Instant lastFinished,
            Long openAttemptId, List<AttemptSummary> attemptList) {
    }

    private final ActivityRepository repository;
    private final ActivityService activities;
    private final QuizGrader grader;
    private final AccessControl access;
    private final CourseStructure structure;
    private final CourseCatalog courses;
    private final UserDirectory users;
    private final Clock clock;

    QuizService(ActivityRepository repository, ActivityService activities, QuizGrader grader, AccessControl access,
            CourseStructure structure, CourseCatalog courses, UserDirectory users, Clock clock) {
        this.courses = courses;
        this.repository = repository;
        this.activities = activities;
        this.grader = grader;
        this.access = access;
        this.structure = structure;
        this.users = users;
        this.clock = clock;
    }

    // ---- questions

    @Transactional(readOnly = true)
    List<QuestionView> questions(String caller, long quizId) {
        ActivityRow quiz = quiz(caller, quizId);
        access.require(caller, quiz.courseId(), Capability.MANAGE_ACTIVITIES);
        return questionViews(quiz.id(), true);
    }

    /** Replaces every question of the quiz. Refused once someone attempted it, as Moodle does. */
    List<QuestionView> setQuestions(String caller, long quizId, List<QuestionInput> input) {
        ActivityRow quiz = quiz(caller, quizId);
        access.require(caller, quiz.courseId(), Capability.MANAGE_ACTIVITIES);
        if (repository.hasAttempts(quiz.id())) {
            throw ApiException.conflict("QUIZ_HAS_ATTEMPTS",
                    "You cannot add or remove questions because this quiz has been attempted.");
        }
        List<QuestionInput> questions = input == null ? List.of() : input;
        if (questions.size() > MAX_QUESTIONS) {
            throw ApiException.invalid("TOO_MANY_QUESTIONS", "A quiz can have at most " + MAX_QUESTIONS + " questions.");
        }
        List<QuestionInput> checked = new ArrayList<>();
        for (int i = 0; i < questions.size(); i++) {
            checked.add(validQuestion(questions.get(i), i + 1));
        }
        repository.deleteQuestions(quiz.id());
        int position = 1;
        for (QuestionInput q : checked) {
            long id = repository.insertQuestion(quiz.id(), position++, q.type(), q.text(), q.points());
            int choicePosition = 1;
            for (ChoiceInput c : q.choices()) {
                repository.insertChoice(id, choicePosition++, c.text(), c.correct());
            }
        }
        return questionViews(quiz.id(), true);
    }

    private static QuestionInput validQuestion(QuestionInput q, int number) {
        String where = "Question " + number + ": ";
        String type = questionType(q, where);
        String text = q.text() == null ? "" : q.text().strip();
        if (text.isEmpty() || text.length() > 10_000) {
            throw ApiException.invalid("QUESTION_TEXT_REQUIRED", where + "write the question (at most 10000 characters).");
        }
        double points = q.points() == null ? 1 : q.points();
        if (points <= 0 || points > 100) {
            throw ApiException.invalid("INVALID_POINTS", where + "points must be greater than 0 and at most 100.");
        }
        List<ChoiceInput> choices = filledChoices(q.choices(), where);
        List<ChoiceInput> checked = switch (type) {
            case "TRUEFALSE" -> trueFalseChoices(choices, where);
            case "MULTICHOICE" -> multipleChoices(choices, where);
            default -> acceptedAnswers(choices, where);
        };
        return new QuestionInput(type, text, points, checked);
    }

    private static String questionType(QuestionInput q, String where) {
        if (q == null || q.type() == null) {
            throw ApiException.invalid("INVALID_QUESTION", where + "choose the question type.");
        }
        String type = q.type().toUpperCase(Locale.ROOT);
        if (!List.of("MULTICHOICE", "TRUEFALSE", "SHORTANSWER").contains(type)) {
            throw ApiException.invalid("INVALID_QUESTION", where + "the type must be MULTICHOICE, TRUEFALSE or SHORTANSWER.");
        }
        return type;
    }

    /** The choices with a text, stripped; empty ones are dropped. */
    private static List<ChoiceInput> filledChoices(List<ChoiceInput> input, String where) {
        List<ChoiceInput> choices = new ArrayList<>();
        for (ChoiceInput c : input == null ? List.<ChoiceInput>of() : input) {
            String text = c == null || c.text() == null ? "" : c.text().strip();
            if (text.length() > 1000) {
                throw ApiException.invalid("INVALID_CHOICES", where + "an answer can have at most 1000 characters.");
            }
            if (!text.isEmpty()) {
                choices.add(new ChoiceInput(text, Boolean.TRUE.equals(c.correct())));
            }
        }
        return choices;
    }

    private static List<ChoiceInput> trueFalseChoices(List<ChoiceInput> choices, String where) {
        boolean trueIsRight = choices.stream().filter(ChoiceInput::correct).findFirst()
                .map(c -> c.text().equalsIgnoreCase("true")).orElseThrow(() -> ApiException.invalid(
                        "INVALID_CHOICES", where + "say whether the statement is true or false."));
        return List.of(new ChoiceInput("True", trueIsRight), new ChoiceInput("False", !trueIsRight));
    }

    private static List<ChoiceInput> multipleChoices(List<ChoiceInput> choices, String where) {
        if (choices.size() < 2 || choices.size() > MAX_CHOICES) {
            throw ApiException.invalid("INVALID_CHOICES", where + "give from 2 to " + MAX_CHOICES + " answers.");
        }
        if (choices.stream().filter(ChoiceInput::correct).count() != 1) {
            throw ApiException.invalid("INVALID_CHOICES", where + "mark exactly one answer as right.");
        }
        Set<String> seen = new HashSet<>();
        if (!choices.stream().allMatch(c -> seen.add(QuizGrader.normalized(c.text())))) {
            throw ApiException.invalid("INVALID_CHOICES", where + "two answers are the same.");
        }
        return choices;
    }

    private static List<ChoiceInput> acceptedAnswers(List<ChoiceInput> choices, String where) {
        if (choices.isEmpty() || choices.size() > MAX_CHOICES) {
            throw ApiException.invalid("INVALID_CHOICES", where + "give from 1 to " + MAX_CHOICES + " accepted answers.");
        }
        return choices.stream().map(c -> new ChoiceInput(c.text(), true)).toList();
    }

    private List<QuestionView> questionViews(long quizId, boolean withAnswers) {
        Map<Long, List<ChoiceRow>> choices = repository.choices(quizId).stream()
                .collect(Collectors.groupingBy(ChoiceRow::questionId));
        return repository.questions(quizId).stream().map(q -> new QuestionView(q.id(), q.position(), q.type(), q.text(),
                q.points(), choiceViews(q, choices.getOrDefault(q.id(), List.of()), withAnswers))).toList();
    }

    /** Short answer questions show no choices to a student: the accepted answers would give the answer away. */
    private static List<ChoiceView> choiceViews(QuestionRow q, List<ChoiceRow> choices, boolean withAnswers) {
        if (!withAnswers && "SHORTANSWER".equals(q.type())) {
            return List.of();
        }
        return choices.stream().map(c -> new ChoiceView(c.id(), c.text(), withAnswers ? c.correct() : null)).toList();
    }

    // ---- the quiz page

    QuizView view(String caller, long quizId) {
        ActivityRow quiz = quiz(caller, quizId);
        UserAccount user = users.require(caller);
        List<AttemptRow> mine = closeOverdue(quiz, repository.attempts(quiz.id(), user.id()));
        Optional<String> refusal = refusal(caller, quiz, mine);
        boolean manage = access.has(caller, quiz.courseId(), Capability.MANAGE_ACTIVITIES);
        OptionalDouble grade = grader.quizGrade(quiz, user.id());
        Long open = mine.stream().filter(a -> !a.finished()).map(AttemptRow::id).findFirst().orElse(null);
        return new QuizView(quiz.id(), repository.questions(quiz.id()).size(), grader.totalPoints(quiz.id()),
                quiz.gradeMax(), quiz.gradingMethod(), quiz.attemptsAllowed(), quiz.openAt(), quiz.closeAt(),
                quiz.timeLimitSeconds() == null ? null : quiz.timeLimitSeconds() / 60,
                mine.stream().map(QuizService::summary).toList(), grade.isPresent() ? grade.getAsDouble() : null,
                open != null || refusal.isEmpty(), open != null ? null : refusal.orElse(null), open, manage,
                access.has(caller, quiz.courseId(), Capability.QUIZ_VIEW_REPORTS), repository.hasAttempts(quiz.id()),
                manage ? questionViews(quiz.id(), true) : null);
    }

    /** Why the caller may not start an attempt now, as an error code; empty when they may. */
    private Optional<String> refusal(String caller, ActivityRow quiz, List<AttemptRow> mine) {
        Instant now = clock.instant();
        if (!access.has(caller, quiz.courseId(), Capability.QUIZ_ATTEMPT)) {
            return Optional.of("NO_ATTEMPT_PERMISSION");
        }
        if (repository.questions(quiz.id()).isEmpty()) {
            return Optional.of("QUIZ_EMPTY");
        }
        if (quiz.openAt() != null && now.isBefore(quiz.openAt())) {
            return Optional.of("QUIZ_NOT_OPEN");
        }
        if (quiz.closeAt() != null && !now.isBefore(quiz.closeAt())) {
            return Optional.of("QUIZ_CLOSED");
        }
        if (quiz.attemptsAllowed() != null && quiz.attemptsAllowed() > 0 && mine.size() >= quiz.attemptsAllowed()) {
            return Optional.of("NO_ATTEMPTS_LEFT");
        }
        return Optional.empty();
    }

    // ---- attempts

    /** Starts an attempt, or answers the one still in progress (Moodle's "Continue the last attempt"). */
    AttemptView start(String caller, long quizId) {
        ActivityRow quiz = quiz(caller, quizId);
        UserAccount user = users.require(caller);
        List<AttemptRow> mine = closeOverdue(quiz, repository.attempts(quiz.id(), user.id()));
        Optional<AttemptRow> open = mine.stream().filter(a -> !a.finished()).findFirst();
        if (open.isPresent()) {
            return attemptView(quiz, open.get(), false);
        }
        refusal(caller, quiz, mine).ifPresent(code -> {
            throw switch (code) {
                case "NO_ATTEMPT_PERMISSION" -> ApiException.forbidden(code, "You may not attempt this quiz.");
                case "QUIZ_EMPTY" -> ApiException.conflict(code, "This quiz has no questions yet.");
                case "QUIZ_NOT_OPEN" -> ApiException.conflict(code, "This quiz is not open yet.");
                case "QUIZ_CLOSED" -> ApiException.conflict(code, "This quiz closed.");
                default -> ApiException.conflict(code, "No more attempts are allowed.");
            };
        });
        Instant now = clock.instant();
        Instant deadline = quiz.timeLimitSeconds() == null ? null : now.plusSeconds(quiz.timeLimitSeconds());
        if (quiz.closeAt() != null && (deadline == null || quiz.closeAt().isBefore(deadline))) {
            deadline = quiz.closeAt();
        }
        long id = repository.insertAttempt(quiz.id(), user.id(), mine.size() + 1, now, deadline);
        return attemptView(quiz, repository.attempt(id).orElseThrow(), false);
    }

    AttemptView attempt(String caller, long attemptId) {
        AttemptRow attempt = repository.attempt(attemptId).orElseThrow(QuizService::attemptNotFound);
        ActivityRow quiz = repository.find(attempt.activityId()).orElseThrow(QuizService::attemptNotFound);
        boolean reviewer = requireAttemptAccess(caller, quiz, attempt);
        attempt = closeOverdue(quiz, List.of(attempt)).get(0);
        return attemptView(quiz, attempt, reviewer);
    }

    AttemptView saveAnswers(String caller, long attemptId, List<AnswerInput> answers) {
        AttemptRow attempt = ownOpenAttempt(caller, attemptId);
        ActivityRow quiz = repository.find(attempt.activityId()).orElseThrow();
        store(quiz, attempt, answers);
        return attemptView(quiz, repository.attempt(attemptId).orElseThrow(), false);
    }

    /** Saves the last answers and marks the attempt (Moodle "Submit all and finish"). */
    AttemptView finish(String caller, long attemptId, List<AnswerInput> answers) {
        AttemptRow attempt = ownOpenAttempt(caller, attemptId);
        ActivityRow quiz = repository.find(attempt.activityId()).orElseThrow();
        if (answers != null) {
            store(quiz, attempt, answers);
        }
        grader.finish(quiz, attempt, clock.instant(), false);
        return attemptView(quiz, repository.attempt(attemptId).orElseThrow(), false);
    }

    private AttemptRow ownOpenAttempt(String caller, long attemptId) {
        AttemptRow attempt = repository.attempt(attemptId).orElseThrow(QuizService::attemptNotFound);
        UserAccount user = users.require(caller);
        if (attempt.userId() != user.id()) {
            throw attemptNotFound();
        }
        ActivityRow quiz = activities.requireView(caller, attempt.activityId());
        if (attempt.finished()) {
            throw ApiException.conflict("ATTEMPT_FINISHED", "This attempt has already been submitted.");
        }
        if (overdue(attempt)) {
            grader.finish(quiz, attempt, attempt.deadline(), true);
            throw ApiException.conflict("ATTEMPT_OVERDUE",
                    "The time for this attempt is over. The answers you saved before were submitted.");
        }
        return attempt;
    }

    private void store(ActivityRow quiz, AttemptRow attempt, List<AnswerInput> answers) {
        Map<Long, QuestionRow> questions = repository.questions(quiz.id()).stream()
                .collect(Collectors.toMap(QuestionRow::id, Function.identity()));
        Map<Long, ChoiceRow> choices = repository.choices(quiz.id()).stream()
                .collect(Collectors.toMap(ChoiceRow::id, Function.identity()));
        for (AnswerInput a : answers == null ? List.<AnswerInput>of() : answers) {
            QuestionRow q = a == null || a.questionId() == null ? null : questions.get(a.questionId());
            if (q == null) {
                throw ApiException.invalid("UNKNOWN_QUESTION", "The answer names a question that is not in this quiz.");
            }
            if ("SHORTANSWER".equals(q.type())) {
                String text = a.text() == null ? null : a.text().strip();
                if (text != null && text.length() > 1000) {
                    throw ApiException.invalid("ANSWER_TOO_LONG", "An answer can have at most 1000 characters.");
                }
                repository.saveAnswer(attempt.id(), q.id(), null, text);
            } else {
                if (a.choiceId() != null) {
                    ChoiceRow c = choices.get(a.choiceId());
                    if (c == null || c.questionId() != q.id()) {
                        throw ApiException.invalid("UNKNOWN_CHOICE", "The answer is not one of the question's choices.");
                    }
                }
                repository.saveAnswer(attempt.id(), q.id(), a.choiceId(), null);
            }
        }
    }

    /** Finishes the caller's overdue attempts with the answers saved so far; answers the fresh rows. */
    private List<AttemptRow> closeOverdue(ActivityRow quiz, List<AttemptRow> attempts) {
        List<AttemptRow> result = new ArrayList<>();
        for (AttemptRow a : attempts) {
            if (!a.finished() && overdue(a)) {
                grader.finish(quiz, a, a.deadline(), true);
                result.add(repository.attempt(a.id()).orElseThrow());
            } else {
                result.add(a);
            }
        }
        return result;
    }

    private boolean overdue(AttemptRow a) {
        return a.deadline() != null && !clock.instant().isBefore(a.deadline());
    }

    /** The owner, while they may see the quiz, and reviewers of the course. True for a reviewer who is not the owner. */
    private boolean requireAttemptAccess(String caller, ActivityRow quiz, AttemptRow attempt) {
        UserAccount user = users.require(caller);
        if (attempt.userId() == user.id()) {
            activities.requireView(caller, quiz.id());
            return false;
        }
        if (access.has(caller, quiz.courseId(), Capability.QUIZ_VIEW_REPORTS)) {
            Optional<Set<Long>> visible = structure.visibleUsers(caller, quiz.courseId(), null);
            if (visible.isEmpty() || visible.get().contains(attempt.userId())) {
                return true;
            }
        }
        throw attemptNotFound();
    }

    private AttemptView attemptView(ActivityRow quiz, AttemptRow attempt, boolean reviewer) {
        // A reviewer (a teacher) sees the same as the student once the attempt is finished; while it is open, only
        // the student's answers so far, never the right ones.
        boolean marked = attempt.finished();
        List<QuestionRow> questions = repository.questions(quiz.id());
        Map<Long, List<ChoiceRow>> choices = repository.choices(quiz.id()).stream()
                .collect(Collectors.groupingBy(ChoiceRow::questionId));
        Map<Long, AnswerRow> answers = repository.answers(attempt.id()).stream()
                .collect(Collectors.toMap(AnswerRow::questionId, a -> a));
        List<AttemptQuestion> views = new ArrayList<>();
        for (QuestionRow q : questions) {
            List<ChoiceRow> qc = choices.getOrDefault(q.id(), List.of());
            AnswerRow answer = answers.get(q.id());
            Boolean right = marked ? QuizGrader.isRight(q, qc, answer) : null;
            List<String> rightAnswers = marked ? qc.stream().filter(ChoiceRow::correct).map(ChoiceRow::text).toList() : null;
            views.add(new AttemptQuestion(q.id(), q.type(), q.text(), q.points(), choiceViews(q, qc, marked),
                    answer == null ? null : answer.choiceId(), answer == null ? null : answer.textAnswer(), right,
                    marked ? (right ? q.points() : 0.0) : null, rightAnswers));
        }
        Long secondsLeft = !marked && attempt.deadline() != null
                ? Math.max(0, Duration.between(clock.instant(), attempt.deadline()).getSeconds()) : null;
        UserAccount student = users.findById(attempt.userId()).orElseThrow();
        String course = courses.findById(quiz.courseId()).map(CourseSummary::shortname).orElse(null);
        return new AttemptView(attempt.id(), quiz.id(), quiz.name(), course, student.username(), student.fullName(),
                attempt.attemptNumber(), attempt.state(), attempt.startedAt(), attempt.deadline(), attempt.finishedAt(),
                secondsLeft, attempt.points(), grader.totalPoints(quiz.id()), attempt.grade(), quiz.gradeMax(),
                attempt.autoFinished(), views);
    }

    // ---- results for teachers

    @Transactional(readOnly = true)
    List<ResultRow> results(String caller, long quizId) {
        ActivityRow quiz = quiz(caller, quizId);
        access.require(caller, quiz.courseId(), Capability.QUIZ_VIEW_REPORTS);
        Optional<Set<Long>> visible = structure.visibleUsers(caller, quiz.courseId(), null);
        Map<Long, List<AttemptRow>> byUser = repository.allAttempts(quiz.id()).stream()
                .collect(Collectors.groupingBy(AttemptRow::userId));
        List<ResultRow> rows = new ArrayList<>();
        for (long userId : access.usersWithRole(quiz.courseId(), Role.STUDENT, false)) {
            if (visible.isPresent() && !visible.get().contains(userId)) {
                continue;
            }
            UserAccount u = users.findById(userId).orElse(null);
            if (u == null) {
                continue;
            }
            List<AttemptRow> attempts = byUser.getOrDefault(userId, List.of());
            OptionalDouble grade = grader.quizGrade(quiz, userId);
            Instant last = attempts.stream().map(AttemptRow::finishedAt).filter(java.util.Objects::nonNull)
                    .max(Instant::compareTo).orElse(null);
            Long open = attempts.stream().filter(a -> !a.finished()).map(AttemptRow::id).findFirst().orElse(null);
            rows.add(new ResultRow(u.username(), u.fullName(), attempts.size(),
                    grade.isPresent() ? grade.getAsDouble() : null, last, open,
                    attempts.stream().map(QuizService::summary).toList()));
        }
        return rows;
    }

    // ---- helpers

    private ActivityRow quiz(String caller, long quizId) {
        return activities.requireType(activities.requireView(caller, quizId), ActivityType.QUIZ);
    }

    private static AttemptSummary summary(AttemptRow a) {
        return new AttemptSummary(a.id(), a.attemptNumber(), a.state(), a.startedAt(), a.deadline(), a.finishedAt(),
                a.points(), a.grade(), a.autoFinished());
    }

    private static ApiException attemptNotFound() {
        return ApiException.notFound("ATTEMPT_NOT_FOUND", "There is no such attempt, or you may not see it.");
    }
}
