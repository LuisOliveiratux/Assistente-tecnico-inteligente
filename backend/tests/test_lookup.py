import re
import unittest

from api.network.lookup import name_filter, parse_references, search_key


class SearchKeyTest(unittest.TestCase):
    def test_ignores_prefix_case_and_separators(self):
        for text in ("FSA_R10_CT01", "CTO-FSA_R10_CT01", "fsa r10 ct01", "FSA-R10-CT01"):
            self.assertEqual(search_key(text), "FSAR10CT01")

    def test_only_prefix_does_not_filter(self):
        self.assertEqual(name_filter("c.name", "CTO"), ("TRUE", []))


class ParseReferencesTest(unittest.TestCase):
    def matches(self, question: str, name: str) -> bool:
        return any(re.search(pattern, name) for _, pattern in parse_references(question))

    def test_ways_of_naming_the_same_cto(self):
        for question in (
            "Onde fica a CTO-FSA_R10_CT01?",
            "onde fica a cto fsa_r10_ct01",
            "Localização da CTO 1 do ramal 10",
            "cto 01 r10",
            "ramal 10 cto 1",
            "Fusões da CTO FSA R10 CT01",
        ):
            with self.subTest(question):
                self.assertTrue(self.matches(question, "FSA_R10_CT01"))
                self.assertFalse(self.matches(question, "FSA_R101_CT01"))
                self.assertFalse(self.matches(question, "FSA_R10_CT11"))

    def test_ramal_matches_all_its_elements(self):
        self.assertTrue(self.matches("o ramal 10 do Centro", "FSA_R10_CT05"))
        self.assertTrue(self.matches("o ramal 10 do Centro", "FSA_R10_CD/PLC 1X8"))
        self.assertFalse(self.matches("o ramal 10 do Centro", "FSA_R100_CT05"))

    def test_ramal_suffix(self):
        self.assertTrue(self.matches("CTO 2 do ramal 23B", "FSA_R23B_CT02"))
        self.assertTrue(self.matches("CTO 2 do ramal 23B", "FSA_R23_B_CT02"))
        self.assertFalse(self.matches("CTO 2 do ramal 23B", "FSA_R23_CT02"))

    def test_box(self):
        self.assertTrue(self.matches("fusões da caixa EM54", "FSA_EM54"))
        self.assertTrue(self.matches("fusões da caixa EM 54", "FSA_EM54"))
        self.assertFalse(self.matches("fusões da caixa EM54", "FSA_EM541"))

    def test_questions_without_elements(self):
        for question in ("Passo a passo de uma fusão", "ONU com LED LOS vermelho", "conector SC-APC ou G.652-D em 28-12-2026"):
            self.assertEqual(parse_references(question), [])


if __name__ == "__main__":
    unittest.main()
