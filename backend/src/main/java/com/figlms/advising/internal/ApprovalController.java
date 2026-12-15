package com.figlms.advising.internal;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Credits and advisor approval (REQ-ADV-10, REQ-ADV-11), under {@code /api/advising}.
 *
 * <pre>
 * GET  /courses/{shortname}/settings      {course, credits, approvalRequired}            any logged-in user
 * PUT  /courses/{shortname}/credits       {credits}  1..60                               moodle/course:update
 * PUT  /courses/{shortname}/approval      {required}                                    moodle/course:update
 * GET  /advising                         {advisor, advisees}  the caller's advisor and the students they advise
 * POST /approvals                         {course}   the caller asks their advisor       201
 * GET  /approvals                         the caller's own requests and those of the students they advise
 * POST /approvals/{id}/decision           {approved, note}                              the student's advisor or site admin
 * </pre>
 */
@RestController
@RequestMapping("/api/advising")
class ApprovalController {

    record Credits(Integer credits) {
    }

    record Approval(boolean required) {
    }

    record NewRequest(String course) {
    }

    record Decision(Boolean approved, String note) {
    }

    private final ApprovalService service;

    ApprovalController(ApprovalService service) {
        this.service = service;
    }

    @GetMapping("/courses/{shortname}/settings")
    ApprovalService.CourseSettings settings(@PathVariable String shortname) {
        return service.settings(shortname);
    }

    @PutMapping("/courses/{shortname}/credits")
    ApprovalService.CourseSettings credits(@PathVariable String shortname, @RequestBody Credits body, Authentication caller) {
        return service.setCredits(caller.getName(), shortname, body.credits());
    }

    @PutMapping("/courses/{shortname}/approval")
    ApprovalService.CourseSettings approval(@PathVariable String shortname, @RequestBody Approval body, Authentication caller) {
        return service.setApprovalRequired(caller.getName(), shortname, body.required());
    }

    @GetMapping("/advising")
    ApprovalService.AdvisingView advising(Authentication caller) {
        return service.advising(caller.getName());
    }

    @PostMapping("/approvals")
    @ResponseStatus(HttpStatus.CREATED)
    ApprovalService.RequestView request(@RequestBody NewRequest body, Authentication caller) {
        if (body.course() == null || body.course().isBlank()) {
            throw com.figlms.ApiException.invalid("INVALID_REQUEST", "course must not be blank");
        }
        return service.request(caller.getName(), body.course());
    }

    @GetMapping("/approvals")
    List<ApprovalService.RequestView> list(Authentication caller) {
        return service.visibleTo(caller.getName());
    }

    @PostMapping("/approvals/{id}/decision")
    ApprovalService.RequestView decide(@PathVariable long id, @RequestBody Decision body, Authentication caller) {
        return service.decide(caller.getName(), id, body.approved(), body.note());
    }
}
