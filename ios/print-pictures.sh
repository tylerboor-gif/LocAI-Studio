#!/bin/bash
# Puts the pictures of a folder in the log too, small: for a reader that cannot fetch the artifacts. They show the pretend Mac's made-up data.
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
for f in "$1"/*.png; do [ -f "$f" ] || continue; sips -s format jpeg -s formatOptions 60 --resampleWidth 620 "$f" --out "$T/small.jpg" > /dev/null 2>&1 && echo "PICTURE $(basename "$f" .png) $(base64 -i "$T/small.jpg" | tr -d '\n')"; done; true
