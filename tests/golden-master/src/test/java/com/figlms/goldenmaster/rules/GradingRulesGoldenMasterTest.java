package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.FigBackendClient.Response;
import org.junit.jupiter.api.DisplayName;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

import static com.figlms.goldenmaster.rules.Fig.outcome;
import static com.figlms.goldenmaster.rules.Fig.permitted;
import static com.figlms.goldenmaster.rules.Fig.moodleCode;
import static com.figlms.goldenmaster.rules.Fig.success;

/** Grading (REQ-GRD-01..08, docs/srs/modules/grading.md). The Moodle side is moodle/grading.php. */
@DisplayName("Golden master: grading rules, Moodle vs new system")
class GradingRulesGoldenMasterTest extends RuleGoldenMasterTest {

    @Override
    String module() {
        return "grading";
    }

    @Override
    String title() {
        return "Grading (REQ-GRD-01..08)";
    }

    /** A course with one student and manual items A, B, C (0..100) in the top category, as fig_gradebook() in Moodle. */
    static final class Gradebook {
        final Fig fig;
        final String course;
        final String student;
        final long category;
        final Map<String, Long> items = new LinkedHashMap<>();

        Gradebook(Fig fig, String base, Map<String, Double> weights, Map<String, Double> grades) {
            this.fig = fig;
            course = fig.course(base);
            student = fig.user("gmstudent");
            fig.enrol(student, course);
            long root = -1;
            for (JsonNode c : fig.ok(fig.admin("GET", "/api/grading/courses/" + course + "/categories", null), "Categories")) {
                if (c.path("parentId").isNull() || c.path("parentId").isMissingNode()) {
                    root = c.path("id").asLong();
                }
            }
            category = root;
            weights.forEach((name, weight) -> items.put(name, fig.ok(fig.admin("POST", "/api/grading/courses/" + course
                    + "/items", Map.of("name", "Item " + name, "gradeMin", 0, "gradeMax", 100, "weight", weight)),
                    "Creating item " + name).path("id").asLong()));
            grades.forEach((name, grade) -> fig.ok(grade(Fig.ADMIN, name, grade), "Grading " + name));
        }

        Response grade(String caller, String item, double grade) {
            return fig.as(caller, "PUT", "/api/grading/items/" + items.get(item) + "/grades/" + student, Map.of("grade", grade));
        }

        Response settings(String caller, String aggregation, boolean onlyGraded, int dropLow, int keepHigh) {
            return fig.as(caller, "PUT", "/api/grading/courses/" + course + "/categories/" + category, Map.of(
                    "aggregation", aggregation, "aggregateOnlyGraded", onlyGraded, "dropLow", dropLow, "keepHigh", keepHigh));
        }

        void aggregate(String aggregation, boolean onlyGraded, int dropLow, int keepHigh) {
            fig.ok(settings(Fig.ADMIN, aggregation, onlyGraded, dropLow, keepHigh), "Category settings");
        }

        void aggregate(String aggregation) {
            aggregate(aggregation, true, 0, 0);
        }

        /** The student's user report as {@code viewer} sees it. */
        Response report(String viewer, String subject) {
            return fig.as(viewer, "GET", "/api/grading/courses/" + course + "/users/" + subject, null);
        }

        /** The student's course total, as the admin sees it (null = empty), rounded like the Moodle side. */
        Double total() {
            JsonNode total = fig.ok(report(Fig.ADMIN, student), "User report").path("total");
            return total.isNull() || total.isMissingNode() ? null : Math.round(total.asDouble() * 100) / 100.0;
        }

        Double stored(String item) {
            return gradesSeenBy(Fig.ADMIN).get("Item " + item);
        }

        /** Item name -> grade that {@code viewer} sees in the student's report (null = not shown). */
        Map<String, Double> gradesSeenBy(String viewer) {
            Map<String, Double> seen = new TreeMap<>();
            for (JsonNode item : fig.ok(report(viewer, student), "User report").path("items")) {
                if (item.path("type").asText().equals("MANUAL")) {
                    JsonNode grade = item.path("grade");
                    seen.put(item.path("name").asText(), grade.isNull() || grade.isMissingNode() ? null : grade.asDouble());
                }
            }
            return seen;
        }

        String staff(String role, boolean elsewhere) {
            String u = fig.user("gm" + role);
            fig.enrol(u, elsewhere ? fig.course("GMOTHER") : course, role);
            return u;
        }
    }

    private static Map<String, Double> m(Object... pairs) {
        Map<String, Double> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            out.put((String) pairs[i], ((Number) pairs[i + 1]).doubleValue());
        }
        return out;
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        // REQ-GRD-01 aggregation method
        s.put("REQ-GRD-01-normal", fig -> {
            Gradebook g = new Gradebook(fig, "GMAGG1", m("A", 1, "B", 1), m("A", 80, "B", 40));
            g.aggregate("MEAN");
            return outcome("total", g.total());
        });
        s.put("REQ-GRD-01-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMAGG2", m("A", 1, "B", 1, "C", 1), m("A", 80, "B", 40, "C", 70));
            Map<String, Object> out = new LinkedHashMap<>();
            for (String[] a : new String[][] {{"median", "MEDIAN"}, {"min", "MIN"}, {"max", "MAX"}}) {
                g.aggregate(a[1]);
                out.put(a[0], g.total());
            }
            return out;
        });
        s.put("REQ-GRD-01-invalid", fig -> {
            Gradebook g = new Gradebook(fig, "GMAGG3", m("A", 1), m());
            String other = fig.course("GMAGG3B");
            fig.enrol(g.student, other);
            long item = fig.ok(fig.admin("POST", "/api/grading/courses/" + other + "/items", Map.of("name", "Elsewhere",
                    "gradeMin", 0, "gradeMax", 100)), "Item elsewhere").path("id").asLong();
            fig.ok(fig.admin("PUT", "/api/grading/items/" + item + "/grades/" + g.student, Map.of("grade", 90)), "Grade");
            g.aggregate("MEAN");
            return outcome("total", g.total());
        });
        s.put("REQ-GRD-01-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMAGG4", m("A", 1), m());
            return outcome("allowed", permitted(g.settings(g.student, "MEDIAN", true, 0, 0)));
        });

        // REQ-GRD-02 weighted mean
        s.put("REQ-GRD-02-normal", fig -> weighted(fig, "GMWGT1", 1, 3));
        s.put("REQ-GRD-02-boundary", fig -> weighted(fig, "GMWGT2", 1, 0));
        s.put("REQ-GRD-02-invalid", fig -> weighted(fig, "GMWGT3", 0, 0));
        s.put("REQ-GRD-02-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMWGT4", m("A", 1), m());
            return outcome("allowed", permitted(fig.as(g.student, "PUT", "/api/grading/items/" + g.items.get("A"),
                    Map.of("weight", 5))));
        });

        // REQ-GRD-03 empty grades
        s.put("REQ-GRD-03-normal", fig -> {
            Gradebook g = new Gradebook(fig, "GMEMP1", m("A", 1, "B", 1, "C", 1), m("A", 80, "B", 40));
            g.aggregate("MEAN", true, 0, 0);
            return outcome("total", g.total());
        });
        s.put("REQ-GRD-03-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMEMP2", m("A", 1, "B", 3, "C", 2), m("A", 80, "B", 40));
            g.aggregate("MEAN", false, 0, 0);
            Double mean = g.total();
            g.aggregate("WEIGHTED_MEAN", false, 0, 0);
            return outcome("mean", mean, "weightedMean", g.total());
        });
        s.put("REQ-GRD-03-invalid", fig -> {
            Gradebook g = new Gradebook(fig, "GMEMP3", m("A", 1, "B", 1), m());
            g.aggregate("MEAN", true, 0, 0);
            Double excluded = g.total();
            g.aggregate("MEAN", false, 0, 0);
            return outcome("emptyExcluded", excluded, "emptyCounted", g.total());
        });
        s.put("REQ-GRD-03-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMEMP4", m("A", 1), m());
            return outcome("allowed", permitted(g.settings(g.student, "MEAN", false, 0, 0)));
        });

        // REQ-GRD-04 drop lowest / keep highest
        s.put("REQ-GRD-04-normal", fig -> {
            Gradebook g = new Gradebook(fig, "GMDROP1", m("A", 1, "B", 1, "C", 1), m("A", 80, "B", 40));
            g.aggregate("MEAN", true, 1, 0);
            Double excluded = g.total();
            g.aggregate("MEAN", false, 1, 0);
            return outcome("emptyExcluded", excluded, "emptyCounted", g.total());
        });
        s.put("REQ-GRD-04-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMDROP2", m("A", 1, "B", 1, "C", 1), m("A", 80, "B", 40, "C", 70));
            JsonNode saved = fig.ok(g.settings(Fig.ADMIN, "MEAN", true, 1, 2), "Category settings");
            return outcome("dropLow", saved.path("dropLow").asInt(), "keepHigh", saved.path("keepHigh").asInt(),
                    "total", g.total());
        });
        s.put("REQ-GRD-04-invalid", fig -> {
            Gradebook g = new Gradebook(fig, "GMDROP3", m("A", 1, "B", 1), m("A", 80, "B", 40));
            g.aggregate("MEAN", true, 3, 0);
            Double dropAll = g.total();
            g.aggregate("MEAN", true, 0, 1);
            return outcome("dropMoreThanThereAre", dropAll, "keepHighest1", g.total());
        });
        s.put("REQ-GRD-04-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMDROP4", m("A", 1), m());
            return outcome("allowed", permitted(g.settings(g.student, "MEAN", true, 1, 0)));
        });

        // REQ-GRD-05 grade limits
        s.put("REQ-GRD-05-normal", fig -> outcome("stored",
                new Gradebook(fig, "GMLIM1", m("A", 1), m("A", 75.5)).stored("A")));
        s.put("REQ-GRD-05-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMLIM2", m("A", 1, "B", 1), m("A", 100, "B", 150));
            return outcome("atMaximum", g.stored("A"), "aboveMaximum", g.stored("B"));
        });
        s.put("REQ-GRD-05-invalid", fig -> outcome("stored",
                new Gradebook(fig, "GMLIM3", m("A", 1), m("A", -5)).stored("A")));
        s.put("REQ-GRD-05-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMLIM4", m("A", 1), m());
            return outcome("allowed", permitted(g.grade(g.student, "A", 100)));
        });

        // REQ-GRD-06 students see only their own grades
        s.put("REQ-GRD-06-normal", fig -> {
            Gradebook g = new Gradebook(fig, "GMOWN1", m("A", 1, "B", 1, "C", 1), m("A", 80, "B", 40));
            return outcome("items", g.gradesSeenBy(g.student));
        });
        s.put("REQ-GRD-06-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMOWN2", m("A", 1), m("A", 80));
            fig.ok(fig.admin("PUT", "/api/course/courses/" + g.course + "/show-grades", Map.of("showGrades", false)),
                    "Show grades off");
            return reportOutcome(g, g.student, g.student);
        });
        s.put("REQ-GRD-06-invalid", fig -> {
            Gradebook g = new Gradebook(fig, "GMOWN3", m("A", 1), m("A", 80));
            String other = fig.user("gmother");
            fig.enrol(other, g.course);
            return reportOutcome(g, other, g.student);
        });
        s.put("REQ-GRD-06-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMOWN4", m("A", 1), m("A", 80));
            Response all = fig.as(g.student, "GET", "/api/grading/courses/" + g.course + "/report", null);
            return success(all) ? outcome("items", "all") : outcome("error", moodleCode(all));
        });

        // REQ-GRD-07 hidden grades
        s.put("REQ-GRD-07-normal", fig -> {
            Gradebook g = new Gradebook(fig, "GMHID1", m("A", 1, "B", 1), m("A", 80, "B", 40));
            fig.ok(fig.admin("PUT", "/api/grading/items/" + g.items.get("B"), Map.of("hidden", true)), "Hiding B");
            Map<String, Double> seen = g.gradesSeenBy(g.student);
            return outcome("seesA", seen.get("Item A") != null, "seesB", seen.get("Item B") != null);
        });
        s.put("REQ-GRD-07-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMHID2", m("A", 1, "B", 1), m("A", 80, "B", 40));
            fig.ok(fig.admin("PUT", "/api/grading/items/" + g.items.get("B"), Map.of("hidden", true)), "Hiding B");
            String teacher = g.staff("teacher", false);
            return outcome("seesB", g.gradesSeenBy(teacher).get("Item B") != null);
        });
        s.put("REQ-GRD-07-invalid", fig -> {
            Gradebook g = new Gradebook(fig, "GMHID3", m("A", 1, "B", 1), m("A", 80, "B", 40));
            fig.ok(fig.admin("PUT", "/api/grading/items/" + g.items.get("B") + "/grades/" + g.student + "/flags",
                    Map.of("hidden", true, "locked", false)), "Hiding one grade");
            Map<String, Double> seen = g.gradesSeenBy(g.student);
            return outcome("seesA", seen.get("Item A") != null, "seesB", seen.get("Item B") != null);
        });
        s.put("REQ-GRD-07-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMHID4", m("A", 1), m());
            return outcome("allowed", permitted(fig.as(g.student, "PUT", "/api/grading/items/" + g.items.get("A"),
                    Map.of("hidden", true))));
        });

        // REQ-GRD-08 only staff change and see everything
        s.put("REQ-GRD-08-normal", fig -> {
            Gradebook g = new Gradebook(fig, "GMSTAFF1", m("A", 1), m());
            return editAndViewAll(g, g.staff("teacher", false));
        });
        s.put("REQ-GRD-08-boundary", fig -> {
            Gradebook g = new Gradebook(fig, "GMSTAFF2", m("A", 1), m());
            return outcome("editingteacher", editAndViewAll(g, g.staff("editingteacher", false)),
                    "manager", editAndViewAll(g, g.staff("manager", false)));
        });
        s.put("REQ-GRD-08-invalid", fig -> {
            Gradebook g = new Gradebook(fig, "GMSTAFF3", m("A", 1), m());
            return editAndViewAll(g, g.staff("editingteacher", true));
        });
        s.put("REQ-GRD-08-unauthorized", fig -> {
            Gradebook g = new Gradebook(fig, "GMSTAFF4", m("A", 1), m());
            return editAndViewAll(g, g.student);
        });
    }

    private static Map<String, Object> weighted(Fig fig, String base, double weightA, double weightB) {
        Gradebook g = new Gradebook(fig, base, m("A", weightA, "B", weightB), m("A", 80, "B", 40));
        g.aggregate("WEIGHTED_MEAN");
        return outcome("total", g.total());
    }

    private static Map<String, Object> reportOutcome(Gradebook g, String viewer, String subject) {
        Response report = g.report(viewer, subject);
        return success(report) ? outcome("items", "shown") : outcome("error", moodleCode(report));
    }

    private static Map<String, Object> editAndViewAll(Gradebook g, String user) {
        return outcome("edit", permitted(g.grade(user, "A", 50)),
                "viewAll", permitted(g.fig.as(user, "GET", "/api/grading/courses/" + g.course + "/report", null)));
    }
}
