package com.libraryos.model;

import com.libraryos.model.Enums.SeatStatus;
import jakarta.persistence.*;

/**
 * Individual library study seat. Uses optimistic locking (@Version) as a
 * database-level safeguard alongside @Transactional overlap checks.
 */
@Entity
@Table(name = "seats", indexes = {
        @Index(name = "idx_seats_code", columnList = "code", unique = true),
        @Index(name = "idx_seats_floor_zone", columnList = "floor,zone"),
        @Index(name = "idx_seats_status", columnList = "status")
})
public class Seat {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 24)
    private String code;

    @Column(nullable = false)
    private int floor;

    @Column(nullable = false)
    private int zone;

    @Column(name = "has_power", nullable = false)
    private boolean hasPower;

    @Column(name = "is_quiet", nullable = false)
    private boolean quiet;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SeatStatus status = SeatStatus.ACTIVE;

    @Version
    private Integer version;

    public Seat() {}

    public Seat(String code, int floor, int zone, boolean hasPower, boolean quiet) {
        this.code = code;
        this.floor = floor;
        this.zone = zone;
        this.hasPower = hasPower;
        this.quiet = quiet;
        this.status = SeatStatus.ACTIVE;
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public int getFloor() { return floor; }
    public void setFloor(int floor) { this.floor = floor; }
    public int getZone() { return zone; }
    public void setZone(int zone) { this.zone = zone; }
    public boolean isHasPower() { return hasPower; }
    public void setHasPower(boolean hasPower) { this.hasPower = hasPower; }
    public boolean isQuiet() { return quiet; }
    public void setQuiet(boolean quiet) { this.quiet = quiet; }
    public SeatStatus getStatus() { return status; }
    public void setStatus(SeatStatus status) { this.status = status; }
    public Integer getVersion() { return version; }
}
