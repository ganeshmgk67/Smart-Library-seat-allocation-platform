package com.libraryos.service;

import com.libraryos.dto.Dtos.*;
import com.libraryos.exception.ApiException;
import com.libraryos.model.Enums.Role;
import com.libraryos.model.User;
import com.libraryos.repository.StrikeRepository;
import com.libraryos.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Handles BCrypt registration/login, 5-attempt / 5-minute rate-limit lockout,
 * generic invalid-credentials messaging, and server-side session token resolution.
 * The server never trusts client-supplied userId or role.
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final StrikeRepository strikeRepository;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    @Value("${libraryos.auth.token-ttl-hours:12}")
    private long tokenTtlHours;

    @Value("${libraryos.auth.max-failed-attempts:5}")
    private int maxFailedAttempts;

    @Value("${libraryos.auth.lockout-minutes:5}")
    private long lockoutMinutes;

    @Value("${libraryos.rules.strike-window-days:30}")
    private long strikeWindowDays;

    // In-memory token store suitable for single-node localhost deployment
    private final Map<String, TokenSession> sessions = new ConcurrentHashMap<>();
    private final Map<String, IpFailureBucket> ipFailures = new ConcurrentHashMap<>();

    private record TokenSession(Long userId, Instant expiresAt) {}
    private record IpFailureBucket(int count, Instant lockedUntil) {}

    public AuthService(UserRepository userRepository,
                       StrikeRepository strikeRepository,
                       PasswordEncoder passwordEncoder,
                       Clock clock) {
        this.userRepository = userRepository;
        this.strikeRepository = strikeRepository;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String email = req.email().toLowerCase().trim();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("An account with this email already exists.");
        }
        if (req.password().length() < 8) {
            throw ApiException.badRequest("Password must be at least 8 characters.");
        }
        User user = new User(email, passwordEncoder.encode(req.password()), req.fullName(), Role.STUDENT);
        user = userRepository.save(user);
        log.info("Registered new student account id={}", user.getId());
        return issueToken(user);
    }

    @Transactional
    public AuthResponse login(LoginRequest req, String clientIp) {
        Instant now = clock.instant();
        String ipKey = clientIp == null ? "unknown" : clientIp;

        IpFailureBucket ipBucket = ipFailures.get(ipKey);
        if (ipBucket != null && ipBucket.lockedUntil() != null && ipBucket.lockedUntil().isAfter(now)) {
            throw ApiException.tooManyRequests("Too many failed attempts. Please try again in 5 minutes.");
        }

        String email = req.email().toLowerCase().trim();
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);

        if (user != null && user.isLocked(now)) {
            throw ApiException.tooManyRequests("Too many failed attempts. Please try again in 5 minutes.");
        }

        if (user == null || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            recordIpFailure(ipKey, now);
            if (user != null) {
                int attempts = user.getFailedLoginAttempts() + 1;
                user.setFailedLoginAttempts(attempts);
                if (attempts >= maxFailedAttempts) {
                    user.setLockedUntil(now.plus(Duration.ofMinutes(lockoutMinutes)));
                    user.setFailedLoginAttempts(0);
                    log.warn("Account locked for {} minutes due to repeated failures userId={}", lockoutMinutes, user.getId());
                }
                userRepository.save(user);
            }
            // Always return generic message to prevent account enumeration
            throw ApiException.unauthorized("Invalid credentials.");
        }

        // Reset failure counters on successful login
        ipFailures.remove(ipKey);
        if (user.getFailedLoginAttempts() > 0 || user.getLockedUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
            userRepository.save(user);
        }

        return issueToken(user);
    }

    public void logout(String bearerToken) {
        String token = extractRawToken(bearerToken);
        if (token != null) {
            sessions.remove(token);
        }
    }

    public User requireAuthenticated(String authorizationHeader) {
        String token = extractRawToken(authorizationHeader);
        if (token == null) {
            throw ApiException.unauthorized("Authentication required.");
        }
        TokenSession session = sessions.get(token);
        if (session == null || session.expiresAt().isBefore(clock.instant())) {
            sessions.remove(token);
            throw ApiException.unauthorized("Session expired. Please sign in again.");
        }
        return userRepository.findById(session.userId())
                .orElseThrow(() -> ApiException.unauthorized("Account not found."));
    }

    public User requireAdmin(String authorizationHeader) {
        User user = requireAuthenticated(authorizationHeader);
        if (user.getRole() != Role.ADMIN) {
            throw ApiException.forbidden("Administrator access required.");
        }
        return user;
    }

    public UserProfileDto toProfile(User user) {
        Instant windowStart = clock.instant().minus(Duration.ofDays(strikeWindowDays));
        long activeStrikes = strikeRepository.countByUserIdAndResetByAdminFalseAndCreatedAtGreaterThanEqual(
                user.getId(), windowStart
        );
        return new UserProfileDto(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getRole(),
                activeStrikes,
                user.getSuspendedUntil()
        );
    }

    private AuthResponse issueToken(User user) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant expiresAt = clock.instant().plus(Duration.ofHours(tokenTtlHours));
        sessions.put(token, new TokenSession(user.getId(), expiresAt));
        return new AuthResponse(token, expiresAt, toProfile(user));
    }

    private void recordIpFailure(String ipKey, Instant now) {
        IpFailureBucket current = ipFailures.getOrDefault(ipKey, new IpFailureBucket(0, null));
        int next = current.count() + 1;
        if (next >= maxFailedAttempts) {
            ipFailures.put(ipKey, new IpFailureBucket(0, now.plus(Duration.ofMinutes(lockoutMinutes))));
        } else {
            ipFailures.put(ipKey, new IpFailureBucket(next, null));
        }
    }

    private String extractRawToken(String header) {
        if (header == null || !header.startsWith("Bearer ")) {
            return null;
        }
        String token = header.substring(7).trim();
        return token.isEmpty() ? null : token;
    }
}
