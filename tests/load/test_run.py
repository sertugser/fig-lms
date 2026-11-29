import unittest

import run


def summary(median, p95, failed, flows, rps):
    return {
        "flow_time": {"med": median, "p(95)": p95},
        "flow_failed": {"rate": failed},
        "flows": {"count": flows},
        "http_reqs": {"rate": rps},
    }


class ReadEnvTest(unittest.TestCase):
    def test_reads_values_and_ignores_comments_and_blank_lines(self):
        text = "# a comment\n\nSAMPLE_USER_PASSWORD=Pa=ss\nMOODLE_PORT=8000\r\n"

        self.assertEqual(
            run.parse_env(text),
            {"SAMPLE_USER_PASSWORD": "Pa=ss", "MOODLE_PORT": "8000"},
        )


class RowTest(unittest.TestCase):
    def test_a_finished_run_gives_its_numbers(self):
        row = run.row("login", 20, "moodle", 0, summary(90.04, 240.8, 0.025, 1200, 33.33))

        self.assertEqual(
            row,
            "| login | 20 | moodle | 1200 | 90.0 | 240.8 | 2.50 | 33.3 |",
        )

    def test_a_run_without_a_summary_is_marked_failed(self):
        self.assertEqual(
            run.row("grade", 50, "fig", 107, None),
            "| grade | 50 | fig | FAILED (k6 exit 107) | – | – | – | – |",
        )

    def test_a_summary_of_a_failed_k6_run_is_not_published(self):
        row = run.row("grade", 50, "fig", 107, summary(1, 2, 0, 3, 4))

        self.assertIn("FAILED (k6 exit 107)", row)

    def test_a_run_that_completed_no_flow_is_marked_failed(self):
        empty = {"http_reqs": {"rate": 1.0}}

        self.assertIn("FAILED (no flow completed)", run.row("login", 20, "fig", 0, empty))


if __name__ == "__main__":
    unittest.main()
