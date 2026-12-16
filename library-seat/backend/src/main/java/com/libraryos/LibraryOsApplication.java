package com.libraryos;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.TimeZone;

/**
 * Entry point for LibraryOS — Smart Library Seat & Space Allocation Platform.
 * Pins the JVM default time zone to Asia/Kolkata so JPA, schedulers, and
 * date formatting stay consistent across every developer machine.
 */
@SpringBootApplication
@EnableScheduling
public class LibraryOsApplication {

    @Value("${libraryos.timezone:Asia/Kolkata}")
    private String timezone;

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"));
        SpringApplication.run(LibraryOsApplication.class, args);
    }

    @PostConstruct
    public void initTimezone() {
        TimeZone.setDefault(TimeZone.getTimeZone(timezone));
    }
}
