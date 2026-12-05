#!/bin/bash
# mux_music.sh VIDEO.mp4 MUSIC.wav OUT.mp4 [LUFS] - puts the generated music under the video.  Two passes of loudnorm: the first measures the music, the second applies ONE constant gain (linear mode),
# so the quiet intro and the loud drops keep the contrast the arrangement has (a plain one-pass loudnorm would level them out).  Default -14 LUFS (what YouTube / Play play at), true peak -1.5 dBTP;
# 0.3 s fade in, 0.8 s fade out (the music has its own long tail); AAC 192k, 48 kHz; the picture is copied untouched.
set -e
V=$1; M=$2; O=$3; I=${4:--14}; D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
J=$(ffmpeg -hide_banner -nostats -i "$M" -af "loudnorm=I=$I:TP=-1.5:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
P=$(python3 -c "
import json,sys; j=json.loads(sys.stdin.read())
print(f\"measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}\")" <<< "$J")
ffmpeg -y -v error -i "$V" -i "$M" -filter_complex "[1:a]loudnorm=I=$I:TP=-1.5:LRA=11:$P:linear=true,afade=t=in:st=0:d=0.3,afade=t=out:st=$(python3 -c "print(round($D-0.8,2))"):d=0.8,atrim=0:$D[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$O"
