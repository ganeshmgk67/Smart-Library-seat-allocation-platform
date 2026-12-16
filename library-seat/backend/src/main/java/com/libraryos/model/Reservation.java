package com.libraryos.model;

import com.libraryos.model.Enums.ReservationStatus;
import jakarta.persistence.*;
import java.time.Instant;

/**
 * Reservation for either an individual Seat or a group study Room.
 * Timestamps are stored as UTC Instants and evaluated strictly against the
 * injected Asia/Kolkata Clock across all services and schedulers.
 */
@Entity
@Table(name = "reservations", indexes = {
        @Index(name = "idx_res_user", columnList = "user_id"),
        @Index(name = "idx_res_seat_window", columnList = "seat_id,start_time,end_time"),
        @Index(name = "idx_res_room_window", columnList = "room_id,start_time,end_time"),
        @Index(name = "idx_res_status_start", columnList = "status,start_time")
})
public class Reservation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seat_id")
    private Seat seat;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id")
    private Room room;

    @Column(name = "start_time", nullable = false)
    private Instant startTime;

    @Column(name = "end_time", nullable = false)
    private Instant endTime;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ReservationStatus status = ReservationStatus.PENDING_CHECKIN;

    @Column(name = "checkin_code", nullable = false, length = 12)
    private String checkinCode;

    @Column(name = "checked_in_at")
    private Instant checkedInAt;

    @Column(nullable = false)
    private boolean extended = false;

    @Column(name = "member_emails", length = 500)
    private String memberEmails;

    @Version
    private Integer version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Reservation() {}

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Seat getSeat() { return seat; }
    public void setSeat(Seat seat) { this.seat = seat; }
    public Room getRoom() { return room; }
    public void setRoom(Room room) { this.room = room; }
    public Instant getStartTime() { return startTime; }
    public void setStartTime(Instant startTime) { this.startTime = startTime; }
    public Instant getEndTime() { return endTime; }
    public void setEndTime(Instant endTime) { this.endTime = endTime; }
    public ReservationStatus getStatus() { return status; }
    public void setStatus(ReservationStatus status) { this.status = status; }
    public String getCheckinCode() { return checkinCode; }
    public void setCheckinCode(String checkinCode) { this.checkinCode = checkinCode; }
    public Instant getCheckedInAt() { return checkedInAt; }
    public void setCheckedInAt(Instant checkedInAt) { this.checkedInAt = checkedInAt; }
    public boolean isExtended() { return extended; }
    public void setExtended(boolean extended) { this.extended = extended; }
    public String getMemberEmails() { return memberEmails; }
    public void setMemberEmails(String memberEmails) { this.memberEmails = memberEmails; }
    public Integer getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
