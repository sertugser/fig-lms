package com.figlms.files.api;

import java.util.Optional;

/** A user's private files (REQ-FIL-08), as other modules may use them: to copy one into a course resource. */
public interface PrivateFiles {

    /** The file, when it is one of the user's private files; empty otherwise (also for someone else's file). */
    Optional<StoredFile> ownedBy(long userId, long fileId);
}
