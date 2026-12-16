package com.libraryos.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.ZoneId;

/**
 * Shared time and cryptographic beans.
 * Injecting a ZoneId-pinned Clock lets unit tests deterministically simulate
 * midnight rollover, closing hours, and 15-minute no-show deadlines.
 */
@Configuration
public class AppConfig {

    @Bean
    public ZoneId libraryZoneId(@Value("${libraryos.timezone:Asia/Kolkata}") String timezone) {
        return ZoneId.of(timezone);
    }

    @Bean
    public Clock libraryClock(ZoneId libraryZoneId) {
        return Clock.system(libraryZoneId);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(10);
    }
}
