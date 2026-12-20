#!/bin/zsh
# usage: gen4.sh <outname> <t|o> <bodyfile>
H=${0:A:h}; R=$H/../..; S=${ART_OUT:-$R/.art-work}; mkdir -p $S/gen/p $S/gen/out
out=$1; al=$2; body=$3
[ $al = t ] && TR="Request a transparent background (alpha channel)." || TR="Opaque image, no transparency."
pf=$S/gen/p/$out.txt
{ echo "Use your built-in image generation tool to create exactly ONE image at 1024x1024 square. ${TR}"; echo "Then copy the ORIGINAL generated PNG file, byte-for-byte unmodified (no resizing, cropping, re-encoding or any processing), to ./out/${out}.png"; echo "Do nothing else. Print the saved path at the end."; echo; echo "Image prompt:"; cat $H/prompts/common.txt; cat "$body"; } > $pf
cd $S/gen
codex exec -s workspace-write --skip-git-repo-check - < $pf > $S/gen/log_$out.txt 2>&1
ls $S/gen/out/$out.png 2>&1
