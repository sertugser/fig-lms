package com.figlms.notification.internal;

import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The caller's notifications, under {@code /api/notifications} (REQ-NTF-01..03).
 *
 * <pre>
 * GET    ?unread=true&limit=20&before={id}   newest first, with the unread count and the id to page on
 * GET    /unread-count                       {unread}
 * POST   /{id}/read  |  POST /{id}/unread    mark one
 * POST   /read-all                           {changed}
 * DELETE /{id}                               204
 * DELETE /read                               delete every read notification: {deleted}
 * GET    /preferences                        [{type, enabled}]
 * PUT    /preferences                        {TYPE: true|false, ...}
 * </pre>
 */
@RestController
@RequestMapping("/api/notifications")
class NotificationController {

    private final NotificationService service;

    NotificationController(NotificationService service) {
        this.service = service;
    }

    @GetMapping
    NotificationService.Page list(@RequestParam(defaultValue = "false") boolean unread,
            @RequestParam(required = false) Integer limit, @RequestParam(required = false) Long before,
            Authentication caller) {
        return service.list(caller.getName(), unread, limit, before);
    }

    @GetMapping("/unread-count")
    Map<String, Integer> unreadCount(Authentication caller) {
        return Map.of("unread", service.unread(caller.getName()));
    }

    @PostMapping("/{id}/read")
    NotificationService.NotificationView read(@PathVariable long id, Authentication caller) {
        return service.setRead(caller.getName(), id, true);
    }

    @PostMapping("/{id}/unread")
    NotificationService.NotificationView unread(@PathVariable long id, Authentication caller) {
        return service.setRead(caller.getName(), id, false);
    }

    @PostMapping("/read-all")
    Map<String, Integer> readAll(Authentication caller) {
        return Map.of("changed", service.readAll(caller.getName()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id, Authentication caller) {
        service.delete(caller.getName(), id);
    }

    @DeleteMapping("/read")
    Map<String, Integer> deleteRead(Authentication caller) {
        return Map.of("deleted", service.deleteRead(caller.getName()));
    }

    @GetMapping("/preferences")
    List<NotificationService.Preference> preferences(Authentication caller) {
        return service.preferences(caller.getName());
    }

    @PutMapping("/preferences")
    List<NotificationService.Preference> setPreferences(@RequestBody Map<String, Boolean> body, Authentication caller) {
        return service.setPreferences(caller.getName(), body);
    }
}
