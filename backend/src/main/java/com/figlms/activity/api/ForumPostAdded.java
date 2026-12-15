package com.figlms.activity.api;

import java.util.List;

/**
 * Published when a forum post is written (REQ-ACT-03): a new discussion, or a reply.
 *
 * @param earlierPosters users who wrote in the discussion before this post (empty for a new discussion)
 */
public record ForumPostAdded(long forumId, long courseId, String forumName, long discussionId, String subject,
        long postId, long authorId, boolean newDiscussion, List<Long> earlierPosters) {
}
