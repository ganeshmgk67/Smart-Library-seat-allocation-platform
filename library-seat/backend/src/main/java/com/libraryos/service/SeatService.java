package com.libraryos.service;

import com.libraryos.dto.Dtos.*;
import com.libraryos.exception.ApiException;
import com.libraryos.model.*;
import com.libraryos.model.Enums.*;
import com.libraryos.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Computes real-time seat availability, day timelines, and public library status
 * strictly in the configured Asia/Kolkata zone.
 */
@Service
public class SeatService {

    private final SeatRepository seatRepository;
    private final ReservationRepository reservationRepository;
    private final FavoriteRepository favoriteRepository;
    private final LibraryHourRepository libraryHourRepository;
    private final HolidayRepository holidayRepository;
    private final AnnouncementRepository announcementRepository;
    private final Clock clock;
    private final ZoneId zoneId;

    public SeatService(SeatRepository seatRepository,
                       ReservationRepository reservationRepository,
                       FavoriteRepository favoriteRepository,
                       LibraryHourRepository libraryHourRepository,
                       HolidayRepository holidayRepository,
                       AnnouncementRepository announcementRepository,
                       Clock clock,
                       ZoneId zoneId) {
        this.seatRepository = seatRepository;
        this.reservationRepository = reservationRepository;
        this.favoriteRepository = favoriteRepository;
        this.libraryHourRepository = libraryHourRepository;
        this.holidayRepository = holidayRepository;
        this.announcementRepository = announcementRepository;
        this.clock = clock;
        this.zoneId = zoneId;
    }

    @Transactional(readOnly = true)
    public PublicStatusDto getPublicStatus() {
        ZonedDateTime nowIst = clock.instant().atZone(zoneId);
        LocalDate today = nowIst.toLocalDate();
        boolean isHoliday = holidayRepository.existsByHolidayDate(today);
        LibraryHour hour = libraryHourRepository.findByDayOfWeek(nowIst.getDayOfWeek()).orElse(null);

        boolean open = false;
        String hoursLabel = "Closed";
        if (!isHoliday && hour != null && !hour.isClosed()) {
            hoursLabel = hour.getOpenTime() + " - " + hour.getCloseTime() + " IST";
            LocalTime t = nowIst.toLocalTime();
            open = !t.isBefore(hour.getOpenTime()) && t.isBefore(hour.getCloseTime());
        } else if (isHoliday) {
            hoursLabel = "Closed (Holiday)";
        }

        List<Seat> seats = seatRepository.findAll();
        List<Reservation> active = reservationRepository.findActiveInWindow(
                ReservationService.BLOCKING_STATUSES, clock.instant(), clock.instant().plus(Duration.ofMinutes(1))
        );
        Map<Long, Reservation> bySeat = new HashMap<>();
        for (Reservation r : active) {
            if (r.getSeat() != null) {
                bySeat.put(r.getSeat().getId(), r);
            }
        }

        int avail = 0, occ = 0, pend = 0, maint = 0;
        for (Seat s : seats) {
            if (s.getStatus() == SeatStatus.MAINTENANCE) {
                maint++;
            } else if (bySeat.containsKey(s.getId())) {
                if (bySeat.get(s.getId()).getStatus() == ReservationStatus.ACTIVE) occ++;
                else pend++;
            } else {
                avail++;
            }
        }

        boolean examMode = announcementRepository.existsByActiveTrueAndKind(AnnouncementKind.EXAM_MODE);
        String banner = announcementRepository.findByActiveTrueOrderByStartsAtDesc().stream()
                .findFirst()
                .map(a -> a.getTitle() + " — " + a.getBody())
                .orElse(null);

        return new PublicStatusDto(
                open,
                zoneId.getId(),
                nowIst.format(DateTimeFormatter.ofPattern("HH:mm 'IST'")),
                hoursLabel,
                seats.size(),
                avail,
                occ,
                pend,
                maint,
                examMode,
                banner
        );
    }

    @Transactional(readOnly = true)
    public List<SeatDto> listSeats(User currentUser,
                                   Integer floor,
                                   Integer zone,
                                   Instant startTime,
                                   Integer durationHours,
                                   Boolean power,
                                   Boolean quiet,
                                   Boolean favoritesOnly) {
        Instant slotStart = startTime != null ? startTime : clock.instant();
        int dur = durationHours != null ? durationHours : 1;
        Instant slotEnd = slotStart.plus(Duration.ofHours(dur));

        Set<Long> favIds = favoriteRepository.findByUserId(currentUser.getId()).stream()
                .map(f -> f.getSeat().getId())
                .collect(Collectors.toSet());

        List<Reservation> overlapping = reservationRepository.findActiveInWindow(
                ReservationService.BLOCKING_STATUSES, slotStart, slotEnd
        );
        Map<Long, Reservation> resBySeat = new HashMap<>();
        for (Reservation r : overlapping) {
            if (r.getSeat() != null) {
                resBySeat.put(r.getSeat().getId(), r);
            }
        }

        return seatRepository.findAllByOrderByFloorAscZoneAscCodeAsc().stream()
                .filter(s -> floor == null || s.getFloor() == floor)
                .filter(s -> zone == null || s.getZone() == zone)
                .filter(s -> power == null || !power || s.isHasPower())
                .filter(s -> quiet == null || !quiet || s.isQuiet())
                .filter(s -> favoritesOnly == null || !favoritesOnly || favIds.contains(s.getId()))
                .map(s -> {
                    Reservation r = resBySeat.get(s.getId());
                    String status;
                    if (s.getStatus() == SeatStatus.MAINTENANCE) {
                        status = "MAINTENANCE";
                    } else if (r != null) {
                        if (r.getUser().getId().equals(currentUser.getId())) status = "MINE";
                        else if (r.getStatus() == ReservationStatus.PENDING_CHECKIN) status = "PENDING";
                        else status = "OCCUPIED";
                    } else {
                        status = "AVAILABLE";
                    }
                    return new SeatDto(
                            s.getId(), s.getCode(), s.getFloor(), s.getZone(),
                            s.isHasPower(), s.isQuiet(), status, favIds.contains(s.getId()),
                            r != null ? r.getId() : null
                    );
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<TimelineBlockDto> getSeatDayTimeline(User user, Long seatId, LocalDate date) {
        if (!seatRepository.existsById(seatId)) {
            throw ApiException.notFound("Seat not found.");
        }
        LocalDate target = date != null ? date : clock.instant().atZone(zoneId).toLocalDate();
        LibraryHour hour = libraryHourRepository.findByDayOfWeek(target.getDayOfWeek())
                .orElse(new LibraryHour(target.getDayOfWeek(), LocalTime.of(8, 0), LocalTime.of(22, 0), false));

        ZonedDateTime dayOpen = target.atTime(hour.getOpenTime()).atZone(zoneId);
        ZonedDateTime dayClose = target.atTime(hour.getCloseTime()).atZone(zoneId);

        List<Reservation> dayBookings = reservationRepository.findSeatDayBookings(
                seatId, ReservationService.BLOCKING_STATUSES, dayOpen.toInstant(), dayClose.toInstant()
        );

        List<TimelineBlockDto> blocks = new ArrayList<>();
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("HH:mm");
        ZonedDateTime cursor = dayOpen;

        while (cursor.isBefore(dayClose)) {
            ZonedDateTime next = cursor.plusHours(1);
            Instant blockStart = cursor.toInstant();
            Instant blockEnd = next.toInstant();

            Reservation match = dayBookings.stream()
                    .filter(r -> r.getStartTime().isBefore(blockEnd) && r.getEndTime().isAfter(blockStart))
                    .findFirst().orElse(null);

            String status = "FREE";
            if (match != null) {
                status = match.getUser().getId().equals(user.getId()) ? "MINE" : "BOOKED";
            }
            blocks.add(new TimelineBlockDto(blockStart, blockEnd, cursor.format(fmt) + "-" + next.format(fmt), status));
            cursor = next;
        }
        return blocks;
    }
}
