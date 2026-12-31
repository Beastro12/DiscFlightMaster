"""Air damping of a wobbling disc, calculated with an unsteady vortex-ring lattice.

A thin circular wing in a stream rocks about its centre with frequency w. Solved in the frequency domain with the
full oscillating wake. Lengths in radii, speed 1, density 1, so k = w a / V.

  python scripts/wobble_damping.py [strips chordwise] [strips spanwise]

Prints, per k, the damping coefficient as the engine defines it: moment / (q A d) per (rate * d / 2V).
"""
import sys

import numpy as np

NC = int(sys.argv[1]) if len(sys.argv) > 1 else 14
NS = int(sys.argv[2]) if len(sys.argv) > 2 else 28


def segment(p, a, b):
    """Upward velocity at points p (all in the z=0 plane) from unit vortex segments a -> b."""
    r1, r2, r0 = p - a, p - b, b - a
    cz = r1[..., 0] * r2[..., 1] - r1[..., 1] * r2[..., 0]
    n1, n2 = np.linalg.norm(r1, axis=-1), np.linalg.norm(r2, axis=-1)
    dot = (r0 * (r1 / np.maximum(n1, 1e-12)[..., None] - r2 / np.maximum(n2, 1e-12)[..., None])).sum(-1)
    return np.where(np.abs(cz) > 1e-10, dot / np.where(np.abs(cz) > 1e-10, cz, 1) / (4 * np.pi), 0)


def ring(p, q):
    """q: corners [front-left, front-right, back-right, back-left], each (m,2). Returns (len(p), m)."""
    P = p[:, None, :]
    return sum(segment(P, q[i][None], q[(i + 1) % 4][None]) for i in range(4))


def solve(ks):
    # equal steps in angle across the span: fine where the chord shrinks
    th = np.linspace(0, np.pi, NS + 1)
    y = -np.cos(th) * (1 - 1e-9)
    c = np.sqrt(np.maximum(1 - y * y, 1e-8))
    xi = np.linspace(0, 1, NC + 1)
    edge = lambda j, f: np.stack([-c[j] + 2 * c[j] * f, y[j] + 0 * f], -1)
    I, J = np.meshgrid(np.arange(NC), np.arange(NS), indexing="ij")
    I, J = I.ravel(), J.ravel()
    lead, back = xi[I] + 0.25 / NC, xi[I] + 1.25 / NC
    q = [edge(J, lead), edge(J + 1, lead), edge(J + 1, back), edge(J, back)]
    col = 0.5 * (edge(J, xi[I] + 0.75 / NC) + edge(J + 1, xi[I] + 0.75 / NC))
    A = ring(col, q)
    last = np.where(I == NC - 1)[0]
    te = [q[3][last], q[2][last]]
    area = (y[J + 1] - y[J]) * (c[J] + c[J + 1]) / NC
    dx = (c[J] + c[J + 1]) / NC
    bound = 0.5 * (q[0] + q[1])  # where the pressure of the bound vortex acts
    mid = 0.5 * (edge(J, xi[I] + 0.5 / NC) + edge(J + 1, xi[I] + 0.5 / NC))

    # wake strips: short near the wing, longer far away
    step = [0.06] * 60 + list(0.06 * 1.06 ** np.arange(1, 62))
    s = np.concatenate([[0], np.cumsum(step)])
    ex = np.array([1.0, 0.0])
    W = [ring(col, [te[0] + ex * a, te[1] + ex * a, te[1] + ex * b, te[0] + ex * b]) for a, b in zip(s, s[1:])]
    out = []
    for k in ks:
        M = A.astype(complex).copy()
        for w, a, b in zip(W, s, s[1:]):
            m = 0.5 * (a + b)
            ph = np.exp(-1j * k * m) * np.sinc(k * (b - a) / 2 / np.pi)
            M[:, last] += w * ph
        x, yy = col[:, 0], col[:, 1]
        # nose up by theta: z = -x theta. Rolled by phi: z = y phi. Flow must follow the surface.
        rhs = np.stack([-1 - 1j * k * x, 1j * k * yy], -1)
        g = np.linalg.solve(M, rhs)
        gb = g.copy()
        gb[I > 0] -= g[I * NS + J - NS][I > 0]
        # ring sense gives pressure sign: check on steady lift (positive for nose up)
        steady = gb * (y[J + 1] - y[J])[:, None]
        unsteady = 1j * k * g * area[:, None]
        sign = np.sign((steady[:, 0].real).sum()) if k < 1e-3 else out[0]["sign"]
        fs, fu = sign * steady, sign * unsteady
        L = (fs + fu).sum(0)
        pitch = -(fs * bound[:, :1] + fu * mid[:, :1]).sum(0)[0]
        roll = ((fs + fu) * mid[:, 1:]).sum(0)[1]
        # force per q A: q = 1/2, A = pi. Moment per q A d, d = 2.
        r = dict(k=k, sign=sign, CLa=L[0] / (np.pi / 2), CMa=pitch / np.pi)
        if k > 1e-3:
            r.update(Cmq=(pitch / np.pi).imag / k, Clp=(roll / np.pi).imag / k)
        out.append(r)
    return out


if __name__ == "__main__":
    res = solve([1e-6, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 0.9, 1.2, 1.6, 2.0, 3.0])
    print(f"{NC}x{NS}: steady lift slope {res[0]['CLa'].real:.4f} per rad (exact lifting-surface value 1.790), moment slope {res[0]['CMa'].real:.4f}")
    print("k     pitch   roll    mean (used for a wobble)")
    for r in res[1:]:
        print(f"{r['k']:<5} {r['Cmq']:.4f} {r['Clp']:.4f} {(r['Cmq'] + r['Clp']) / 2:.4f}")
