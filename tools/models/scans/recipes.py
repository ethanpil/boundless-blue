# What each scan becomes (bake.py). Ids are the files' names; angles in degrees.
import math
def ring(k, n, r, s, lean, yaw0=0, y=0, js=0.12, jl=8, spin=137):
    """n copies of part k round a circle, leaning out, no two alike"""
    return [(k, r * math.cos(math.radians(yaw0 + 360 * i / n)), y, -r * math.sin(math.radians(yaw0 + 360 * i / n)), s * (1 + js * math.sin(i * 2.4 + n)), lean + jl * math.cos(i * 3.1 + n), yaw0 + 360 * i / n, spin * i) for i in range(n)]
one = lambda i, **k: dict(parts=[dict(id=i, **k)])
R = {
    # ---- reef
    'stag': dict(tris=[2800, 1100, 560, 110], parts=[dict(id=24, rot=[('z', -100)])], place=ring(0, 7, .16, 1, 48) + ring(0, 5, .08, 1.05, 22, 30) + [(0, 0, 0, 0, 1.1, 4, 0, 60)]),
    'antler': dict(parts=[dict(id=69)], place=ring(0, 6, .2, .85, 40) + ring(0, 3, .08, 1, 14, 40)),
    'digit': dict(parts=[dict(id=53)], place=ring(0, 8, .22, .8, 42) + ring(0, 5, .1, .95, 18, 20) + [(0, 0, 0, 0, 1, 3, 0, 0)]),
    'cory': one(6, cut=[('z', '-', .3)], rot=[('x', -90)]),
    'poci': one(52),
    'finger': one(46, rot=[('z', -75)]),
    'knobs': dict(parts=[dict(id=73)], place=[(0, 0, 0, 0, 1, 0, 0, 0), (0, .3, 0, .25, .8, 14, 320, 130), (0, -.32, 0, .1, .75, 12, 190, 250)]),
    'cactus': one(44, rot=[('x', -90)]),
    'cactus2': one(111, rot=[('x', -90)]),
    'column': one(60),
    'turb': one(67),
    'plate': dict(fat=.012, parts=[dict(id=11, rot=[('x', 90)])], place=ring(0, 3, .34, .8, -14, 0, .16) + ring(0, 3, .22, .62, -22, 55, .34)),
    'ruffle': dict(fat=.012, tris=[2800, 1100, 560, 110], parts=[dict(id=23)], place=[(0, 0, 0, 0, 1, 0, 0, 0), (0, .05, 0, .16, .9, 10, 270, 140), (0, 0, 0, -.16, .85, 10, 90, 220)]),
    'brain': dict(parts=[dict(id=7, rot=[('x', 180)])], place=[(0, 0, 0, .2, 1, 0, 0, 0), (0, .04, 0, -.2, .94, 0, 180, 0)]),
    'dome': one(2, cut=[('y', '-', .3)]),
    'lumps': one(37, cut=[('y', '-', .32)]),
    'honey': dict(parts=[dict(id=47)], place=[(0, 0, 0, -.17, 1, 0, 0, 0), (0, .05, 0, .17, .95, 0, 180, 0)]),
    'pillar': dict(parts=[dict(id=57, cut=[('y', '-', .24)])], place=[(0, 0, 0, 0, 1, 0, 0, 0), (0, .3, 0, .18, .8, 6, 330, 70), (0, -.26, 0, .24, .68, 8, 215, 160), (0, .05, 0, -.32, .62, 8, 90, 20)]),
    'fungia': one(45),
    # ---- cold and dark water
    'madre': dict(tris=[2800, 1100, 560, 110], parts=[dict(id=109, rot=[('x', 180)])], place=[(0, 0, 0, 0, 1, 0, 0, 0), (0, 0, 0, 0, .9, 12, 60, 60), (0, 0, 0, 0, .95, 12, 200, 120)]),
    'enallo': dict(tris=[2800, 1100, 560, 110], parts=[dict(id=115)], place=ring(0, 5, .06, .9, 24) + [(0, 0, 0, 0, 1, 0, 0, 40)]),
    'cup': dict(fat=.008, parts=[dict(id=108, rot=[('x', 180)])], place=[(0, 0, 0, 0, 1, 0, 0, 0), (0, .5, 0, .1, .8, 24, 350, 90), (0, -.42, 0, .3, .7, 26, 215, 30), (0, .06, 0, -.5, .75, 24, 85, 200)]),
    'tuba': one(27),
}
R['table'] = dict(parts=[dict(id=6, cut=[('z', '-', .42)], rot=[('x', -90)], scale=[1, .55, 1])], stalk=(.1, .34, .42),
                  place=[(0, .5 * math.cos(math.radians(a)), .3 - .02 * (i % 3), -.5 * math.sin(math.radians(a)), .72 + .06 * (i % 2), -5, a, 70 * i) for i, a in enumerate(range(0, 360, 60))] + [(0, 0, .32, 0, .8, 0, 0, 0)])
