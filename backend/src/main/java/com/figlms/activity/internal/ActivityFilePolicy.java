package com.figlms.activity.internal;

import com.figlms.files.api.FileAccessPolicy;
import com.figlms.files.api.StoredFile;
import org.springframework.stereotype.Component;

/**
 * Who may download the files of a file resource (REQ-FIL-05, Moodle {@code resource_pluginfile()}): everyone who may
 * see the resource, so users of the course, and hidden resources only staff with
 * {@code moodle/course:viewhiddenactivities}.
 */
@Component
class ActivityFilePolicy implements FileAccessPolicy {

    private final ActivityRepository repository;
    private final ActivityService activities;

    ActivityFilePolicy(ActivityRepository repository, ActivityService activities) {
        this.repository = repository;
        this.activities = activities;
    }

    @Override
    public String component() {
        return ActivityService.FILE_COMPONENT;
    }

    @Override
    public boolean canRead(StoredFile file, String username) {
        if (!ActivityService.FILE_AREA.equals(file.area())) {
            return false;
        }
        return repository.find(file.itemId()).filter(a -> a.type() == ActivityType.RESOURCE).map(a -> {
            try {
                activities.requireView(username, a.id());
                return true;
            } catch (com.figlms.ApiException e) {
                return false;
            }
        }).orElse(false);
    }
}
