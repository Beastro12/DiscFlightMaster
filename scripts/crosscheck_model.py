"""Independent cross-check of the TypeScript engine (NumPy, written separately).

Usage: python scripts/crosscheck_model.py           -> writes tests/fixtures/crosscheck.json
       python scripts/crosscheck_model.py --check   -> flies the stored throws again and compares, also in CI
Different route to the same physics: vector algebra with cross products, np.interp tables, 0.5 ms steps.
"""
import json
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / "src/data/discs"


def unit(a):
    return a / np.linalg.norm(a)


def fly(disc, aero, c, dt=5e-4):
    dia, m = disc["diameterM"], disc["massKg"]
    area = np.pi * dia**2 / 4
    it, iz = m * disc["inertiaPerMass"]["transverse"], m * disc["inertiaPerMass"]["axial"]
    p = 101325 * (1 - 2.25577e-5 * c["elevationM"]) ** 5.25588
    rho = p / (287.05 * (c["temperatureC"] + 273.15))
    w0 = np.radians(c["windFromDeg"])
    wind = c["windMs"] * np.array([-np.cos(w0), np.sin(w0), 0.0])
    la, no, hy = (np.radians(c[k]) for k in ("launchDeg", "noseDeg", "hyzerDeg"))
    side = 1 if (c["throwType"] == "backhand") == (c["hand"] == "right") else -1
    r = np.array([0, 0, c["heightM"]], float)
    v = c["speedMs"] * np.array([np.cos(la), 0, np.sin(la)])
    up = np.array([-np.sin(la + no), 0, np.cos(la + no)])
    lean = lambda a: up * np.cos(a) + side * np.array([0, 1.0, 0]) * np.sin(a)
    # A wobble is a disc that does not spin about the axis its angular momentum L points along. L lies on the axis that
    # was asked for, the disc leans the wobble further. The part of L across the disc is what turns it.
    wob, spin0 = np.radians(c["wobbleDeg"]), -side * c["spinRpm"] * 2 * np.pi / 60
    n = lean(hy + wob)
    momentum = lean(hy) * iz * spin0 / np.cos(wob)
    s = np.concatenate([r, v, n, (momentum - iz * spin0 * n) / it, [spin0]])

    def rhs(s):
        v, n, w, o = s[3:6], s[6:9], s[9:12], s[12]
        u = v - wind
        speed = np.linalg.norm(u)
        uh = u / speed
        sn = np.clip(uh @ n, -1, 1)
        a = -np.degrees(np.arcsin(sn))
        cl = np.interp(a, aero["alphaDeg"], aero["CL"]) * disc["adjust"]["clScale"]
        cd = np.interp(a, aero["alphaDeg"], aero["CD"]) * disc["adjust"]["cdScale"]
        cm = np.interp(a, aero["alphaDeg"], aero["CM"]) + disc["adjust"]["cmShift"]
        q = 0.5 * rho * speed**2 * area
        force = q * (cl * unit(n - sn * uh) - cd * uh)
        torque = q * dia * (cm * np.cross(unit(uh - sn * n), n) + disc["pitchDamping"] * w * dia / (2 * speed))
        dn = np.cross(w, n)
        return np.concatenate([v, force / m - [0, 0, 9.81], dn, (torque - iz * o * dn) / it,
                               [q * dia * disc["spinDecay"] * o / iz]])

    t, apex, lo = 0.0, s[2], 0.0
    while True:
        k1 = rhs(s); k2 = rhs(s + dt / 2 * k1); k3 = rhs(s + dt / 2 * k2); k4 = rhs(s + dt * k3)
        nxt = s + dt / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
        nxt[6:9] = unit(nxt[6:9])
        gap = lambda q: q[2] - dia / 2 * np.sqrt(max(0, 1 - q[8] ** 2)) - disc["heightM"] / 2 * abs(q[8])
        if gap(nxt) <= 0:
            f = gap(s) / (gap(s) - gap(nxt))
            end = s + f * (nxt - s)
            return dict(x=end[0], y=end[1], airTimeS=t + f * dt, apexM=apex, maxRightM=max(0, -lo), spin=end[12])
        s, t = nxt, t + dt
        apex, lo = max(apex, s[2]), min(lo, s[1])


FIXTURE = ROOT / "tests/fixtures/crosscheck.json"


def discs_now():
    """The two discs with the settings in force, which stand in a file of their own."""
    settings = json.loads((D / "settings.json").read_text())["discs"]
    return {k: json.loads((D / f"{k}.json").read_text()) | {"adjust": settings[k]["adjust"]} for k in ("destroyer", "wraith")}


def make(discs, aero):
    rng = np.random.default_rng(7)
    out = []
    for i in range(20):
        c = dict(speedMs=round(rng.uniform(14, 30), 2), spinRpm=round(rng.uniform(600, 1500)),
                 launchDeg=round(rng.uniform(0, 15), 1), noseDeg=round(rng.uniform(-4, 6), 1),
                 hyzerDeg=round(rng.uniform(-15, 25), 1), wobbleDeg=0 if i < 14 else 2 * (i - 13),
                 throwType=str(rng.choice(["backhand", "forehand"])), hand=str(rng.choice(["right", "left"])),
                 heightM=round(rng.uniform(0.7, 1.6), 2), windMs=round(rng.uniform(0, 7), 1),
                 windFromDeg=round(rng.uniform(0, 360)), elevationM=round(rng.uniform(0, 2000)),
                 temperatureC=round(rng.uniform(-5, 35)))
        name = "destroyer" if i % 2 == 0 else "wraith"
        # the adjustment in force when the fixture was made is stored, so later recalibration does not break it
        out.append(dict(disc=name, adjust=discs[name]["adjust"], case=c,
                        expect={k: round(float(x), 5) for k, x in fly(discs[name], aero, c).items()}))
    return out


def check(discs, aero):
    """The stored flights again, so that this script cannot break without anyone noticing."""
    for i, one in enumerate(json.loads(FIXTURE.read_text())):
        for k, x in fly(discs[one["disc"]] | {"adjust": one["adjust"]}, aero, one["case"]).items():
            assert abs(x - one["expect"][k]) < 1e-3, f"case {i}, {k}: {x} instead of {one['expect'][k]}"
    print(f"{i + 1} flights as stored")


if __name__ == "__main__":
    aero_table = json.loads((D / "aero-wraith-cfd.json").read_text())
    if "--check" in sys.argv:
        check(discs_now(), aero_table)
    else:
        FIXTURE.write_text(json.dumps(make(discs_now(), aero_table), indent=1) + "\n")
