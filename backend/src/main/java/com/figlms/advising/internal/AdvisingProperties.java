package com.figlms.advising.internal;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Site settings of the advising module ({@code fig.advising.*}). Both features are new, so there is no Moodle default.
 *
 * @param termCreditLimit the most credits a student may take in one term (REQ-ADV-11); 30 is a full ECTS term
 */
@ConfigurationProperties("fig.advising")
record AdvisingProperties(@DefaultValue("30") int termCreditLimit) {

    AdvisingProperties {
        if (termCreditLimit <= 0) {
            throw new IllegalArgumentException("fig.advising.term-credit-limit must be positive");
        }
    }
}
