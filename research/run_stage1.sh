#!/usr/bin/env bash
# Stage-1 production runs (GPU). Logs in logs/, data in data/.
# Args to alloy_scan.py: LATTICE L xA J Tmin Tmax nT MODE R n_eq n_meas every tag
set -e
cd "$(dirname "$0")"
PY="${PY:-C:/Users/netan/AppData/Local/Programs/Python/Python312/python.exe}"
mkdir -p data logs
run() { echo ">>> $*"; "$PY" alloy_scan.py "$@" 2>&1 | grep -v Warning | tee "logs/${!#}.log"; }

case "${1:-all}" in
validate|all)
  # A. square 2D, x=1/2 (B2 analogue): exact T_c = 2.269185
  for L in 24 48 96; do run square $L 0.5 1 2.15 2.40 11 heat 256 2000 100 4 sq_L$L; done
  # C. bcc 3D, x=1/2 (CuZn, B2): Ising bcc T_c ~ 6.354
  for L in 8 12 16; do run bcc $L 0.5 1 6.05 6.65 13 heat 256 1500 100 4 bcc_L$L; done
  ;;&
fcc|all)
  # D. fcc 3D, x=1/4 (Cu3Au, L1_2): first order, T_c ~ 1.81
  for L in 8 12; do
    run fcc $L 0.25 1 1.50 2.10 25 heat 256 1500 60 4 fcc_L${L}_heat
    run fcc $L 0.25 1 1.50 2.10 25 cool 256 1500 60 4 fcc_L${L}_cool
  done
  ;;&
tri|all)
  # B. triangular 2D, x=1/3 (sqrt3 x sqrt3, 3-state Potts class)
  run triangular 48 0.3333333333 1 1.0 2.0 21 heat 256 2000 60 4 tri_L48_coarse
  ;;
esac
echo done
