#!/bin/zsh
# edit: gen_edit.sh <outname> <bodyfile> <ref>   (env ART_SIZE, ART_COMMON as in gen.sh)
H=${0:A:h}; R=$H/../..; S=${ART_OUT:-$R/.art-work}; mkdir -p $S/gen/p $S/gen/out
out=$1; body=$2; ref=$3; SZ=${ART_SIZE:-1024x1024}; CM=${ART_COMMON:-$H/prompts/common.txt}
pf=$S/gen/p/$out.txt
{ echo "Use your built-in image generation tool to EDIT the attached reference image (keep the exact same object, framing, size, position, style, leads and lighting) and output exactly ONE image at ${SZ}. Request a transparent background (alpha channel)."; echo "Then copy the ORIGINAL generated PNG file, byte-for-byte unmodified, to ./out/${out}.png"; echo "Do nothing else. Print the saved path at the end."; echo; echo "Image prompt:"; cat $CM; cat "$body"; } > $pf
cd $S/gen
codex exec -s workspace-write --skip-git-repo-check -i "$ref" - < $pf > $S/gen/log_$out.txt 2>&1
ls $S/gen/out/$out.png 2>&1
