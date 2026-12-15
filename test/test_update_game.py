"""Deployment control-flow checks. No Docker daemon, VPS, Git or remote calls."""
from contextlib import closing, redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("update_game", Path(__file__).resolve().parents[1] / "deploy/update_game.py")
game = importlib.util.module_from_spec(spec)
spec.loader.exec_module(game)
SHA = "a" * 40
PREVIOUS = "b" * 32
BUILD = "c" * 32
SERVICE = game.SERVICE
POLICY = {"stable": PREVIOUS, "pins": {"test": BUILD}, "rollout": None}


class UpdateGameTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        quiet = redirect_stdout(io.StringIO())
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)
        self.catalogue = [{"id": "kingdom-midgard", "start": 1, "end": 2}]
        self.events = []
        self.image = self.tag = "before"
        self.live = PREVIOUS
        self.fail_health = self.admin_changed = self.stale = False

        def backup(cid, folder):
            self.events.append("snapshot")
            with closing(sqlite3.connect(folder / "world.sqlite")) as db, db:
                db.execute("CREATE TABLE release_history(rev,policy)")
                db.execute("INSERT INTO release_history VALUES(5,?)", (json.dumps(POLICY),))

        mocks = dict(BACKUPS=root, LAST=root / "last", backup=backup, output=self.output,
                     volume=lambda _: "online_world", client_id=lambda: BUILD, run=self.run_command,
                     wait_for_sites=lambda: None, https=self.https, sleep=lambda _: None)
        ctx = patch.multiple(game, **mocks)
        ctx.start()
        self.addCleanup(ctx.stop)

    def output(self, *args):
        if args[0] == "git":
            return {"rev-parse": SHA, "status": "", "branch": "main"}[args[1]]
        if "config" in args:
            if "--images" in args:
                return "game:latest"
            return json.dumps({"name": "asgard-online", "services": {SERVICE: {
                "volumes": [{"source": "world", "target": game.DATA, "type": "volume"}],
                "environment": {"ASGARD_CRM_HOST": game.shared["CRM"]}}},
                "volumes": {"world": {"name": "online_world"}}})
        if "volume" in args:
            return "online_world"
        if "ps" in args:
            return "container"
        if "printenv" in args:
            return game.DATA
        if "{{.State.Health.Status}}" in args:
            return "healthy"
        if "inspect" in args:
            return self.tag if "image" in args else self.image
        if "crm/publish-installed.mjs" in args:
            self.assertEqual(args[-2:], ("5", BUILD))
            self.events.append("publish")
            self.live = BUILD
            return BUILD
        self.failUnexpected(args)

    def run_command(self, *args, **kwargs):
        self.assertNotIn("down", args)
        if "build" in args:
            self.assertEqual(args[-1], SERVICE)
            self.events.append("build")
            self.tag = "after"
        elif "up" in args:
            self.assertIn("--no-deps", args)
            self.assertIn("--no-build", args)
            self.assertEqual(args[-1], SERVICE)
            override = json.loads(Path(args[args.index("up")-1]).read_text())
            self.assertEqual(override["volumes"]["world"], {"external": True, "name": "online_world"})
            self.image = self.tag
            self.events.append(self.image)
        elif "tag" in args and args[-1] == "game:latest":
            self.tag = args[-2]
        elif game.RESTORE in args:
            if args[-1] == "check":
                if self.admin_changed:
                    raise RuntimeError("Раздачу изменил другой оператор.")
                return
            self.assertEqual(args[-3:], ("5", BUILD, PREVIOUS))
            self.events.append("restore")
            self.live = PREVIOUS
        elif not ({"test", "tag", "save", "inspect"} & set(args)):
            self.failUnexpected(args)

    def https(self, domain, path, status=False):
        if path == "/api/release":
            if self.stale and self.live == BUILD:
                self.stale = False
                return json.dumps({"build": PREVIOUS})
            return json.dumps({"build": self.live})
        if path == "/":
            return f'<meta name="asgard-release" content="{self.live}">'
        if path.endswith("catalogue"):
            return json.dumps({"worlds": self.catalogue, "landing": None, "account": None})
        if path.endswith("/profile") and status:
            return "401"
        if path.endswith("/landing"):
            return "null"
        if path.endswith("/landing-save.mjs"):
            return "export async function loadLanding(){}"
        if path == "/kingdom?course=landing":
            return "" if self.fail_health else f'<meta name="asgard-release" content="{self.live}"><section id="landing-course">'
        self.failUnexpected(path)

    def failUnexpected(self, value):
        raise AssertionError(str(value))

    def test_empty_world_catalogue_is_healthy_after_owner_removal(self):
        self.catalogue = []
        game.update(SHA)
        self.assertEqual(self.live, BUILD)

    def test_only_game_is_recreated_and_manual_rollback_keeps_the_live_volume(self):
        game.update(SHA)
        folder = game.BACKUPS / game.LAST.read_text()
        self.assertEqual(json.loads((folder / "rollback.json").read_text())["policy"], POLICY)
        game.rollback(folder)
        self.assertEqual(self.events, ["snapshot", "build", "after", "publish", "before", "restore"])

    def test_fault_after_publication_rolls_back_both_image_and_policy(self):
        self.fail_health = True
        with self.assertRaisesRegex(RuntimeError, "высадку"):
            game.update(SHA)
        self.assertEqual(self.events[-3:], ["publish", "before", "restore"])
        self.assertEqual(self.live, PREVIOUS)

    def test_mismatched_sha_or_volume_never_starts_an_update(self):
        with self.assertRaisesRegex(RuntimeError, "origin/main"):
            game.update("0" * 40)
        with patch.object(game, "volume", return_value="other"):
            with self.assertRaisesRegex(RuntimeError, "том"):
                game.update(SHA)
        self.assertFalse(self.events)

    def test_single_delayed_response_does_not_roll_back_the_update(self):
        self.stale = True
        game.update(SHA)
        self.assertFalse(self.stale)
        self.assertEqual(self.events[-1], "publish")

    def test_administrator_changes_stop_a_manual_rollback_before_retagging(self):
        game.update(SHA)
        self.admin_changed = True
        with self.assertRaisesRegex(RuntimeError, "оператор"):
            game.rollback(game.BACKUPS / game.LAST.read_text())
        self.assertEqual(self.image, "after")
        self.assertEqual(self.tag, "after")
