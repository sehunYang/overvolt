#!/bin/zsh
# usage: gen.sh <outname> <t|o> <bodyfile>   (env ART_SIZE=1536x1024 for a wide image, ART_COMMON=<file> for another common style, CODEX_MODEL=<name> to override the configured model)
H=${0:A:h}; R=$H/../..; S=${ART_OUT:-$R/.art-work}; mkdir -p $S/gen/p $S/gen/out
out=$1; al=$2; body=$3; SZ=${ART_SIZE:-1024x1024}; CM=${ART_COMMON:-$H/prompts/common.txt}
[ $al = t ] && TR="Request a transparent background (alpha channel)." || TR="Opaque image, no transparency."
pf=$S/gen/p/$out.txt
{ echo "Use your built-in image generation tool to create exactly ONE image at ${SZ}. ${TR}"; echo "Then copy the ORIGINAL generated PNG file, byte-for-byte unmodified (no resizing, cropping, re-encoding or any processing), to ./out/${out}.png"; echo "Do nothing else. Print the saved path at the end."; echo; echo "Image prompt:"; cat $CM; cat "$body"; } > $pf
cd $S/gen
codex exec ${CODEX_MODEL:+-m} ${CODEX_MODEL:+$CODEX_MODEL} -s workspace-write --skip-git-repo-check - < $pf > $S/gen/log_$out.txt 2>&1
ls $S/gen/out/$out.png 2>&1
