package com.figlms.notification.internal;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.ApiException;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import com.figlms.notification.internal.NotificationRepository.NotificationRow;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Each user's notifications (REQ-NTF-01..03): written by the listeners when something happens that concerns them,
 * read in the notification centre, marked read or unread, deleted, and turned off per type.
 */
@Service
@Transactional
class NotificationService {

    static final int MAX_LIMIT = 100;

    record NotificationView(long id, String type, String course, String courseName, String actor, String actorName,
            Map<String, Object> params, String link, Instant createdAt, boolean read) {
    }

    record Page(List<NotificationView> notifications, int unread, Long next) {
    }

    record Preference(String type, boolean enabled) {
    }

    private final NotificationRepository repository;
    private final UserDirectory users;
    private final CourseCatalog courses;
    private final ObjectMapper json;
    private final Clock clock;

    NotificationService(NotificationRepository repository, UserDirectory users, CourseCatalog courses,
            ObjectMapper json, Clock clock) {
        this.repository = repository;
        this.users = users;
        this.courses = courses;
        this.json = json;
        this.clock = clock;
    }

    // ---- writing (the listeners)

    /**
     * Notifies each recipient once, except the actor (nobody is told about what they did themselves) and users who
     * turned the type off. Suspended accounts get nothing.
     */
    void notify(Collection<Long> recipients, NotificationType type, Long courseId, Long actorId,
            Map<String, ?> params, String link) {
        String text;
        try {
            text = json.writeValueAsString(params == null ? Map.of() : params);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        Instant now = clock.instant();
        for (long userId : new LinkedHashSet<>(recipients)) {
            if (actorId != null && userId == actorId) {
                continue;
            }
            UserAccount user = users.findById(userId).orElse(null);
            if (user == null || user.suspended()) {
                continue;
            }
            if (!repository.preferences(userId).getOrDefault(type.name(), true)) {
                continue;
            }
            repository.insert(userId, type.name(), courseId, actorId, text, link, now);
        }
    }

    // ---- reading

    @Transactional(readOnly = true)
    Page list(String caller, boolean unreadOnly, Integer limit, Long before) {
        UserAccount user = users.require(caller);
        int size = limit == null ? 20 : Math.max(1, Math.min(limit, MAX_LIMIT));
        List<NotificationRow> rows = repository.of(user.id(), unreadOnly, size + 1, before);
        Long next = rows.size() > size ? rows.get(size - 1).id() : null;
        List<NotificationView> views = rows.stream().limit(size).map(this::view).toList();
        return new Page(views, repository.unread(user.id()), next);
    }

    @Transactional(readOnly = true)
    int unread(String caller) {
        return repository.unread(users.require(caller).id());
    }

    // ---- changing

    NotificationView setRead(String caller, long id, boolean read) {
        NotificationRow row = own(caller, id);
        repository.setRead(row.id(), read ? (row.readAt() != null ? row.readAt() : clock.instant()) : null);
        return view(repository.find(id).orElseThrow());
    }

    int readAll(String caller) {
        return repository.readAll(users.require(caller).id(), clock.instant());
    }

    void delete(String caller, long id) {
        repository.delete(own(caller, id).id());
    }

    int deleteRead(String caller) {
        return repository.deleteRead(users.require(caller).id());
    }

    // ---- preferences

    @Transactional(readOnly = true)
    List<Preference> preferences(String caller) {
        Map<String, Boolean> set = repository.preferences(users.require(caller).id());
        return Arrays.stream(NotificationType.values())
                .map(t -> new Preference(t.name(), set.getOrDefault(t.name(), true))).toList();
    }

    List<Preference> setPreferences(String caller, Map<String, Boolean> changes) {
        UserAccount user = users.require(caller);
        if (changes == null || changes.isEmpty()) {
            throw ApiException.invalid("NO_PREFERENCES", "Send at least one notification type.");
        }
        for (Map.Entry<String, Boolean> c : changes.entrySet()) {
            NotificationType type;
            try {
                type = NotificationType.valueOf(c.getKey());
            } catch (IllegalArgumentException e) {
                throw ApiException.invalid("UNKNOWN_NOTIFICATION_TYPE", "There is no notification type " + c.getKey() + ".");
            }
            if (c.getValue() == null) {
                throw ApiException.invalid("UNKNOWN_NOTIFICATION_TYPE", "Say true or false for " + c.getKey() + ".");
            }
            repository.setPreference(user.id(), type.name(), c.getValue());
        }
        return preferences(caller);
    }

    // ---- helpers

    private NotificationRow own(String caller, long id) {
        UserAccount user = users.require(caller);
        return repository.find(id).filter(n -> n.userId() == user.id())
                .orElseThrow(() -> ApiException.notFound("NOTIFICATION_NOT_FOUND", "There is no such notification."));
    }

    private NotificationView view(NotificationRow row) {
        CourseSummary course = row.courseId() == null ? null : courses.findById(row.courseId()).orElse(null);
        UserAccount actor = row.actorId() == null ? null : users.findById(row.actorId()).orElse(null);
        Map<String, Object> params;
        try {
            params = json.readValue(row.params(), new TypeReference<LinkedHashMap<String, Object>>() {
            });
        } catch (JsonProcessingException e) {
            params = Map.of();
        }
        return new NotificationView(row.id(), row.type(), course == null ? null : course.shortname(),
                course == null ? null : course.fullname(), actor == null ? null : actor.username(),
                actor == null ? null : actor.fullName(), params, row.link(), row.createdAt(), row.readAt() != null);
    }
}
