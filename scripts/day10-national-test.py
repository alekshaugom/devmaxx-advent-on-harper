import importlib.util,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('extents',Path(__file__).with_name('day10-national-extents.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class NetworkTests(unittest.TestCase):
    def test_unknown_bridge_requires_two_sided_evidence(self):
        nodes={'a':((0,0),(1,1)),'b':((1,1),(2,2)),'c':((2,2),(3,3))}
        self.assertEqual(m.orient_unknown(nodes,{'b'}),(True,1))
    def test_unknown_bridge_can_be_reversed(self):
        nodes={'a':((0,0),(1,1)),'b':((2,2),(1,1)),'c':((2,2),(3,3))}
        self.assertEqual(m.orient_unknown(nodes,{'b'}),(True,1))
        self.assertEqual(nodes['b'],((1,1),(2,2)))
    def test_one_sided_unknown_stays_unknown(self):
        self.assertEqual(m.orient_unknown({'a':((0,0),(1,1)),'b':((1,1),(2,2))},{'b'}),(False,0))
    def test_directed_path(self):
        nodes={1:((-105,39),(-104,39)),2:((-104,39),(-103,40))}
        self.assertEqual(m.graph_extent(nodes,{1:2}),(((-105,39),(-103,40)),'national_named_extent'))
    def test_unconnected_section_is_not_whole_river(self):
        nodes={1:((-105,39),(-104,39)),2:((-103,40),(-102,40))}
        self.assertIsNone(m.graph_extent(nodes,{})[0])
    def test_longest_upstream_branch_is_acceptable(self):
        nodes={1:((0,0),(1,1)),2:((0,1),(1,1)),3:((1,1),(2,2))}
        self.assertEqual(m.graph_extent(nodes,{1:3,2:3})[0],((0,0),(2,2)))
    def test_hidden_cycle_cannot_pass_one_head_one_outlet(self):
        nodes={1:((0,0),(1,1)),2:((2,2),(3,3)),3:((3,3),(2,2))}
        self.assertEqual(m.graph_extent(nodes,{2:3,3:2})[1],'disconnected_or_cyclic_network')
    def test_coincident_endpoints_rejected(self):
        self.assertIsNone(m.graph_extent({1:((0,0),(0,0))},{})[0])
    def test_multipart_gap_rejected(self):
        from shapely.geometry import MultiLineString
        self.assertIsNone(m.ends(MultiLineString([[(0,0),(1,1)],[(2,2),(3,3)]])))
    def test_multipart_contiguous_accepted(self):
        from shapely.geometry import MultiLineString
        self.assertEqual(m.ends(MultiLineString([[(0,0),(1,1)],[(1,1),(3,3)]])),((0.,0.),(3.,3.)))
if __name__=='__main__':unittest.main()
