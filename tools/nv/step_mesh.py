"""Запасное чтение STEP для tools/nv/build_3d_view.js: файлы, где корпус сохранён поверхностями (SHELL_BASED_SURFACE_MODEL),
   occt-import-js не сеткует. Нужен OCP (pip install cadquery-ocp). python3 step_mesh.py файл.stp сетка.json
   Цвета не переносятся (корпус серый). Пишет JSON в формате результата occt-import-js: {meshes: [{attributes: {position: {array}}, index: {array}, color}]}. """
import sys, json
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.IFSelect import IFSelect_RetDone

rd = STEPControl_Reader()
if rd.ReadFile(sys.argv[1]) != IFSelect_RetDone: sys.exit('не прочитан')
rd.TransferRoots(); comp = rd.OneShape()
box = Bnd_Box(); BRepBndLib.Add_s(comp, box); a, b = box.CornerMin(), box.CornerMax(); x0, y0, z0, x1, y1, z1 = a.X(), a.Y(), a.Z(), b.X(), b.Y(), b.Z()
diag = ((x1 - x0) ** 2 + (y1 - y0) ** 2 + (z1 - z0) ** 2) ** .5
BRepMesh_IncrementalMesh(comp, diag * 0.003, False, 0.5, True)
groups = {}
exp = TopExp_Explorer(comp, TopAbs_FACE)
while exp.More():
    f = TopoDS.Face(exp.Current()); exp.Next()
    loc = TopLoc_Location(); tri = BRep_Tool.Triangulation_s(f, loc)
    if tri is None: continue
    col = None   # цвета в таких файлах не читаются — корпус серый
    g = groups.setdefault(col, {'p': [], 'i': []}); base = len(g['p']) // 3; tr = loc.Transformation()
    for k in range(1, tri.NbNodes() + 1):
        p = tri.Node(k).Transformed(tr); g['p'] += [p.X(), p.Y(), p.Z()]
    rev = f.Orientation() == TopAbs_REVERSED
    for k in range(1, tri.NbTriangles() + 1):
        a, b, cc = tri.Triangle(k).Get()
        g['i'] += [base + a - 1, base + cc - 1, base + b - 1] if rev else [base + a - 1, base + b - 1, base + cc - 1]
out = {'meshes': [{'attributes': {'position': {'array': g['p']}}, 'index': {'array': g['i']}, 'color': list(col) if col else None} for col, g in groups.items()]}
json.dump(out, open(sys.argv[2], 'w')); print(sum(len(g['i']) for g in groups.values()) // 3, 'треуг.')
