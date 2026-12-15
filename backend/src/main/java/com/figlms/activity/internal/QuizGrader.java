package com.figlms.activity.internal;

import com.figlms.activity.internal.ActivityRepository.ActivityRow;
import com.figlms.activity.internal.ActivityRepository.AnswerRow;
import com.figlms.activity.internal.ActivityRepository.AttemptRow;
import com.figlms.activity.internal.ActivityRepository.ChoiceRow;
import com.figlms.activity.internal.ActivityRepository.QuestionRow;
import com.figlms.advising.api.CompletionService;
import com.figlms.advising.api.CompletionState;
import com.figlms.grading.api.GradebookService;
import java.text.Normalizer;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Marks quiz attempts and keeps the gradebook and activity completion up to date (REQ-ACT-02), as Moodle's
 * {@code quiz_attempt::process_finish()} and {@code quiz_save_best_grade()}.
 *
 * <p>Each question is right or wrong as a whole: a multiple choice or true/false question when the chosen answer is a
 * correct one, a short answer question when the answer equals one of the accepted answers ignoring case, surrounding
 * spaces and repeated spaces. The attempt's grade is its points scaled to the quiz's maximum grade; the quiz grade is
 * the highest, average, first or last attempt's grade (Moodle's grading method).
 */
@Component
@Transactional
class QuizGrader {

    private final ActivityRepository repository;
    private final GradebookService gradebook;
    private final CompletionService completion;

    QuizGrader(ActivityRepository repository, GradebookService gradebook, CompletionService completion) {
        this.repository = repository;
        this.gradebook = gradebook;
        this.completion = completion;
    }

    /** Points of all questions. */
    double totalPoints(long activityId) {
        return repository.questions(activityId).stream().mapToDouble(QuestionRow::points).sum();
    }

    /** Is the answer right? An unanswered question is wrong. */
    static boolean isRight(QuestionRow question, List<ChoiceRow> choices, AnswerRow answer) {
        if (answer == null) {
            return false;
        }
        if ("SHORTANSWER".equals(question.type())) {
            String given = normalized(answer.textAnswer());
            return !given.isEmpty() && choices.stream().anyMatch(c -> c.correct() && normalized(c.text()).equals(given));
        }
        return answer.choiceId() != null && choices.stream().anyMatch(c -> c.id() == answer.choiceId() && c.correct());
    }

    static String normalized(String text) {
        if (text == null) {
            return "";
        }
        String folded = Normalizer.normalize(text.strip(), Normalizer.Form.NFC).replaceAll("\\s+", " ");
        return folded.toLowerCase(Locale.forLanguageTag("tr")).replace('ı', 'i')
                .toLowerCase(Locale.ROOT);
    }

    /** Marks and finishes an attempt that is in progress; false when it was already finished. */
    boolean finish(ActivityRow quiz, AttemptRow attempt, Instant at, boolean auto) {
        List<QuestionRow> questions = repository.questions(quiz.id());
        Map<Long, List<ChoiceRow>> choices = repository.choices(quiz.id()).stream()
                .collect(Collectors.groupingBy(ChoiceRow::questionId));
        Map<Long, AnswerRow> answers = repository.answers(attempt.id()).stream()
                .collect(Collectors.toMap(AnswerRow::questionId, a -> a));
        double points = 0;
        double total = 0;
        for (QuestionRow q : questions) {
            total += q.points();
            if (isRight(q, choices.getOrDefault(q.id(), List.of()), answers.get(q.id()))) {
                points += q.points();
            }
        }
        double grade = scaled(points, total, quiz.gradeMax());
        if (!repository.finishAttempt(attempt.id(), at, points, grade, auto)) {
            return false;
        }
        saveQuizGrade(quiz, attempt.userId());
        return true;
    }

    /** After the maximum grade, grade to pass or grading method changed: rescale every attempt and grade again. */
    void regrade(ActivityRow quiz) {
        double total = totalPoints(quiz.id());
        List<AttemptRow> all = repository.allAttempts(quiz.id());
        for (AttemptRow a : all) {
            if (a.finished() && a.points() != null) {
                repository.setAttemptGrade(a.id(), scaled(a.points(), total, quiz.gradeMax()));
            }
        }
        all.stream().map(AttemptRow::userId).distinct().forEach(user -> saveQuizGrade(quiz, user));
    }

    /** The quiz grade of a user by the grading method, from their finished attempts; empty without one. */
    OptionalDouble quizGrade(ActivityRow quiz, long userId) {
        List<AttemptRow> finished = repository.attempts(quiz.id(), userId).stream()
                .filter(a -> a.finished() && a.grade() != null).toList();
        if (finished.isEmpty()) {
            return OptionalDouble.empty();
        }
        return switch (quiz.gradingMethod() == null ? "HIGHEST" : quiz.gradingMethod()) {
            case "AVERAGE" -> finished.stream().mapToDouble(AttemptRow::grade).average();
            case "FIRST" -> OptionalDouble.of(finished.get(0).grade());
            case "LAST" -> OptionalDouble.of(finished.get(finished.size() - 1).grade());
            default -> finished.stream().mapToDouble(AttemptRow::grade).max();
        };
    }

    private void saveQuizGrade(ActivityRow quiz, long userId) {
        OptionalDouble grade = quizGrade(quiz, userId);
        if (quiz.gradeItemId() != null && !gradebook.isLocked(quiz.gradeItemId(), userId)) {
            // A locked grade stays as it is; the attempt still counts (Moodle skips locked grades in grade_update()).
            gradebook.pushGrade(quiz.gradeItemId(), userId, grade.isPresent() ? round(grade.getAsDouble()) : null, userId);
        }
        CompletionState state = switch (quiz.completion()) {
            case "SUBMIT" -> grade.isPresent() ? CompletionState.COMPLETE : CompletionState.INCOMPLETE;
            case "PASS" -> grade.isEmpty() ? CompletionState.INCOMPLETE
                    : grade.getAsDouble() >= Optional.ofNullable(quiz.gradePass()).orElse(0.0)
                            ? CompletionState.COMPLETE_PASS : CompletionState.COMPLETE_FAIL;
            default -> null;
        };
        if (state != null) {
            completion.recordActivityCompletion(quiz.key(), userId, state);
        }
    }

    static double scaled(double points, double total, Double gradeMax) {
        if (total <= 0) {
            return 0;
        }
        return round(points / total * (gradeMax == null ? 10 : gradeMax));
    }

    static double round(double value) {
        return Math.round(value * 100000) / 100000.0;
    }
}
