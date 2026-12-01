import unittest

import run_jmeter


def sample(label, elapsed, success="true"):
    return {"label": label, "elapsed": str(elapsed), "success": success}


class MetricsTest(unittest.TestCase):
    def test_flow_times_come_from_the_successful_flows_only(self):
        samples = [sample("flow", ms) for ms in (40, 10, 30, 20)] + [sample("flow", 9000, "false")]

        metrics = run_jmeter.metrics(samples, seconds=10)

        self.assertEqual(metrics["flows"]["count"], 4)
        self.assertEqual(metrics["flow_time"]["med"], 25)
        self.assertAlmostEqual(metrics["flow_time"]["p(95)"], 38.5)  # interpolated, as k6 does
        self.assertEqual(metrics["flow_failed"]["rate"], 0.2)

    def test_requests_are_the_samples_that_are_not_flows(self):
        samples = [sample("flow", 10), sample("login_post", 5), sample("login_me", 5)]

        self.assertEqual(run_jmeter.metrics(samples, seconds=4)["http_reqs"]["rate"], 0.5)

    def test_a_run_without_a_successful_flow_has_no_flow_time(self):
        metrics = run_jmeter.metrics([sample("flow", 5, "false")], seconds=10)

        self.assertNotIn("flow_time", metrics)

    def test_a_run_without_any_flow_has_no_numbers(self):
        self.assertIsNone(run_jmeter.metrics([sample("login_form", 5)], seconds=10))


if __name__ == "__main__":
    unittest.main()
