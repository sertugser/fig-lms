import unittest

import run_ui


def report(completed, failed, steps):
    return {
        "aggregate": {
            "counters": {"vusers.completed": completed, "vusers.failed": failed},
            "summaries": {f"browser.step.{name}": {"median": m, "p95": p, "count": c}
                          for name, (m, p, c) in steps.items()},
        }
    }


class PlanTest(unittest.TestCase):
    def test_both_systems_run_every_level_one_after_the_other(self):
        runs = run_ui.plan(["login"], [1, 5], [0])

        self.assertEqual(
            [(r.users, r.system) for r in runs],
            [(1, "moodle"), (1, "fig"), (5, "moodle"), (5, "fig")],
        )

    def test_every_enrol_run_gets_users_that_have_not_enrolled_yet(self):
        runs = run_ui.plan(["enrol"], [1, 5], [0, 50])

        fig = [(r.users, r.background, r.offset) for r in runs if r.system == "fig"]
        self.assertEqual(fig, [(1, 0, 0), (5, 0, 1), (1, 50, 6), (5, 50, 7)])

    def test_flows_that_can_repeat_start_at_the_first_user(self):
        runs = run_ui.plan(["grade"], [1, 5], [0])

        self.assertEqual({r.offset for r in runs}, {0})


class ConfigTest(unittest.TestCase):
    def test_starts_exactly_the_wanted_number_of_users_with_the_system_scenario(self):
        config = run_ui.config(run_ui.Run("grade", 5, 0, "moodle", 0), "http://localhost:8000", None, False)

        self.assertEqual(config["config"]["phases"], [{"duration": 1, "arrivalCount": 5}])
        self.assertEqual(config["scenarios"][0]["testFunction"], "moodle_grade")
        self.assertEqual(config["config"]["target"], "http://localhost:8000")

    def test_measurement_runs_record_no_video(self):
        config = run_ui.config(run_ui.Run("login", 1, 0, "fig", 0), "http://x", None, False)

        engine = config["config"]["engines"]["playwright"]
        self.assertNotIn("recordVideo", engine["contextOptions"])
        self.assertTrue(engine["launchOptions"]["headless"])

    def test_a_recording_saves_video_into_the_given_folder(self):
        config = run_ui.config(run_ui.Run("login", 1, 0, "fig", 0), "http://x", "C:/videos", True)

        engine = config["config"]["engines"]["playwright"]
        self.assertEqual(engine["contextOptions"]["recordVideo"]["dir"], "C:/videos")
        self.assertFalse(engine["launchOptions"]["headless"])

    def test_the_browsers_ask_for_english_whatever_the_language_of_the_machine(self):
        config = run_ui.config(run_ui.Run("login", 1, 0, "fig", 0), "http://x", None, False)

        self.assertEqual(config["config"]["engines"]["playwright"]["contextOptions"]["locale"], "en-US")


class RowsTest(unittest.TestCase):
    RUN = None

    def setUp(self):
        self.run_ = run_ui.Run("grade", 5, 50, "fig", 0)

    def test_one_line_per_step_with_its_waiting_time(self):
        lines = run_ui.rows(self.run_, 0, report(5, 0, {"login": (120.0, 300.4, 5)}), None)

        self.assertEqual(lines, ["| grade | 5 | 50 | fig | login | 5 | 120 | 300 | 0 |"])

    def test_users_that_failed_are_counted_on_every_line(self):
        lines = run_ui.rows(self.run_, 0, report(3, 2, {"login": (1, 2, 3)}), None)

        self.assertTrue(lines[0].endswith("| 2 |"))

    def test_a_broken_run_shows_no_numbers(self):
        lines = run_ui.rows(self.run_, 1, report(5, 0, {"login": (1, 2, 5)}), None)

        self.assertEqual(lines, ["| grade | 5 | 50 | fig | FAILED (artillery exit 1) | – | – | – | – |"])

    def test_a_run_where_no_step_finished_is_failed(self):
        lines = run_ui.rows(self.run_, 0, report(0, 5, {}), None)

        self.assertIn("FAILED (no step finished, 5 users failed)", lines[0])

    def test_a_run_without_its_background_load_is_not_published(self):
        lines = run_ui.rows(self.run_, 0, report(5, 0, {"login": (1, 2, 5)}), "background load stopped early")

        self.assertEqual(
            lines, ["| grade | 5 | 50 | fig | FAILED (background load stopped early) | – | – | – | – |"])


class BackgroundCommandTest(unittest.TestCase):
    def test_k6_serves_the_api_that_is_used_to_stop_it(self):
        # Without --address k6 starts no API: it cannot be stopped and writes no numbers.
        command = run_ui.background_command("k6", "moodle")

        address = command[command.index("--address") + 1]
        self.assertIn(f"//{address}/", run_ui.K6_API)


class BackgroundProblemTest(unittest.TestCase):
    def test_a_healthy_background_load_has_no_problem(self):
        self.assertIsNone(run_ui.background_problem(True, {"flow_failed": {"rate": 0.0}, "flows": {"count": 900}}))

    def test_a_load_that_ended_before_the_browsers_did_is_a_problem(self):
        self.assertEqual(run_ui.background_problem(False, None), "background load stopped early")

    def test_a_load_mostly_made_of_errors_is_a_problem(self):
        summary = {"flow_failed": {"rate": 0.2}, "flows": {"count": 10}}

        self.assertEqual(run_ui.background_problem(True, summary), "background load had 20 % errors")

    def test_a_load_without_numbers_is_a_problem(self):
        self.assertEqual(run_ui.background_problem(True, None), "background load left no numbers")


if __name__ == "__main__":
    unittest.main()
