package com.libraryos.service;

import com.libraryos.dto.Dtos.*;
import com.libraryos.exception.ApiException;
import com.libraryos.model.*;
import com.libraryos.model.Enums.*;
import com.libraryos.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.*;
import java.util.*;

/**
 * Core reservation engine enforcing all server-side rules inside @Transactional
 * methods using the injected Asia/Kolkata Clock:
 * - No past bookings
 * - Opening hours & holiday blackout dates
 * - Max 1 active booking per student
 * - Max 4h/day (2h/day during exam-season mode)
 * - Overlap detection returning HTTP 409 Conflict
 * - IDOR ownership checks on every reservation mutation
 * - 15-min grace period check-in & scheduled NO_SHOW auto-release
 */
@Service
public class ReservationService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    public static final Set<ReservationStatus> BLOCKING_STATUSES =
            Set.of(ReservationStatus.PENDING_CHECKIN, ReservationStatus.ACTIVE);

    private final ReservationRepository reservationRepository;
    private final SeatRepository seatRepository;
    private final LibraryHourRepository libraryHourRepository;
    private final HolidayRepository holidayRepository;
    private final AnnouncementRepository announcementRepository;
    private final NotificationRepository notificationRepository;
    private final StrikeService strikeService;
    private final Clock clock;
    private final ZoneId zoneId;

    @Value("${libraryos.rules.normal.max-daily-hours:4}")
    private int normalMaxDailyHours;

    @Value("${libraryos.rules.exam.max-daily-hours:2}")
    private int examMaxDailyHours;

    @Value("${libraryos.rules.normal.grace-period-minutes:15}")
    private long normalGraceMinutes;

    @Value("${libraryos.rules.exam.grace-period-minutes:10}")
    private long examGraceMinutes;

    public ReservationService(ReservationRepository reservationRepository,
                              SeatRepository seatRepository,
                              LibraryHourRepository libraryHourRepository,
                              HolidayRepository holidayRepository,
                              AnnouncementRepository announcementRepository,
                              NotificationRepository notificationRepository,
                              StrikeService strikeService,
                              Clock clock,
                              ZoneId zoneId) {
        this.reservationRepository = reservationRepository;
        this.seatRepository = seatRepository;
        this.libraryHourRepository = libraryHourRepository;
        this.holidayRepository = holidayRepository;
        this.announcementRepository = announcementRepository;
        this.notificationRepository = notificationRepository;
        this.strikeService = strikeService;
        this.clock = clock;
        this.zoneId = zoneId;
    }

    public boolean isExamSeasonMode() {
        return announcementRepository.existsByActiveTrueAndKind(AnnouncementKind.EXAM_MODE);
    }

    public long currentGraceMinutes() {
        return isExamSeasonMode() ? examGraceMinutes : normalGraceMinutes;
    }

    public int currentMaxDailyHours() {
        return isExamSeasonMode() ? examMaxDailyHours : normalMaxDailyHours;
    }

    @Transactional
    public ReservationDto createReservation(User user, CreateReservationRequest req) {
        Instant now = clock.instant();

        // 1. Suspension check
        if (user.isSuspended(now)) {
            throw ApiException.forbidden("Your booking privileges are temporarily suspended due to no-show strikes.");
        }

        // 2. Duration check
        int maxDaily = currentMaxDailyHours();
        if (req.durationHours() < 1 || req.durationHours() > maxDaily || req.durationHours() == 3) {
            throw ApiException.badRequest("Allowed durations in current mode: 1h, 2h" + (maxDaily >= 4 ? ", or 4h." : "."));
        }

        // 3. Past booking check (allow 2-minute clock-skew grace for immediate bookings)
        Instant start = req.startTime();
        Instant end = start.plus(Duration.ofHours(req.durationHours()));
        if (start.isBefore(now.minus(Duration.ofMinutes(2)))) {
            throw ApiException.badRequest("Cannot create a reservation in the past.");
        }

        // 4. Validate opening hours, midnight rollover, and holidays in Asia/Kolkata
        validateLibraryHoursAndHoliday(start, end);

        // 5. Seat existence & maintenance check
        Seat seat = seatRepository.findById(req.seatId())
                .orElseThrow(() -> ApiException.notFound("Seat not found."));
        if (seat.getStatus() == SeatStatus.MAINTENANCE) {
            throw ApiException.conflict("Seat " + seat.getCode() + " is currently under maintenance.");
        }

        // 6. Active booking limit (1 active/pending booking per student)
        long activeCount = reservationRepository.countByUserIdAndStatusIn(user.getId(), BLOCKING_STATUSES);
        if (activeCount >= 1) {
            throw ApiException.badRequest("You already have an active or pending reservation. Complete or cancel it first.");
        }

        // 7. Daily hours cap
        ZonedDateTime startIst = start.atZone(zoneId);
        Instant dayStart = startIst.toLocalDate().atStartOfDay(zoneId).toInstant();
        Instant dayEnd = startIst.toLocalDate().plusDays(1).atStartOfDay(zoneId).toInstant();
        List<Reservation> todayBookings = reservationRepository.findUserBookingsForDay(
                user.getId(),
                Set.of(ReservationStatus.PENDING_CHECKIN, ReservationStatus.ACTIVE, ReservationStatus.COMPLETED),
                dayStart,
                dayEnd
        );
        long bookedMinutes = todayBookings.stream()
                .mapToLong(r -> Duration.between(r.getStartTime(), r.getEndTime()).toMinutes())
                .sum();
        if (bookedMinutes + (req.durationHours() * 60L) > maxDaily * 60L) {
            throw ApiException.badRequest("Exceeds daily limit of " + maxDaily + " hours.");
        }

        // 8. Transactional overlap check -> 409 Conflict
        List<Reservation> overlaps = reservationRepository.findOverlappingSeatReservations(
                seat.getId(), BLOCKING_STATUSES, start, end
        );
        if (!overlaps.isEmpty()) {
            throw ApiException.conflict("Seat " + seat.getCode() + " is already reserved for the selected slot.");
        }

        // 9. Persist reservation
        Reservation res = new Reservation();
        res.setUser(user);
        res.setSeat(seat);
        res.setStartTime(start);
        res.setEndTime(end);
        res.setStatus(ReservationStatus.PENDING_CHECKIN);
        res.setCheckinCode(generateCheckinCode());
        res.setCreatedAt(now);
        res = reservationRepository.save(res);

        notificationRepository.save(new Notification(
                user,
                NotificationType.BOOKING,
                "Seat " + seat.getCode() + " reserved",
                "Check in within " + currentGraceMinutes() + " minutes using code " + res.getCheckinCode() + " to keep your seat.",
                now
        ));

        return toDto(res);
    }

    @Transactional
    public ReservationDto checkIn(User user, Long reservationId, String code) {
        Reservation res = findOwnedOrThrow(user, reservationId);
        Instant now = clock.instant();

        if (res.getStatus() != ReservationStatus.PENDING_CHECKIN) {
            throw ApiException.badRequest("Only pending reservations can be checked in.");
        }
        Instant graceDeadline = res.getStartTime().plus(Duration.ofMinutes(currentGraceMinutes()));
        if (now.isAfter(graceDeadline)) {
            throw ApiException.badRequest("Check-in grace period has expired.");
        }
        if (!res.getCheckinCode().equalsIgnoreCase(code.trim())) {
            throw ApiException.badRequest("Invalid check-in code.");
        }

        res.setStatus(ReservationStatus.ACTIVE);
        res.setCheckedInAt(now);
        return toDto(reservationRepository.save(res));
    }

    @Transactional
    public ReservationDto extendBooking(User user, Long reservationId) {
        Reservation res = findOwnedOrThrow(user, reservationId);
        if (res.getStatus() != ReservationStatus.ACTIVE) {
            throw ApiException.badRequest("Only active checked-in sessions can be extended.");
        }
        if (res.isExtended()) {
            throw ApiException.badRequest("This reservation has already been extended once.");
        }

        Instant newEnd = res.getEndTime().plus(Duration.ofHours(1));
        validateLibraryHoursAndHoliday(res.getStartTime(), newEnd);

        List<Reservation> conflicts = reservationRepository.findOverlappingSeatReservations(
                res.getSeat().getId(), BLOCKING_STATUSES, res.getEndTime(), newEnd
        );
        if (!conflicts.isEmpty()) {
            throw ApiException.conflict("Cannot extend: seat " + res.getSeat().getCode() + " is booked right after your slot.");
        }

        res.setEndTime(newEnd);
        res.setExtended(true);
        return toDto(reservationRepository.save(res));
    }

    @Transactional
    public ReservationDto endEarly(User user, Long reservationId) {
        Reservation res = findOwnedOrThrow(user, reservationId);
        if (!BLOCKING_STATUSES.contains(res.getStatus())) {
            throw ApiException.badRequest("Reservation is not currently active.");
        }
        res.setStatus(ReservationStatus.COMPLETED);
        res.setEndTime(clock.instant().isBefore(res.getEndTime()) ? clock.instant() : res.getEndTime());
        return toDto(reservationRepository.save(res));
    }

    @Transactional
    public void cancel(User user, Long reservationId) {
        Reservation res = reservationRepository.findById(reservationId)
                .orElseThrow(() -> ApiException.notFound("Reservation not found."));
        if (!res.getUser().getId().equals(user.getId()) && user.getRole() != Role.ADMIN) {
            throw ApiException.forbidden("You do not have permission to cancel this reservation.");
        }
        if (!BLOCKING_STATUSES.contains(res.getStatus())) {
            throw ApiException.badRequest("Only pending or active reservations can be cancelled.");
        }
        res.setStatus(ReservationStatus.CANCELLED);
        reservationRepository.save(res);
    }

    @Transactional(readOnly = true)
    public List<ReservationDto> getMyReservations(User user) {
        return reservationRepository.findByUserIdOrderByStartTimeDesc(user.getId())
                .stream()
                .map(this::toDto)
                .toList();
    }

    /**
     * Executed every 60 seconds by NoShowScheduler in Asia/Kolkata.
     */
    @Transactional
    public int releaseOverdueNoShows() {
        Instant cutoff = clock.instant().minus(Duration.ofMinutes(currentGraceMinutes()));
        List<Reservation> overdue = reservationRepository.findByStatusAndStartTimeLessThanEqual(
                ReservationStatus.PENDING_CHECKIN, cutoff
        );
        for (Reservation res : overdue) {
            res.setStatus(ReservationStatus.NO_SHOW);
            reservationRepository.save(res);
            strikeService.recordNoShowStrike(res.getUser(), res);
        }
        return overdue.size();
    }

    @Transactional
    public int completeFinishedSessions() {
        List<Reservation> finished = reservationRepository.findByStatusAndEndTimeLessThanEqual(
                ReservationStatus.ACTIVE, clock.instant()
        );
        for (Reservation res : finished) {
            res.setStatus(ReservationStatus.COMPLETED);
            reservationRepository.save(res);
        }
        return finished.size();
    }

    public void validateLibraryHoursAndHoliday(Instant start, Instant end) {
        ZonedDateTime s = start.atZone(zoneId);
        ZonedDateTime e = end.atZone(zoneId);

        if (!s.toLocalDate().equals(e.toLocalDate())) {
            throw ApiException.badRequest("Reservations cannot cross midnight in Asia/Kolkata.");
        }
        if (holidayRepository.existsByHolidayDate(s.toLocalDate())) {
            throw ApiException.badRequest("The library is closed for a holiday on " + s.toLocalDate() + ".");
        }
        LibraryHour hour = libraryHourRepository.findByDayOfWeek(s.getDayOfWeek())
                .orElseThrow(() -> ApiException.badRequest("Library hours are not configured for " + s.getDayOfWeek()));
        if (hour.isClosed()) {
            throw ApiException.badRequest("The library is closed on " + s.getDayOfWeek() + ".");
        }
        if (s.toLocalTime().isBefore(hour.getOpenTime()) || e.toLocalTime().isAfter(hour.getCloseTime())) {
            throw ApiException.badRequest("Bookings must fall within opening hours (" + hour.getOpenTime() + " - " + hour.getCloseTime() + " IST).");
        }
    }

    private Reservation findOwnedOrThrow(User user, Long reservationId) {
        Reservation res = reservationRepository.findById(reservationId)
                .orElseThrow(() -> ApiException.notFound("Reservation not found."));
        if (!res.getUser().getId().equals(user.getId())) {
            throw ApiException.forbidden("You do not have access to this reservation.");
        }
        return res;
    }

    private String generateCheckinCode() {
        StringBuilder sb = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return sb.toString();
    }

    public ReservationDto toDto(Reservation r) {
        Instant deadline = r.getStartTime().plus(Duration.ofMinutes(currentGraceMinutes()));
        return new ReservationDto(
                r.getId(),
                r.getSeat() != null ? r.getSeat().getId() : null,
                r.getSeat() != null ? r.getSeat().getCode() : null,
                r.getSeat() != null ? r.getSeat().getFloor() : (r.getRoom() != null ? r.getRoom().getFloor() : 0),
                r.getSeat() != null ? r.getSeat().getZone() : 0,
                r.getRoom() != null ? r.getRoom().getId() : null,
                r.getRoom() != null ? r.getRoom().getCode() : null,
                r.getStartTime(),
                r.getEndTime(),
                r.getStatus(),
                r.getCheckinCode(),
                deadline,
                r.getCheckedInAt(),
                r.isExtended(),
                r.getMemberEmails()
        );
    }
}
