package com.figlms.activity.internal;

import com.figlms.ApiException;
import com.figlms.activity.internal.ActivityRepository.ActivityRow;
import com.figlms.activity.internal.ActivityRepository.DiscussionRow;
import com.figlms.activity.internal.ActivityRepository.PostRow;
import com.figlms.advising.api.CompletionService;
import com.figlms.advising.api.CompletionState;
import com.figlms.course.api.AccessControl;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Forums (REQ-ACT-03): discussions and threaded replies, as Moodle's standard forum. Everyone with a role in the
 * course may start a discussion and reply ({@code mod/forum:startdiscussion}, {@code mod/forum:replypost}). Authors
 * may edit their post, and delete it while nobody replied, for 30 minutes (Moodle {@code $CFG->maxeditingtime});
 * staff with {@code mod/forum:deleteanypost} delete any post with its replies. Deleting the first post deletes the
 * discussion.
 */
@Service
@Transactional
class ForumService {

    /** Moodle's default {@code maxeditingtime}. */
    static final Duration EDITING_TIME = Duration.ofMinutes(30);
    static final int MAX_SUBJECT = 255;
    static final int MAX_MESSAGE = 10_000;

    record DiscussionSummary(long id, String subject, String author, String authorName, Instant timeCreated,
            Instant lastPost, int replies) {
    }

    record PostView(long id, Long parentId, String author, String authorName, String message, Instant timeCreated,
            Instant timeModified, boolean canEdit, boolean canDelete) {
    }

    record DiscussionView(long id, long forumId, String forumName, String course, String subject, boolean canReply,
            List<PostView> posts) {
    }

    record ForumView(long forumId, boolean canStart, List<DiscussionSummary> discussions) {
    }

    private final ActivityRepository repository;
    private final ActivityService activities;
    private final AccessControl access;
    private final UserDirectory users;
    private final CompletionService completion;
    private final org.springframework.context.ApplicationEventPublisher events;
    private final Clock clock;

    ForumService(ActivityRepository repository, ActivityService activities, AccessControl access, UserDirectory users,
            CompletionService completion, org.springframework.context.ApplicationEventPublisher events, Clock clock) {
        this.events = events;
        this.repository = repository;
        this.activities = activities;
        this.access = access;
        this.users = users;
        this.completion = completion;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    ForumView discussions(String caller, long forumId) {
        ActivityRow forum = forum(caller, forumId);
        Map<Long, UserAccount> people = people();
        List<DiscussionSummary> list = repository.discussions(forum.id()).stream()
                .map(d -> new DiscussionSummary(d.id(), d.subject(), username(people, d.userId()), name(people, d.userId()),
                        d.timeCreated(), d.timeModified(), repository.replyCount(d.id())))
                .toList();
        return new ForumView(forum.id(), access.has(caller, forum.courseId(), Capability.FORUM_START_DISCUSSION), list);
    }

    DiscussionView start(String caller, long forumId, String subject, String message) {
        ActivityRow forum = forum(caller, forumId);
        access.require(caller, forum.courseId(), Capability.FORUM_START_DISCUSSION);
        UserAccount user = users.require(caller);
        String s = validSubject(subject);
        String m = validMessage(message);
        Instant now = clock.instant();
        long id = repository.insertDiscussion(forum.id(), s, user.id(), now);
        long post = repository.insertPost(id, null, user.id(), m, now);
        posted(forum, user);
        events.publishEvent(new com.figlms.activity.api.ForumPostAdded(forum.id(), forum.courseId(), forum.name(), id, s,
                post, user.id(), true, List.of()));
        return discussion(caller, id);
    }

    @Transactional(readOnly = true)
    DiscussionView discussion(String caller, long discussionId) {
        DiscussionRow d = repository.discussion(discussionId).orElseThrow(ForumService::discussionNotFound);
        ActivityRow forum = forum(caller, d.activityId());
        UserAccount user = users.require(caller);
        Map<Long, UserAccount> people = people();
        List<PostView> posts = new ArrayList<>();
        for (PostRow p : repository.posts(d.id())) {
            posts.add(new PostView(p.id(), p.parentId(), username(people, p.userId()), name(people, p.userId()),
                    p.message(), p.timeCreated(), p.timeModified(), canEdit(caller, user, forum, p),
                    canDelete(caller, user, forum, p)));
        }
        String course = activities.get(caller, forum.id()).course();
        return new DiscussionView(d.id(), forum.id(), forum.name(), course, d.subject(),
                access.has(caller, forum.courseId(), Capability.FORUM_REPLY), posts);
    }

    DiscussionView reply(String caller, long discussionId, Long parentId, String message) {
        DiscussionRow d = repository.discussion(discussionId).orElseThrow(ForumService::discussionNotFound);
        ActivityRow forum = forum(caller, d.activityId());
        access.require(caller, forum.courseId(), Capability.FORUM_REPLY);
        UserAccount user = users.require(caller);
        List<PostRow> posts = repository.posts(d.id());
        long parent = parentId != null ? parentId : posts.get(0).id();
        if (posts.stream().noneMatch(p -> p.id() == parent)) {
            throw ApiException.invalid("UNKNOWN_POST", "The post you reply to is not in this discussion.");
        }
        Instant now = clock.instant();
        List<Long> earlier = repository.postersIn(d.id());
        long post = repository.insertPost(d.id(), parent, user.id(), validMessage(message), now);
        repository.touchDiscussion(d.id(), now);
        posted(forum, user);
        events.publishEvent(new com.figlms.activity.api.ForumPostAdded(forum.id(), forum.courseId(), forum.name(), d.id(),
                d.subject(), post, user.id(), false, earlier));
        return discussion(caller, d.id());
    }

    DiscussionView edit(String caller, long postId, String message, String subject) {
        PostRow post = repository.post(postId).orElseThrow(ForumService::postNotFound);
        DiscussionRow d = repository.discussion(post.discussionId()).orElseThrow();
        ActivityRow forum = forum(caller, d.activityId());
        UserAccount user = users.require(caller);
        if (!canEdit(caller, user, forum, post)) {
            throw ApiException.forbidden("EDIT_TIME_OVER",
                    "You can only edit your own posts, within 30 minutes of writing them.");
        }
        repository.updatePost(post.id(), validMessage(message), clock.instant());
        if (subject != null && post.parentId() == null) {
            repository.renameDiscussion(d.id(), validSubject(subject));
        }
        return discussion(caller, d.id());
    }

    /** Deletes a post and its replies; the first post takes the whole discussion. Answers whether the discussion is gone. */
    boolean delete(String caller, long postId) {
        PostRow post = repository.post(postId).orElseThrow(ForumService::postNotFound);
        DiscussionRow d = repository.discussion(post.discussionId()).orElseThrow();
        ActivityRow forum = forum(caller, d.activityId());
        UserAccount user = users.require(caller);
        if (!canDelete(caller, user, forum, post)) {
            throw ApiException.forbidden("CANNOT_DELETE_POST",
                    "You can only delete your own posts that have no replies, within 30 minutes of writing them.");
        }
        if (post.parentId() == null) {
            repository.deleteDiscussion(d.id());
            return true;
        }
        List<PostRow> all = repository.posts(d.id());
        Map<Long, List<PostRow>> children = all.stream().filter(p -> p.parentId() != null)
                .collect(Collectors.groupingBy(PostRow::parentId));
        List<PostRow> doomed = new ArrayList<>();
        Deque<PostRow> todo = new ArrayDeque<>(List.of(post));
        while (!todo.isEmpty()) {
            PostRow p = todo.pop();
            doomed.add(p);
            todo.addAll(children.getOrDefault(p.id(), List.of()));
        }
        doomed.sort(Comparator.comparingLong(PostRow::id).reversed());
        doomed.forEach(p -> repository.deletePost(p.id()));
        return false;
    }

    private boolean canEdit(String caller, UserAccount user, ActivityRow forum, PostRow post) {
        if (access.has(caller, forum.courseId(), Capability.MANAGE_ACTIVITIES)) {
            return true;
        }
        return post.userId() == user.id() && withinEditingTime(post);
    }

    private boolean canDelete(String caller, UserAccount user, ActivityRow forum, PostRow post) {
        if (access.has(caller, forum.courseId(), Capability.FORUM_DELETE_ANY)) {
            return true;
        }
        return post.userId() == user.id() && withinEditingTime(post) && !repository.hasReplies(post.id());
    }

    private boolean withinEditingTime(PostRow post) {
        return clock.instant().isBefore(post.timeCreated().plus(EDITING_TIME));
    }

    private void posted(ActivityRow forum, UserAccount user) {
        if ("POST".equals(forum.completion()) && access.isEnrolled(user.id(), forum.courseId(), true)) {
            completion.recordActivityCompletion(forum.key(), user.id(), CompletionState.COMPLETE);
        }
    }

    private ActivityRow forum(String caller, long id) {
        return activities.requireType(activities.requireView(caller, id), ActivityType.FORUM);
    }

    private Map<Long, UserAccount> people() {
        return users.all().stream().collect(Collectors.toMap(UserAccount::id, Function.identity()));
    }

    private static String username(Map<Long, UserAccount> people, long id) {
        UserAccount u = people.get(id);
        return u == null ? null : u.username();
    }

    private static String name(Map<Long, UserAccount> people, long id) {
        UserAccount u = people.get(id);
        return u == null ? "?" : u.fullName();
    }

    private static String validSubject(String subject) {
        String s = subject == null ? "" : subject.strip();
        if (s.isEmpty() || s.length() > MAX_SUBJECT) {
            throw ApiException.invalid("INVALID_SUBJECT", "Write a subject of at most 255 characters.");
        }
        return s;
    }

    private static String validMessage(String message) {
        String m = message == null ? "" : message.strip();
        if (m.isEmpty() || m.length() > MAX_MESSAGE) {
            throw ApiException.invalid("INVALID_MESSAGE", "Write a message of at most 10000 characters.");
        }
        return m;
    }

    private static ApiException discussionNotFound() {
        return ApiException.notFound("DISCUSSION_NOT_FOUND", "There is no such discussion, or you may not see it.");
    }

    private static ApiException postNotFound() {
        return ApiException.notFound("POST_NOT_FOUND", "There is no such post, or you may not see it.");
    }
}
