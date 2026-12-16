package com.libraryos.model;

import jakarta.persistence.*;

/**
 * Group study room entity supporting capacity and equipment filters.
 */
@Entity
@Table(name = "rooms", indexes = {
        @Index(name = "idx_rooms_code", columnList = "code", unique = true)
})
public class Room {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 24)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false)
    private int floor;

    @Column(nullable = false)
    private int capacity;

    @Column(name = "has_projector", nullable = false)
    private boolean hasProjector;

    @Column(name = "has_whiteboard", nullable = false)
    private boolean hasWhiteboard;

    @Column(nullable = false)
    private boolean active = true;

    public Room() {}

    public Room(String code, String name, int floor, int capacity, boolean hasProjector, boolean hasWhiteboard) {
        this.code = code;
        this.name = name;
        this.floor = floor;
        this.capacity = capacity;
        this.hasProjector = hasProjector;
        this.hasWhiteboard = hasWhiteboard;
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public int getFloor() { return floor; }
    public int getCapacity() { return capacity; }
    public boolean isHasProjector() { return hasProjector; }
    public boolean isHasWhiteboard() { return hasWhiteboard; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
