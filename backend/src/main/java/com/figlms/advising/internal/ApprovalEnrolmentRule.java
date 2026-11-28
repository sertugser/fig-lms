package com.figlms.advising.internal;

import com.figlms.course.api.EnrolmentMethod;
import com.figlms.course.api.EnrolmentRule;
import com.figlms.identity.api.Role;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * REQ-ADV-10 (new): in a course that needs approval, a student may enrol themselves only after their advisor approved
 * the request. Manual enrolment by staff is the staff member's own decision and is not checked.
 */
@Component
class ApprovalEnrolmentRule implements EnrolmentRule {

    private final CreditRepository repository;

    ApprovalEnrolmentRule(CreditRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<Refusal> check(EnrolmentRequest request) {
        if (request.role() != Role.STUDENT || request.method() != EnrolmentMethod.SELF
                || !repository.approvalRequired(request.courseId())) {
            return Optional.empty();
        }
        boolean approved = repository.request(request.userId(), request.courseId())
                .filter(r -> r.status() == CreditRepository.Status.APPROVED).isPresent();
        if (approved) {
            return Optional.empty();
        }
        return Optional.of(new Refusal("ADVISOR_APPROVAL_REQUIRED", "Enrolment in " + request.courseShortname()
                + " needs your advisor's approval. Ask for it first."));
    }
}
