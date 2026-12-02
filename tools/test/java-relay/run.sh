#!/bin/sh
# [1.8.2] Kiểm SocksRelay + ProxyMan.detect của bản Android bằng JDK thường (không cần Android SDK): giả lớp android/androidx/org.json tối thiểu.
set -e
D=$(cd "$(dirname "$0")" && pwd); R="$D/../../.."; O=$(mktemp -d)
javac -encoding UTF-8 -nowarn -d "$O" $(find "$D/android" "$D/androidx" "$D/org" -name '*.java') "$D/stub-vll/MainActivity.java" \
  "$R/app/src/main/java/vn/hungle/vll/ProxyMan.java" "$R/app/src/main/java/vn/hungle/vll/SocksRelay.java" "$D/RelayTest.java"
java -Dstdout.encoding=UTF-8 -cp "$O" vn.hungle.vll.RelayTest
