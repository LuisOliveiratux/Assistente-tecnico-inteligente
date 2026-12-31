"""Usa esquemáticos fictícios, desenhados como os do Geosite. Não versionar PDFs reais da rede."""
import unittest

import pymupdf

from api.network.schematic_importer import _asset_key, parse_schematic_pdf

GRAY, WHITE, BLACK, PORT = (0.67, 0.67, 0.67), (1, 1, 1), (0, 0, 0), (0.31, 0.41, 0.44)
W = 14.9


class Drawing:
    def __init__(self, identifier, scale=1.0, coordinates=True):
        self.doc = pymupdf.open()
        self.page = self.doc.new_page(width=842, height=595)
        self.s = scale
        lines = [f"Identificação: {identifier}", "Endereço: Rua Exemplo, 10"]
        if coordinates:
            lines.append("Coordenadas: Lat. -12.100000, Long. -39.200000")
        for i, line in enumerate(lines):
            self.page.insert_text((24, 20 + 12 * i), line, fontsize=9)

    def text(self, x, y, value, size=5.0):
        size *= self.s
        width = pymupdf.get_text_length(value, fontsize=size)
        self.page.insert_text((x - width / 2, y + size * 0.3), value, fontsize=size)

    def cable(self, x, y, name, side, tubes=1):
        """side=1: fibras à direita do cabo. Devolve {fibra: ponto da ponta}."""
        s, ports = self.s, {}
        height = 97 * s
        self.page.draw_rect((x, y, x + W * s, y + height * tubes), color=None, fill=GRAY)
        # Rótulo vertical, como no Geosite.
        cx, cy = x + W * s / 2, y + height * tubes / 2
        length = pymupdf.get_text_length(name, fontsize=6 * s)
        self.page.insert_text((cx + 2 * s, cy + length / 2), name, fontsize=6 * s, rotate=90)
        for tube in range(tubes):
            top = y + tube * height
            tx = x + W * s if side == 1 else x - 12.4 * s
            self.page.draw_rect((tx, top, tx + 12.4 * s, top + height), color=BLACK, fill=WHITE, width=0.6 * s)
            self.text(tx + 6.2 * s, top + height / 2 - 1.0 * s, str(tube + 1))
            for n in range(1, 13):
                fy = top + (4.3 + 8.08 * (n - 1)) * s
                x0 = x + 36.7 * s if side == 1 else x - 31.1 * s
                self.page.draw_rect((x0, fy - 1.2 * s, x0 + 9.3 * s, fy + 1.2 * s), color=BLACK, fill=(1, 0, 0), width=0.2)
                self.text(x + (31 if side == 1 else -18) * s, fy - 1.9 * s, str(n), 4.5)
                ports[tube * 12 + n] = (x0 + 9.3 * s if side == 1 else x0, fy)
        return ports

    def splitter(self, x, y, name, outputs):
        s = self.s
        height = (7.6 * (outputs - 1) + 5) * s
        points = [(x, y + height / 2), (x + 33 * s, y), (x + 33 * s, y + height)]
        self.page.draw_polyline(points, color=BLACK, fill=(0.3, 0.5, 0.1), closePath=True)
        self.text(x + 16 * s, y + height + 8 * s, f"{name} (1:{outputs})")
        ports = {0: points[0], **{i + 1: (x + 33 * s, y + (2.5 + 7.6 * i) * s) for i in range(outputs)}}
        for point in ports.values():
            self.page.draw_circle(point, 1.9 * s, color=BLACK, fill=PORT)
        return ports

    def client(self, x, y, label):
        shape = self.page.new_shape()
        shape.draw_rect((x, y, x + 93 * self.s, y + 17 * self.s), radius=0.1)
        shape.finish(color=BLACK, fill=WHITE)
        shape.commit()
        self.text(x + 46.5 * self.s, y + 8.5 * self.s, label)
        return (x, y + 8.5 * self.s)

    def line(self, a, b):
        middle = (a[0] + b[0]) / 2
        self.page.draw_polyline([a, (middle, a[1]), (middle, b[1]), b], color=BLACK)

    def parse(self, **kwargs):
        return parse_schematic_pdf(self.doc.tobytes(), "teste.pdf", **kwargs)


def link_tuples(parsed):
    return [(i["incoming_cable"], i["incoming_fiber"], i["outgoing_cable"], i["outgoing_fiber"], i["via_splitter"])
            for i in parsed.fiber_links]


class SchematicTest(unittest.TestCase):
    def test_cto_with_splitter_clients_and_pass_through(self):
        for scale in (1.0, 0.6):
            with self.subTest(scale=scale):
                d = Drawing("CTO-ABC_R01_CT02", scale)
                a = d.cable(40, 200, "ABC_CT01/ABC_CT02", 1)
                b = d.cable(330, 200, "ABC_CT02/ABC_CT03", -1)
                sp = d.splitter(420, 80, "ABC_R01_CT02", 8)
                d.line(a[2], sp[0])
                d.line(a[3], b[3])
                d.line(a[7], b[9])
                d.line(sp[1], d.client(600, 80, "10001 - Cliente Um"))
                d.line(sp[4], d.client(600, 120, "10002 - Cliente Do..."))
                p = d.parse()
                self.assertEqual((p.kind, p.asset_key, p.city_code), ("cto", "ABC_R01_CT02", "ABC"))
                self.assertEqual((p.latitude, p.longitude, p.address), (-12.1, -39.2, "Rua Exemplo, 10"))
                self.assertEqual((p.splitters[0].ratio, p.splitters[0].input_fiber), ("1x8", 2))
                self.assertEqual(link_tuples(p), [
                    ("ABC_CT01/ABC_CT02", 3, "ABC_CT02/ABC_CT03", 3, None),
                    ("ABC_CT01/ABC_CT02", 7, "ABC_CT02/ABC_CT03", 9, None),
                ])
                self.assertEqual([(i["port"], i["customer_code"]) for i in p.ports], [(1, "10001"), (4, "10002")])
                self.assertEqual(p.warnings, [])

    def test_box_splitter_feeding_fibers_and_second_tube(self):
        d = Drawing("CEO-ABC_EM01")
        a = d.cable(40, 150, "ABC_AL01/ABC_EM01", 1, tubes=2)
        b = d.cable(500, 150, "ABC_EM01/ABC_R01_CD", -1)
        sp = d.splitter(250, 300, "SP1", 4)
        d.line(a[14], sp[0])
        d.line(sp[3], b[5])
        p = d.parse()
        self.assertEqual((p.kind, p.asset_key), ("box", "ABC_EM01"))
        self.assertEqual(link_tuples(p), [("ABC_AL01/ABC_EM01", 14, "ABC_EM01/ABC_R01_CD", 5, "splitter 1x4 porta 3")])
        self.assertTrue(any("mais de um tubo" in w for w in p.warnings))

    def test_loose_line_becomes_warning(self):
        d = Drawing("CTO-ABC_R01_CT02")
        a = d.cable(40, 200, "ABC_CT01/ABC_CT02", 1)
        d.line(a[1], (300, 300))
        p = d.parse()
        self.assertEqual(p.fiber_links, [])
        self.assertTrue(any("sem as duas pontas" in w for w in p.warnings))

    def test_hyphenated_names_do_not_collide(self):
        keys = {Drawing(f"CTO-ABC-R33-CT{n}").parse().asset_key for n in (13, 14)}
        self.assertEqual(keys, {"ABC_R33_CT13", "ABC_R33_CT14"})
        self.assertEqual(_asset_key("CEA-Nome Local", "box"), "Nome Local")


if __name__ == "__main__":
    unittest.main()
