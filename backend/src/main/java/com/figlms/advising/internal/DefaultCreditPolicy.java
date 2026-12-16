package com.figlms.advising.internal;

import com.figlms.advising.api.AdvisorDirectory;
import com.figlms.advising.api.CreditPolicy;
import java.util.List;
import java.util.OptionalInt;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Service;

/** {@link CreditPolicy} and {@link AdvisorDirectory} from the V9 tables and {@code fig.advising.*}. */
@Service
@EnableConfigurationProperties(AdvisingProperties.class)
class DefaultCreditPolicy implements CreditPolicy, AdvisorDirectory {

    private final CreditRepository repository;
    private final AdvisingProperties properties;

    DefaultCreditPolicy(CreditRepository repository, AdvisingProperties properties) {
        this.repository = repository;
        this.properties = properties;
    }

    @Override
    public int termCreditLimit() {
        return properties.termCreditLimit();
    }

    @Override
    public OptionalInt creditsOf(long courseId) {
        return repository.credits(courseId);
    }

    @Override
    public boolean isAdvisorOf(long advisorId, long studentId) {
        return repository.advisorOf(studentId).filter(a -> a == advisorId).isPresent();
    }

    @Override
    public boolean isAdvisor(long userId) {
        return !repository.studentsOf(userId).isEmpty();
    }

    @Override
    public List<Long> studentsOf(long advisorId) {
        return repository.studentsOf(advisorId);
    }

    @Override
    public List<Long> advisedStudents() {
        return repository.advisedStudents();
    }
}
