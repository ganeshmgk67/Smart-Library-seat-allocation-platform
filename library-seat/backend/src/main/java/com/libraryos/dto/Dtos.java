package com.libraryos.dto;

import com.libraryos.model.Enums.ReservationStatus;
import com.libraryos.model.Enums.Role;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

/**
 * Validated Java 17 DTO records for LibraryOS APIs.
 * Password hashes and internal tokens are never exposed in response records.
 */
public final class Dtos {

    private Dtos() {}

    // --- Auth ---
    public record RegisterRequest(
            @NotBlank(message = "Full name is required")
            @Size(min = 2, max = 120, message = "Full name must be 2 to 120 characters")
            String fullName,

            @NotBlank(message = "Email is required")
            @Email(message = "Enter a valid email address")
            String email,

            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 100, message = "Password must be at least 8 characters")
            String password
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Enter a valid email address")
            String email,

            @NotBlank(message = "Password is required")
            String password
    ) {}

    public record UserProfileDto(
            Long id,
            String email,
            String fullName,
            Role role,
            long activeStrikes,
            Instant suspendedUntil
    ) {}

    public record AuthResponse(
            String token,
            Instant expiresAt,
            UserProfileDto user
    ) {}

    // --- Public Status ---
    public record PublicStatusDto(
            boolean open,
            String timezone,
            String serverTimeIst,
            String todayHours,
            int totalSeats,
            int availableSeats,
            int occupiedSeats,
            int pendingSeats,
            int maintenanceSeats,
            boolean examSeasonMode,
            String bannerMessage
    ) {}

    // --- Seats & Timeline ---
    public record SeatDto(
            Long id,
            String code,
            int floor,
            int zone,
            boolean hasPower,
            boolean quiet,
            String displayStatus,   // AVAILABLE | PENDING | OCCUPIED | MINE | MAINTENANCE
            boolean favorite,
            Long currentReservationId
    ) {}

    public record TimelineBlockDto(
            Instant startTime,
            Instant endTime,
            String label,
            String status           // FREE | BOOKED | MINE
    ) {}

    // --- Reservations ---
    public record CreateReservationRequest(
            @NotNull(message = "Seat ID is required")
            Long seatId,

            @NotNull(message = "Start time is required")
            Instant startTime,

            @Min(value = 1, message = "Duration must be 1, 2, or 4 hours")
            @Max(value = 4, message = "Duration cannot exceed 4 hours")
            int durationHours
    ) {}

    public record CheckInRequest(
            @NotBlank(message = "Check-in code is required")
            @Size(min = 6, max = 12, message = "Enter a valid 6-character check-in code")
            String code
    ) {}

    public record ReservationDto(
            Long id,
            Long seatId,
            String seatCode,
            int floor,
            int zone,
            Long roomId,
            String roomCode,
            Instant startTime,
            Instant endTime,
            ReservationStatus status,
            String checkinCode,
            Instant graceDeadline,
            Instant checkedInAt,
            boolean extended,
            String memberEmails
    ) {}

    // --- Smart Suggestion ---
    public record SmartSuggestRequest(
            boolean requirePower,
            boolean requireQuiet,
            Integer preferredFloor,
            @Min(1) @Max(4) int durationHours,
            Instant startTime
    ) {}

    public record SeatSuggestionDto(
            SeatDto seat,
            int score,
            List<String> reasons
    ) {}
}
