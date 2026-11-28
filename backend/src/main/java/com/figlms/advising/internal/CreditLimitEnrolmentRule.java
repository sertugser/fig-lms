package com.figlms.advising.internal;

import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.course.api.EnrolmentRule;
import com.figlms.identity.api.Role;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * REQ-ADV-11 (new): a student may not be enrolled in more credits per term than {@code fig.advising.term-credit-limit}.
 *
 * <p>"The same term" means the course dates overlap: course A runs from its start date up to its end date (no end
 * date = open-ended). Only active enrolments count, and the course being enrolled in is counted once. Courses
 * without credits count as 0, and staff roles are not checked. The rule applies to every enrolment method.
 */
@Component
class CreditLimitEnrolmentRule implements EnrolmentRule {

    private final CreditRepository credits;
    private final DefaultCreditPolicy policy;
    private final CourseCatalog courses;
    private final AccessControl access;

    CreditLimitEnrolmentRule(CreditRepository credits, DefaultCreditPolicy policy, CourseCatalog courses,
            AccessControl access) {
        this.credits = credits;
        this.policy = policy;
        this.courses = courses;
        this.access = access;
    }

    @Override
    public Optional<Refusal> check(EnrolmentRequest request) {
        if (request.role() != Role.STUDENT) {
            return Optional.empty();
        }
        Map<Long, Integer> all = credits.allCredits();
        int requested = all.getOrDefault(request.courseId(), 0);
        if (requested == 0) {
            return Optional.empty();
        }
        CourseSummary target = courses.findById(request.courseId()).orElseThrow();
        int total = requested;
        for (Map.Entry<Long, Integer> e : all.entrySet()) {
            long other = e.getKey();
            if (other == request.courseId() || !access.isEnrolled(request.userId(), other, true)) {
                continue;
            }
            Optional<CourseSummary> course = courses.findById(other);
            if (course.isPresent() && overlap(target, course.get())) {
                total += e.getValue();
            }
        }
        int limit = policy.termCreditLimit();
        if (total <= limit) {
            return Optional.empty();
        }
        return Optional.of(new Refusal("CREDIT_LIMIT_EXCEEDED", "Enrolling in " + request.courseShortname()
                + " would bring your credits this term to " + total + ", more than the limit of " + limit + "."));
    }

    static boolean overlap(CourseSummary a, CourseSummary b) {
        return before(a.startdate(), b.enddate()) && before(b.startdate(), a.enddate());
    }

    /** {@code start < end}, where a missing end means "never ends". */
    private static boolean before(Instant start, Instant end) {
        return end == null || start.isBefore(end);
    }
}
