"""
Derived results for the teaching tool (called by export_web_data.py):

entropy()   : S(T) from the measured energy curve, by thermodynamic integration
              dS = dE / T  (per site, k_B = 1).  Integrating dE/T rather than C/T keeps the
              latent-heat jump of a first-order transition (a jump in E between two
              temperatures is invisible in C = N Var(e)/T^2 sampled at those temperatures).
              Built-in check: S(T -> infinity) must equal the ideal mixing entropy
              -[x ln x + (1-x) ln(1-x)]  (ln 2 for x = 1/2).

landscape() : F(psi) = -T ln P(psi) from landscape.py runs, with the ergodicity check
              (ordered-start and random-start replicas must give the same P(psi)).

snapshots() : the film-strip frames from snapshots.py.
"""
import json
import os
import numpy as np

Z = {"square": 4, "triangular": 6, "sc": 6, "bcc": 8, "fcc": 12}


def _load(tag):
    p = f"data/{tag}.npz"
    return np.load(p) if os.path.exists(p) else None


def entropy_curve(tag):
    d = _load(tag)
    if d is None:
        return None
    T = d["T"].astype(float)
    e = d["E"].reshape(len(T), -1).mean(1)
    kind, x = str(d["kind"]), float(d["xA"])
    order = np.argsort(T); T, e = T[order], e[order]
    z = Z[kind]
    e0 = e.min()                                   # ~ ground state, reached at the lowest T
    e_inf = 0.5 * z * (2 * x - 1) ** 2             # random alloy: <sigma_i sigma_j> = (2x-1)^2
    s_mix = -(x * np.log(x) + (1 - x) * np.log(1 - x))
    # below the lowest T: activated defects, S ~ (e - e0)/T  (tiny)
    S = [max(e[0] - e0, 0) / T[0]]
    for k in range(len(T) - 1):
        slope = (e[k + 1] - e[k]) / (T[k + 1] - T[k])
        S.append(S[-1] + slope * np.log(T[k + 1] / T[k]))
    S = np.array(S)
    # above the highest T: high-temperature series e = e_inf - A/T - B/T^2, fitted to the last points
    n = 6
    X = np.c_[1 / T[-n:], 1 / T[-n:] ** 2]
    A, B = np.linalg.lstsq(X, e_inf - e[-n:], rcond=None)[0]
    Tm = T[-1]
    tail = A / (2 * Tm ** 2) + 2 * B / (3 * Tm ** 3)
    S_inf = S[-1] + tail
    # biggest single-step entropy rise (the latent-heat step for a first-order transition)
    dS = np.diff(S); k = int(np.argmax(dS))
    return {"T": T.round(4).tolist(), "S": S.round(5).tolist(), "e": e.round(5).tolist(),
            "S_inf": round(float(S_inf), 4), "S_mix": round(float(s_mix), 4), "tail": round(float(tail), 4),
            "max_step": {"T1": float(T[k]), "T2": float(T[k + 1]), "dS": round(float(dS[k]), 4),
                         "de": round(float(e[k + 1] - e[k]), 4)},
            "lattice": kind, "x": x, "L": int(d["L"])}


def entropy():
    out = {}
    for key, tag in (("bcc", "wide_bcc_L12"), ("fcc", "wide_fcc_L12_heat")):
        r = entropy_curve(tag)
        if r:
            out[key] = r
            print(f"  entropy {key}: S(inf) = {r['S_inf']:.4f}  vs mixing entropy {r['S_mix']:.4f}"
                  f"  ({100 * (r['S_inf'] / r['S_mix'] - 1):+.2f}%), tail {r['tail']:.4f};"
                  f" largest step dS={r['max_step']['dS']} at T={r['max_step']['T1']}-{r['max_step']['T2']}")
    return out or None


def find_wells(P, min_weight=0.03, min_barrier=0.5):
    """Wells of F = -T ln P, from the histogram P (normalised).
    A well = a local maximum of P (window +-2 bins) whose basin (between the neighbouring
    minima of P) holds >= min_weight of the samples. Two neighbouring wells separated by a
    barrier < min_barrier k_B T are merged. Returns [(index, weight)], [barrier in kT]."""
    n = len(P)
    peaks = [i for i in range(n) if P[i] > 0 and all(P[i] >= P[j] for j in range(max(0, i - 2), min(n, i + 3)))]
    def basin(a, b):  # weight between peak a and peak b, split at the lowest point
        return a + int(np.argmin(P[a:b + 1]))
    changed = True
    while changed and len(peaks) > 1:
        changed = False
        cuts = [basin(peaks[k], peaks[k + 1]) for k in range(len(peaks) - 1)]
        bounds = [0] + [c + 1 for c in cuts] + [n]
        w = [P[bounds[k]:bounds[k + 1]].sum() for k in range(len(peaks))]
        bar = [np.log(min(P[peaks[k]], P[peaks[k + 1]]) / max(P[cuts[k]], 1e-300)) for k in range(len(cuts))]
        k = int(np.argmin(w))
        if w[k] < min_weight:
            peaks.pop(k); changed = True; continue
        k = int(np.argmin(bar))
        if bar[k] < min_barrier:
            peaks.pop(k if P[peaks[k]] < P[peaks[k + 1]] else k + 1); changed = True
    cuts = [basin(peaks[k], peaks[k + 1]) for k in range(len(peaks) - 1)]
    bounds = [0] + [c + 1 for c in cuts] + [n]
    w = [float(P[bounds[k]:bounds[k + 1]].sum()) for k in range(len(peaks))]
    bar = [float(np.log(min(P[peaks[k]], P[peaks[k + 1]]) / max(P[cuts[k]], 1e-300))) for k in range(len(cuts))]
    return list(zip(peaks, w)), bar


def landscape(bins=40):
    out = {}
    for key, tag in (("bcc", "land_bcc_L12"), ("fcc", "land_fcc_L8")):
        d = _load(tag)
        if d is None:
            continue
        T = d["T"].astype(float)
        edges = np.linspace(0, 1, bins + 1)
        mid = 0.5 * (edges[1:] + edges[:-1])
        rows = []
        for i, t in enumerate(T):
            po, pr = d["PSI_ord"][i].ravel(), d["PSI_rnd"][i].ravel()
            ho = np.histogram(po, edges)[0].astype(float)
            hr = np.histogram(pr, edges)[0].astype(float)
            h = ho + hr
            P = h / h.sum()
            with np.errstate(divide="ignore"):
                F = -t * np.log(P)
            F -= np.nanmin(F[np.isfinite(F)])
            # ergodicity: fraction of samples in the ordered basin, per starting group
            cut = 0.5 * (mid[np.argmax(np.where(mid < 0.35, h, -1))] + mid[np.argmax(np.where(mid >= 0.35, h, -1))]) \
                if d["lattice"] == "fcc" else 0.5
            fo, fr = float((po > cut).mean()), float((pr > cut).mean())
            # replicas that crossed the barrier during the measurement
            series = np.concatenate([d["PSI_ord"][i], d["PSI_rnd"][i]])
            crossed = float(np.mean((series.max(1) > cut) & (series.min(1) < cut)))
            # per-group histograms differ by more than noise? (total-variation distance)
            tv = 0.5 * np.abs(ho / ho.sum() - hr / hr.sum()).sum()
            # why do the groups disagree? basin fractions differ -> the barrier was not crossed;
            # same basin but different shape -> random starts formed antiphase domains (lower psi)
            status = "ok" if tv < 0.1 else ("barrier" if abs(fo - fr) > 0.1 else "domains")
            if status != "ok":      # show the equilibrium-side group only (ordered start, T < Tc here)
                P = ho / ho.sum()
                with np.errstate(divide="ignore"):
                    F = -t * np.log(P)
                F -= np.nanmin(F[np.isfinite(F)])
            wells, bars = find_wells(P)
            # group into the two macroscopic phases (split at `cut`): disordered / ordered.
            # The ordered side of L1_2 can hold several sub-wells = antiphase-domain states,
            # some of which cost zero energy with nearest neighbours only.
            phases = []
            for side in (lambda i: mid[i] < cut, lambda i: mid[i] >= cut):
                ws = [(i, wt) for i, wt in wells if side(i)]
                if ws:
                    top = max(ws, key=lambda q: P[q[0]])[0]
                    phases.append({"i": int(top), "psi": round(float(mid[top]), 3),
                                   "w": round(float(sum(wt for _, wt in ws)), 3), "sub": len(ws)})
            barrier_kT = None
            if len(phases) == 2:
                a, b = phases[0]["i"], phases[1]["i"]
                barrier_kT = round(float(np.log(min(P[a], P[b]) / max(P[a:b + 1].min(), 1e-300))), 2)
            rows.append({"T": round(float(t), 4), "F": [None if not np.isfinite(v) else round(float(v), 4) for v in F],
                         "frac_ord_start": round(fo, 3), "frac_rnd_start": round(fr, 3),
                         "crossed": round(crossed, 3), "tv": round(float(tv), 3), "agree": bool(tv < 0.1),
                         "status": status, "cut": round(float(cut), 3),
                         "phases": phases, "barrier_kT": barrier_kT,
                         "F_shown": "all" if status == "ok" else "ordered_start"})
            print(f"  landscape {key} T={t:.4f}: ordered-basin fraction {fo:.3f} (ordered start) / {fr:.3f} (random start);"
                  f" crossed {crossed:.2f}; TV {tv:.3f}; {status}; wells "
                  + ", ".join(f"{q['psi']:.2f}(w{q['w']:.2f},sub{q['sub']})" for q in phases) + f"; barrier {barrier_kT} kT")
        out[key] = {"psi": mid.round(4).tolist(), "rows": rows, "L": int(d["L"]), "N": int(d["N"]),
                    "lattice": str(d["lattice"]), "sweeps": int(d["n_eq"]) + int(d["every"]) * d["PSI_ord"].shape[2]}
    return out or None


def snapshots():
    p = "data/snapshots.json"
    return json.load(open(p)) if os.path.exists(p) else None


def snapshots_dense():
    p = "data/snapshots_dense.json"
    return json.load(open(p)) if os.path.exists(p) else None


def autocorr():
    p = "data/autocorr.json"
    return json.load(open(p)) if os.path.exists(p) else None


if __name__ == "__main__":
    entropy(); landscape()
