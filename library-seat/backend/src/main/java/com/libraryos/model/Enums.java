package com.libraryos.model;

/**
 * Shared domain enums for LibraryOS.
 */
public final class Enums {

    private Enums() {}

    public enum Role {
        STUDENT,
        ADMIN
    }

    public enum SeatStatus {
        ACTIVE,
        MAINTENANCE
    }

    public enum ReservationStatus {
        PENDING_CHECKIN,
        ACTIVE,
        COMPLETED,
        CANCELLED,
        NO_SHOW
    }

    public enum WaitlistStatus {
        WAITING,
        HELD,
        CLAIMED,
        EXPIRED,
        CANCELLED
    }

    public enum IssueCategory {
        POWER,
        FURNITURE,
        NOISE,
        CLEANLINESS,
        OTHER
    }

    public enum IssueStatus {
        OPEN,
        RESOLVED
    }

    public enum NotificationType {
        BOOKING,
        REMINDER,
        WAITLIST,
        STRIKE,
        ISSUE,
        SYSTEM
    }

    public enum AnnouncementKind {
        INFO,
        WARNING,
        EXAM_MODE
    }
}
