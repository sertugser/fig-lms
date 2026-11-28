package com.figlms.migration;

/** A database error during the migration. */
class MigrationException extends RuntimeException {

    MigrationException(String message, Throwable cause) {
        super(message, cause);
    }
}
