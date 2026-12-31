"""Writes the data files of the discs in src/data/discs/. Every number's origin is in this file.

  python3 scripts/build_discs.py <folder with the shotshaper disc files>

The folder is shotshaper/discs of github.com/kegiljarhus/shotshaper, commit c99e7a5 (GPL-3.0).
The Destroyer's file and the Wraith's airflow table are written by hand; this script does not touch them.
"""
import json, re, sys
from pathlib import Path
import numpy as np

SRC, OUT = Path(sys.argv[1]), Path(__file__).parent.parent / "src/data/discs"
wraith = json.loads((OUT / "aero-wraith-cfd.json").read_text())

# --- weight distribution from the official sizes --------------------------------------------------------------


def inertia(diameter, rim_width, rim_depth, plate=1.8, edge=0.45):
    """Axial and transverse moment of inertia per mass, m2, from sizes in mm.

    Flight plate of 1.8 mm, rim that thins to 45 % at the nose and droops. Checked in check_inertia() on four
    shapes with a known answer.
    """
    R, Ri, hi = diameter / 2, diameter / 2 - rim_width, rim_depth + plate + 1.5
    r = np.linspace(0, R, 20001)[1:]
    out = (r - Ri) / rim_width
    top = np.where(r <= Ri, 0, -out * (1 - edge) * hi * 0.45)
    h = np.where(r <= Ri, plate, hi * (1 - (1 - edge) * out))
    dm, z = r * h, top - h / 2
    m, zc = dm.sum(), (dm * z).sum() / dm.sum()
    axial = (dm * r * r).sum() / m
    return axial * 1e-6, (axial / 2 + (dm * ((z - zc) ** 2 + h * h / 12)).sum() / m) * 1e-6


# PDGA approved disc listing: diameter, height, rim depth, rim width in mm, maximum weight in g, approval date
PDGA = {
    "Firebird": (211, 14, 12, 19, 175.1, "21 Mar 2000"),
    "Teebird": (212, 15, 11, 17, 176.0, "3 May 1999"),
    "Roadrunner": (211, 14, 12, 18, 175.1, "27 Aug 2005"),
    "Wraith": (211, 14, 12, 21, 175.1, "15 Aug 2005"),
    "Buzzz": (217, 19, 13, 12, 180.1, "30 Sep 2003"),
    "Roc": (217, 20, 13, 12, 180.1, "1 Jan 1987"),
    "Aviar": (212, 20, 15, 9, 176.0, "1 Jan 1984"),
}
FILES = {"Wraith": "dd2", "Firebird": "cd1", "Teebird": "fd2", "Roadrunner": "cd5"}


def yaml_numbers(name, key):
    """One list or number out of a shotshaper file. Those files hold old values behind a #."""
    text = re.sub(r"#.*", "", (SRC / f"{FILES[name]}.yaml").read_text())
    m = re.search(rf"^{key}\s*:\s*(\[[^\]]*\]|[-\d.eE+]+)", text, re.M)
    numbers = [float(x) for x in re.findall(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?", m[1])]
    return [round(x, 4) for x in numbers] if m[1][0] == "[" else numbers[0]


def check_inertia():
    worst = 0
    for name in FILES:
        d, _, depth, w, *_ = PDGA[name]
        got, known = inertia(d, w, depth), (yaml_numbers(name, "J_z"), yaml_numbers(name, "J_xy"))
        off = [100 * (g / k - 1) for g, k in zip(got, known)]
        worst = max(worst, *map(abs, off))
        print(f"weight distribution, {name}: {off[0]:+.1f} % axial, {off[1]:+.1f} % transverse")
    assert worst < 5, "the method for the weight distribution fails its test"


# --- airflow -------------------------------------------------------------------------------------------------

SHOT = ("shotshaper, github.com/kegiljarhus/shotshaper, commit c99e7a5, shotshaper/discs/{f}.yaml (GPL-3.0). "
        "Published with Giljarhus, Gooding, Njærheim 2022, Sports Engineering 25:26, doi "
        "10.1007/s12283-022-00390-5 (CC BY 4.0). ")
TUNNEL = ("Wind tunnel, 22 to 27 m/s. Lift, drag and moment at 0° with their slopes: Kamaruddin 2011, thesis, "
          "University of Manchester, table 5.6. ")
CURVES = ("Lift-to-drag and moment every degree from -5° to 15°: Kamaruddin, Potts, Crowther 2018, figures 5a and "
          "5b, read off the figure to about 0.002 (moment) and 0.03 (lift-to-drag). ")
EDGE = "Beyond -5° and 15° the Wraith's calculated curve, joined without a jump."


def computed(name):
    f = FILES[name]
    note = ""
    if name == "Teebird":
        note = "Below -10° and above 20° the file repeats the Firebird's values."
    t = {
        "alphaDeg": [int(x) for x in yaml_numbers(name, "alpha")], "CL": yaml_numbers(name, "Cl"),
        "CD": yaml_numbers(name, "Cd"), "CM": yaml_numbers(name, "Cm"),
    }
    on = [name, "Firebird"] if name == "Teebird" else [name]
    return t, "VER", on, (SHOT.format(f=f) + "Calculated for a shape modelled after the disc. " + note).strip()


# Kamaruddin 2011 table 5.6: CL0, CL per degree, CD0, CM0, CM per degree
LINE = {"Aviar": (.152, .044, .083, -.018, .002), "Roc": (.053, .043, .067, -.015, .003),
        "Buzzz": (.099, .041, .061, -.033, .004)}
# Kamaruddin 2018 figures 5a and 5b, -5 to 15 degrees
LD = {"Aviar": [-1.21, -.77, -.16, .45, 1.20, 1.78, 2.40, 2.98, 2.95, 2.98, 2.89, 3.03, 2.95, 2.89, 2.89, 2.86, 2.89,
                2.92, 2.83, 2.74, 2.74],
      "Roc": [-1.59, -1.21, -.92, -.34, .16, .77, 1.17, 1.87, 2.13, 2.48, 2.83, 3.09, 3.03, 3.24, 3.24, 3.18, 3.21,
              3.15, 3.18, 3.15, 3.09]}
CM = {"Aviar": [-.015, -.016, -.013, -.012, -.013, -.019, -.018, -.018, -.015, -.014, -.012, -.010, -.006, -.002, .002,
                .008, .010, .020, .023, .031, .038],
      "Roc": [-.030, -.024, -.024, -.020, -.018, -.016, -.014, -.014, -.013, -.012, -.009, -.005, -.006, -.001, .005,
              .011, .017, .024, .028, .034, .040]}
DEG = np.arange(-5, 16)


def tunnel_curves(name):
    cl0, a, cd0, cm0, b = LINE[name]
    cl = cl0 + a * DEG
    if name in LD:
        # drag = lift / (lift-to-drag). Near zero lift that division says nothing: there the published drag at 0°
        # counts, and straight lines in between. Below the last known angle drag grows as the Wraith's does.
        ld, known = np.array(LD[name]), np.abs(cl) >= 0.1
        assert abs(cl[5] / ld[5] - cd0) < 0.004, f"{name}: drag at 0° does not match the table"
        cd = np.where(known, cl / ld, cd0)
        known[5] = True
        cd = np.interp(DEG, DEG[known], cd[known])
        w = np.interp(DEG, wraith["alphaDeg"], wraith["CD"])
        first = np.argmax(known)
        cd[:first] += w[:first] - w[first]
        return cl, cd, np.array(CM[name])
    # Buzzz: own lines from the table; how they bend comes from the Roc, a midrange of the same size
    rcl, rcd, rcm = tunnel_curves("Roc")
    same_lift = (cl - LINE["Roc"][0]) / LINE["Roc"][1]
    drag = lambda deg: np.interp(deg, DEG, rcd)
    return cl, cd0 + drag(same_lift) - drag(same_lift[5]), cm0 + b * DEG + rcm - (LINE["Roc"][3] + LINE["Roc"][4] * DEG)


def tunnel(name):
    deg = np.array(sorted(set(DEG) | {x for x in wraith["alphaDeg"] if x < -5 or x > 15}), float)
    t = {"alphaDeg": [int(x) for x in deg]}
    for key, inner in zip(("CL", "CD", "CM"), tunnel_curves(name)):
        w = np.interp(deg, wraith["alphaDeg"], wraith[key])
        diff = np.interp(deg, [-90, *DEG, 90], [0, *(inner - np.interp(DEG, wraith["alphaDeg"], wraith[key])), 0])
        t[key] = [round(float(x), 4) for x in w + diff]
    if name in LD:
        return t, "VER", [name, "Wraith"], TUNNEL + CURVES + EDGE
    bend = "How the curves bend: from the Roc, a midrange of the same size, in the same tunnel. "
    return t, "INF", [name, "Roc", "Wraith"], TUNNEL + bend + EDGE


# --- the disc files ------------------------------------------------------------------------------------------

TYPE = {"Wraith": "distance", "Firebird": "fairway", "Teebird": "fairway", "Roadrunner": "fairway",
        "Buzzz": "midrange", "Roc": "midrange", "Aviar": "putter"}
FLIGHT = {"Wraith": (11, 5, -1, 3), "Firebird": (9, 3, 0, 4), "Teebird": (7, 5, 0, 2), "Roadrunner": (9, 5, -4, 1), "Buzzz": (5, 4, -1, 1),
          "Roc": (4, 4, 0, 3), "Aviar": (2, 3, 0, 1)}
MAKER = {"Buzzz": "Discraft"}
# Level of turn and fade. One correction for all, 0.0125, and as little away from it as the known behaviour asks
# for: see docs/DISCS.md and scripts/discs.ts. Teebird, Roadrunner and Buzzz pass at no level within 0.005 of it.
SHIFT = {"Wraith": 0.0125, "Roc": 0.0125, "Aviar": 0.0125, "Firebird": 0.01, "Teebird": 0.0125, "Roadrunner": 0.0125,
         "Buzzz": 0.0125}


def write(path, data):
    text = json.dumps(data, indent=2, ensure_ascii=False)
    text = re.sub(r"\[\s+([^\[\]{}]*?)\s+\]", lambda m: "[" + re.sub(r"\s*\n\s*", " ", m[1]) + "]", text)
    path.write_text(text + "\n")


def disc(name):
    d, h, depth, w, grams, date = PDGA[name]
    calc = name in FILES
    t, tag, on, text = computed(name) if calc else tunnel(name)
    id_, how = name.lower(), "cfd" if calc else "tunnel"
    maker = MAKER.get(name, "Innova")
    ref = "Area pi d^2/4 and length d. Nose-up moment is positive."
    what = "computed (CFD)" if calc else "wind tunnel"
    if name != "Wraith":
        write(OUT / f"aero-{id_}-{how}.json",
          {"id": f"{id_}-{how}", "name": f"{maker} {name}, {what} coefficients", **t, "reference": ref,
           "source": {"tag": tag, "on": on, "text": text}})
    listing = f"PDGA approved disc listing, {name}, approved {date}: "
    J = (yaml_numbers(name, "J_z"), yaml_numbers(name, "J_xy")) if calc else [round(x, 6) for x in inertia(d, w, depth)]
    lift = 1.13 if calc else 1
    level = SHIFT[name]
    src = lambda tag, on, text: {"tag": tag, "on": on, "text": text}
    base = json.loads((OUT / "destroyer.json").read_text())
    write(OUT / f"{id_}.json", {
        "id": id_, "name": f"{maker} {name}", "kind": "estimated", "type": TYPE[name],
        "note": ("Lift, drag and turn calculated for this disc" if calc else
                 "Lift, drag and turn measured in a wind tunnel" if name in LD else
                 "Lift and turn measured in a wind tunnel, partly filled in from the Roc")
                + ". How early it turns and fades is set on known behaviour.",
        "flightNumbers": FLIGHT[name], "massKg": 0.18 if grams > 180 else 0.175,
        "diameterM": d / 1000, "heightM": h / 1000, "rimWidthM": w / 1000, "rimDepthM": depth / 1000,
        "inertiaPerMass": {"axial": J[0], "transverse": J[1]}, "aero": f"{id_}-{how}",
        "adjust": {"cmShift": level, "cdScale": 1, "clScale": lift},
        "pitchDamping": base["pitchDamping"], "spinDecay": base["spinDecay"], "spinRoll": 0,
        "sources": {
            "flightNumbers": src("VER", [name], f"{maker}'s numbers; the averages of the reviews on Infinite Discs agree to 0.5"),
            "massKg": src("VER", [name], listing + f"maximum {grams} g"),
            "diameterM": src("VER", [name], listing + f"{d / 10} cm"),
            "heightM": src("VER", [name], listing + f"{h / 10} cm"),
            "rimWidthM": src("VER", [name], listing + f"rim thickness {w / 10} cm"),
            "rimDepthM": src("VER", [name], listing + f"rim depth {depth / 10} cm"),
            "inertiaPerMass": src("VER", [name], SHOT.format(f=FILES[name]) + "From the same shape") if calc else
            src("INF", [name], "Calculated from the PDGA sizes (scripts/build_discs.py). The method is at most 3.3 % off on four drivers with a known answer"),
            "aero": src(tag, on, text),
            "adjust": src("INF", ["Wraith", name] if calc else [name],
                          ("Lift: 1.13 as fitted on three measured Wraith throws, same calculation method. " if calc else
                           "Lift as measured. ") + "Moment shift: set on known behaviour, see docs/DISCS.md"),
            "pitchDamping": base["sources"]["pitchDamping"], "spinDecay": base["sources"]["spinDecay"],
            "spinRoll": base["sources"]["spinRoll"],
        }})


check_inertia()
for n in FLIGHT:
    disc(n)
print("written:", ", ".join(FLIGHT))
