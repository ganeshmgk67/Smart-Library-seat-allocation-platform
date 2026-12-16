package com.libraryos.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Grouping of remaining LibraryOS relational tables in clean, cohesive entities:
 * WaitlistEntry, Strike, Notification, SeatIssue, LibraryHour, Holiday,
 * Announcement, AuditLog, Favorite, and LibrarySetting.
 * Each class below can also live in its own file when scaling further.
 */
@Entity
@Table(name = "waitlist", indexes = {
        @Index(name = "idx_waitlist_seat_status", columnList = "seat_id,status"),
        @Index(name = "idx_waitlist_user", columnList = "user_id")
})
public class WaitlistEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "seat_id", nullable = false)
    private Seat seat;

    @Column(name = "desired_start", nullable = false)
    private Instant desiredStart;

    @Column(name = "duration_hours", nullable = false)
    private int durationHours = 2;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Enums.WaitlistStatus status = Enums.WaitlistStatus.WAITING;

    @Column(name = "hold_expires_at")
    private Instant holdExpiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Seat getSeat() { return seat; }
    public void setSeat(Seat seat) { this.seat = seat; }
    public Instant getDesiredStart() { return desiredStart; }
    public void setDesiredStart(Instant desiredStart) { this.desiredStart = desiredStart; }
    public int getDurationHours() { return durationHours; }
    public void setDurationHours(int durationHours) { this.durationHours = durationHours; }
    public Enums.WaitlistStatus getStatus() { return status; }
    public void setStatus(Enums.WaitlistStatus status) { this.status = status; }
    public Instant getHoldExpiresAt() { return holdExpiresAt; }
    public void setHoldExpiresAt(Instant holdExpiresAt) { this.holdExpiresAt = holdExpiresAt; }
    public Instant getCreatedAt() { return createdAt; }
}
