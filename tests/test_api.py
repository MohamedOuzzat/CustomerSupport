"""python -m unittest discover tests"""
import json
import os
import unittest

os.environ["ENGINE"] = "retrieval"

from fastapi.testclient import TestClient  # noqa: E402

from api.main import app  # noqa: E402


class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def ask(self, text):
        response = self.client.post("/chat", json={"messages": [{"role": "user", "content": text}]})
        self.assertEqual(response.status_code, 200)
        return [json.loads(line) for line in response.text.splitlines()]

    def test_routes_and_streams(self):
        events = self.ask("I want to get a refund for my order")
        self.assertEqual(events[0]["category"], "REFUND")
        self.assertEqual(events[-1]["type"], "done")
        self.assertTrue("".join(e.get("text", "") for e in events))

    def test_off_topic_is_not_routed(self):
        self.assertIsNone(self.ask("zxqv blorp quantum giraffes")[0]["intent"])

    def test_rejects_blank_message(self):
        response = self.client.post("/chat", json={"messages": [{"role": "user", "content": "  "}]})
        self.assertEqual(response.status_code, 422)

    def test_topics(self):
        self.assertEqual(len(self.client.get("/topics").json()), 11)


if __name__ == "__main__":
    unittest.main()
