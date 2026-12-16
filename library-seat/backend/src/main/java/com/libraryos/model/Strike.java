package com.libraryos.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Rolling 30-day strike recorded when a student misses check-in (NO_SHOW).
 * Reaching 3 non-reset strikes within 30 days triggers a 7-day suspension.
 */
@Entity
@Table(name = "strikes", indexes = {
        @Index(name = "idx_strikes_user_created", columnList = "user_id,created_at")
})
public class Strike {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reservation_id")
    private Reservation reservation;

    @Column(nullable = false, length = 80)
    private String reason = "NO_SHOW";

    @Column(name = "reset_by_admin", nullable = false)
    private boolean resetByAdmin = false;

    @Column(name = "reset_admin_id")
    private Long resetAdminId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Strike() {}

    public Strike(User user, Reservation reservation, String reason, Instant createdAt) {
        this.user = user;
        this.reservation = reservation;
        this.reason = reason;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public User getUser() { return user; }
    public Reservation getReservation() { return reservation; }
    public String getReason() { return reason; }
    public boolean isResetByAdmin() { return resetByAdmin; }
    public void setResetByAdmin(boolean resetByAdmin) { this.resetByAdmin = resetByAdmin; }
    public Long getResetAdminId() { return resetAdminId; }
    public void setResetAdminId(Long resetAdminId) { this.resetAdminId = resetAdminId; }
    public Instant getCreatedAt() { return createdAt; }
}
