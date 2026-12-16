package com.libraryos.config;

import com.libraryos.model.*;
import com.libraryos.model.Enums.*;
import com.libraryos.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.*;
import java.util.List;

/**
 * Idempotent seed data runner:
 * - 1 admin, 3 students (BCrypt passwords)
 * - 3 floors x 3 zones = 60 seats (1 seeded MAINTENANCE with open issue)
 * - 3 group study rooms
 * - Mon-Sun Asia/Kolkata opening hours, 2 holidays, 1 announcement, sample bookings
 */
@Component
public class SeedDataRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(SeedDataRunner.class);

    private final UserRepository userRepository;
    private final SeatRepository seatRepository;
    private final RoomRepository roomRepository;
    private final LibraryHourRepository libraryHourRepository;
    private final HolidayRepository holidayRepository;
    private final AnnouncementRepository announcementRepository;
    private final SeatIssueRepository seatIssueRepository;
    private final ReservationRepository reservationRepository;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final ZoneId zoneId;

    @Value("${libraryos.seed.admin-password:Admin@1234}")
    private String adminPassword;

    public SeedDataRunner(UserRepository userRepository,
                          SeatRepository seatRepository,
                          RoomRepository roomRepository,
                          LibraryHourRepository libraryHourRepository,
                          HolidayRepository holidayRepository,
                          AnnouncementRepository announcementRepository,
                          SeatIssueRepository seatIssueRepository,
                          ReservationRepository reservationRepository,
                          PasswordEncoder passwordEncoder,
                          Clock clock,
                          ZoneId zoneId) {
        this.userRepository = userRepository;
        this.seatRepository = seatRepository;
        this.roomRepository = roomRepository;
        this.libraryHourRepository = libraryHourRepository;
        this.holidayRepository = holidayRepository;
        this.announcementRepository = announcementRepository;
        this.seatIssueRepository = seatIssueRepository;
        this.reservationRepository = reservationRepository;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.zoneId = zoneId;
    }

    @Override
    public void run(String... args) {
        if (userRepository.count() > 0) {
            return;
        }

        // 1. Seed Users (demo passwords documented in README)
        User admin = userRepository.save(new User("admin@libraryos.edu", passwordEncoder.encode(adminPassword), "Dr. Kavita Rao", Role.ADMIN));
        User ananya = userRepository.save(new User("ananya@libraryos.edu", passwordEncoder.encode("Student@1234"), "Ananya Sharma", Role.STUDENT));
        User rohan = userRepository.save(new User("rohan@libraryos.edu", passwordEncoder.encode("Student@1234"), "Rohan Verma", Role.STUDENT));
        userRepository.save(new User("meera@libraryos.edu", passwordEncoder.encode("Student@1234"), "Meera Nair", Role.STUDENT));

        // 2. Seed 60 Seats across 3 floors x 3 zones
        Seat maintenanceSeat = null;
        for (int floor = 1; floor <= 3; floor++) {
            for (int zone = 1; zone <= 3; zone++) {
                int count = (zone == 3) ? 6 : 7; // (7+7+6) * 3 = 60 seats
                for (int n = 1; n <= count; n++) {
                    String code = String.format("FL%d-Z%d-%02d", floor, zone, n);
                    boolean hasPower = (n % 2 == 1) || zone == 1;
                    boolean quiet = (floor == 3) || (zone == 2);
                    Seat seat = new Seat(code, floor, zone, hasPower, quiet);
                    if (code.equals("FL2-Z2-04")) {
                        seat.setStatus(SeatStatus.MAINTENANCE);
                        maintenanceSeat = seat;
                    }
                    seatRepository.save(seat);
                }
            }
        }

        if (maintenanceSeat != null) {
            SeatIssue issue = new SeatIssue();
            issue.setSeat(maintenanceSeat);
            issue.setReporter(rohan);
            issue.setCategory(IssueCategory.POWER);
            issue.setDescription("Desk power outlet is loose and not supplying charge.");
            issue.setStatus(IssueStatus.OPEN);
            seatIssueRepository.save(issue);
        }

        // 3. Seed Group Study Rooms
        roomRepository.saveAll(List.of(
                new Room("RM-101", "Collaboration Pod A", 1, 4, false, true),
                new Room("RM-201", "Seminar Room B", 2, 6, true, true),
                new Room("RM-301", "Quiet Project Suite", 3, 8, true, true)
        ));

        // 4. Seed Opening Hours (Asia/Kolkata)
        for (DayOfWeek dow : DayOfWeek.values()) {
            boolean isSunday = dow == DayOfWeek.SUNDAY;
            libraryHourRepository.save(new LibraryHour(
                    dow,
                    isSunday ? LocalTime.of(9, 0) : LocalTime.of(8, 0),
                    isSunday ? LocalTime.of(18, 0) : LocalTime.of(22, 0),
                    false
            ));
        }

        // 5. Seed Holidays
        LocalDate today = clock.instant().atZone(zoneId).toLocalDate();
        holidayRepository.save(new Holiday(today.plusDays(14), "Semester Break Maintenance Day"));
        holidayRepository.save(new Holiday(today.plusDays(30), "University Foundation Day"));

        // 6. Seed Announcement
        Announcement ann = new Announcement();
        ann.setCreatedBy(admin);
        ann.setTitle("Extended reading hours");
        ann.setBody("Floor 3 quiet zone remains open until 22:00 IST Monday through Saturday. Check in within 15 minutes of booking.");
        ann.setKind(AnnouncementKind.INFO);
        ann.setActive(true);
        ann.setStartsAt(clock.instant());
        announcementRepository.save(ann);

        // 7. Seed sample completed history for Ananya
        Seat sampleSeat = seatRepository.findByCodeIgnoreCase("FL1-Z1-01").orElse(null);
        if (sampleSeat != null) {
            Reservation history = new Reservation();
            history.setUser(ananya);
            history.setSeat(sampleSeat);
            ZonedDateTime yesterday = clock.instant().atZone(zoneId).minusDays(1).withHour(10).withMinute(0).withSecond(0).withNano(0);
            history.setStartTime(yesterday.toInstant());
            history.setEndTime(yesterday.plusHours(2).toInstant());
            history.setStatus(ReservationStatus.COMPLETED);
            history.setCheckinCode("HIST01");
            history.setCheckedInAt(yesterday.plusMinutes(4).toInstant());
            reservationRepository.save(history);
        }

        log.info("LibraryOS seed data initialized: 4 users, 60 seats, 3 rooms, hours, holidays, and announcement.");
    }
}
