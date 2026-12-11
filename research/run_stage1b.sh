#!/usr/bin/env bash
# Stage 1b: broader GPU experiments.
#   fss   – bcc (CuZn) finite-size scaling at T_c: critical exponents beta/nu, gamma/nu (3D Ising class?)
#   first – fcc A3B (Cu3Au) first-order test: latent heat vs L (must NOT vanish), double-peak histograms
#   pd    – T–x phase diagrams for fcc (Cu–Au type: L1_2 / L1_0 domes) and bcc (B2)
# All runs use the parallel-temperature modes (every T in one GPU launch; validated against
# the sequential engine: bit-identical for the same replicas).
# Usage: bash run_stage1b.sh fss|first|pd|all
PY="C:/Users/netan/AppData/Local/Programs/Python/Python312/python.exe"
cd "$(dirname "$0")"; mkdir -p data logs
run() { echo ">>> $*"; "$PY" alloy_scan.py "$@" 2>&1 | grep -v Warning > "logs/${@: -1}.log"; echo "    saved ${@: -1}"; }

fss() {
  for L in 8 12 16 20; do
    neq=$(( 1000 + 100 * L ))
    run bcc $L 0.5 1 6.30 6.40 11 pheat 512 $neq 150 4 fss_bcc_L$L
  done
}
first() {
  for L in 8 12 16; do
    run fcc $L 0.25 1 1.78 1.90 13 pindep 512 2500 100 6 first_fcc_L$L
  done
}
pd() {
  for x in 0.15 0.20 0.25 0.30 0.35 0.40 0.45 0.50; do
    run fcc 8 $x 1 0.6 2.4 19 pheat 256 2500 80 5 pd_fcc_x$x
  done
  for x in 0.20 0.30 0.40 0.50; do
    run bcc 8 $x 1 1.0 7.5 14 pheat 256 2000 80 5 pd_bcc_x$x
  done
}
case "$1" in
  fss) fss ;; first) first ;; pd) pd ;;
  all) fss; first; pd ;;
esac
echo done
