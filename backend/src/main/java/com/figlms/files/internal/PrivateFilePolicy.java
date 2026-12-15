package com.figlms.files.internal;

import com.figlms.files.api.FileAccessPolicy;
import com.figlms.files.api.StoredFile;
import com.figlms.identity.api.UserDirectory;
import org.springframework.stereotype.Component;

/**
 * Private files are for their owner only (REQ-FIL-08, Moodle {@code user_pluginfile()} for the area {@code private}
 * checks that the user context is the caller's own). Not even the site administrator reads them.
 */
@Component
class PrivateFilePolicy implements FileAccessPolicy {

    private final PrivateFileRepository folders;
    private final UserDirectory users;

    PrivateFilePolicy(PrivateFileRepository folders, UserDirectory users) {
        this.folders = folders;
        this.users = users;
    }

    @Override
    public String component() {
        return PrivateFileService.COMPONENT;
    }

    @Override
    public boolean canRead(StoredFile file, String username) {
        if (!PrivateFileService.AREA.equals(file.area())) {
            return false;
        }
        return users.findByUsername(username)
                .flatMap(u -> folders.find(file.itemId()).filter(f -> f.userId() == u.id()))
                .isPresent();
    }
}
