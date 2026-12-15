package com.figlms.identity.api;

import java.util.List;
import java.util.Optional;

/** Look up user accounts. The only way other modules learn about users. */
public interface UserDirectory {

    Optional<UserAccount> findByUsername(String username);

    Optional<UserAccount> findById(long id);

    /** Every account that is not deleted, sorted by username (for the site administrator's screens). */
    List<UserAccount> all();

    /**
     * @throws UnknownUserException if no account has this username
     */
    default UserAccount require(String username) {
        return findByUsername(username).orElseThrow(() -> new UnknownUserException(username));
    }
}
