package com.libraryos.service;

import com.libraryos.model.Enums.NotificationType;
import com.libraryos.model.Notification;
import com.libraryos.model.Reservation;
import com.libraryos.model.Strike;
import com.libraryos.model.User;
import com.libraryos.repository.NotificationRepository;
import com.libraryos.repository.StrikeRepository;
import com.libraryos.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Manages the 30-day rolling strike policy:
 * 3 non-reset NO_SHOW strikes within 30 days triggers a 7-day booking suspension.
 */
@Service
public class StrikeService {

    private final StrikeRepository strikeRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final Clock clock;

    @Value("${libraryos.rules.strike-threshold:3}")
    private int strikeThreshold;

    @Value("${libraryos.rules.strike-window-days:30}")
    private long strikeWindowDays;

    @Value("${libraryos.rules.suspension-days:7}")
    private long suspensionDays;

    public StrikeService(StrikeRepository strikeRepository,
                         UserRepository userRepository,
                         NotificationRepository notificationRepository,
                         Clock clock) {
        this.strikeRepository = strikeRepository;
        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
        this.clock = clock;
    }

    @Transactional
    public void recordNoShowStrike(User user, Reservation reservation) {
        Instant now = clock.instant();
        strikeRepository.save(new Strike(user, reservation, "NO_SHOW", now));

        Instant windowStart = now.minus(Duration.ofDays(strikeWindowDays));
        long activeCount = strikeRepository.countByUserIdAndResetByAdminFalseAndCreatedAtGreaterThanEqual(
                user.getId(), windowStart
        );

        if (activeCount >= strikeThreshold) {
            Instant suspendedUntil = now.plus(Duration.ofDays(suspensionDays));
            user.setSuspendedUntil(suspendedUntil);
            userRepository.save(user);

            notificationRepository.save(new Notification(
                    user,
                    NotificationType.STRIKE,
                    "Booking suspended for " + suspensionDays + " days",
                    "You reached " + activeCount + " no-show strikes in the last " + strikeWindowDays + " days. Contact the library admin to request a review.",
                    now
            ));
        } else {
            notificationRepository.save(new Notification(
                    user,
                    NotificationType.STRIKE,
                    "No-show strike recorded (" + activeCount + "/" + strikeThreshold + ")",
                    "Missed check-in for seat " + reservation.getSeat().getCode() + ". Reaching " + strikeThreshold + " strikes in 30 days results in a 7-day suspension.",
                    now
            ));
        }
    }

    @Transactional
    public void resetStrikes(User admin, Long targetUserId) {
        User target = userRepository.findById(targetUserId).orElseThrow();
        List<Strike> active = strikeRepository.findByUserIdAndResetByAdminFalse(targetUserId);
        for (Strike s : active) {
            s.setResetByAdmin(true);
            s.setResetAdminId(admin.getId());
        }
        strikeRepository.saveAll(active);
        target.setSuspendedUntil(null);
        userRepository.save(target);
    }
}
