import runpy
from pathlib import Path
import unittest


sites = runpy.run_path(str(Path(__file__).resolve().parents[1] / "deploy/caddy-site.py"))
migrate = sites["migrate_routes"]
game, crm = sites["legacy_routes"]()
sibling = b"praktika.example {\n\treverse_proxy praktika-app-1:3000\n}\n"


class DomainMigrationTest(unittest.TestCase):
    def test_move_preserves_other_sites_and_can_be_retried(self):
        original = sibling + game[3] + crm[3]
        prepared = migrate(original, {}, False)
        self.assertEqual(prepared, original + game[1] + crm[1])
        self.assertEqual(migrate(prepared, {}, False), prepared)
        redirected = migrate(prepared, {}, True)
        self.assertEqual(redirected, sibling + game[4] + crm[4] + game[1] + crm[1])
        self.assertIn(b"redir https://asgardmmo.online{uri} 308", redirected)
        self.assertIn(b"redir https://admin.asgardmmo.online{uri} 308", redirected)
        self.assertEqual(migrate(redirected, {}, False), redirected)
        self.assertEqual(migrate(redirected, {}, True), redirected)

    def test_does_not_take_over_custom_or_imported_routes(self):
        for host in (game[0], game[2], crm[0], crm[2]):
            with self.subTest(host=host), self.assertRaisesRegex(ValueError, host):
                migrate(sibling, {"match": [{"host": [host]}]}, False)
        with self.assertRaises(ValueError):
            migrate(sibling + game[3] * 2, {}, False)
        with self.assertRaises(ValueError):
            migrate(sibling + game[3], {}, True)

    def test_retired_installer_block_and_absent_crm_alias(self):
        original = sibling + sites["MARKER"] + sites["RETIRED_SITE"] + b"\n"
        redirected = migrate(migrate(original, {}, False), {}, True)
        self.assertEqual(redirected, sibling + game[4] + game[1] + crm[1])
