#!/usr/bin/env bash
# Thử THẬT trên máy ảo Android: app OpenVPN for Android (F-Droid) + Võ Lâm Lười debug → đổi VPN Gate N lần (logcat VLLTEST).
set -u
N=${VLL_ROUNDS:-6}; WANT=${VLL_WANT:-5}
adb wait-for-device
adb install -r -g ovpn.apk || { echo "không cài được OpenVPN for Android"; exit 1; }
adb install -r -g app/build/outputs/apk/vll/debug/app-vll-debug.apk || exit 1
adb shell appops set de.blinkt.openvpn ACTIVATE_VPN allow
adb shell pm grant de.blinkt.openvpn android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell pm grant vn.hungle.vll android.permission.POST_NOTIFICATIONS 2>/dev/null
# tự bấm OK / Cho phép ở mọi hộp hỏi quyền (OpenVPN hỏi cho phép app điều khiển, Android hỏi tạo VPN)
( while true; do
    adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1
    X=$(adb shell cat /sdcard/u.xml 2>/dev/null)
    C=$(echo "$X" | grep -o '<node[^>]*checkable="true" checked="false"[^>]*>' | head -1 | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"')
    if [ -n "$C" ]; then read x1 y1 x2 y2 <<<$(echo "$C" | grep -o '[0-9]*' | tr '\n' ' '); echo "[tick ô] $(echo "$X" | grep -o 'text="I trust[^"]*"')"; adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 )); sleep 1; continue; fi
    B=$(echo "$X" | grep -o '<node[^>]*\(resource-id="android:id/button1"\|text="OK"\|text="Allow"\|text="ALLOW"\|text="Ok"\)[^>]*>' | head -1 | grep -o 'bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"')
    if [ -n "$B" ]; then
      read x1 y1 x2 y2 <<<$(echo "$B" | grep -o '[0-9]*' | tr '\n' ' ')
      echo "[bấm hộp hỏi] $(echo "$X" | grep -o 'text="[^"]\{3,60\}"' | head -2 | tr '\n' ' ')"; sleep 2
      adb shell input tap $(( (x1+x2)/2 )) $(( (y1+y2)/2 ))
    fi
    sleep 2
  done ) &
TAPPER=$!
adb logcat -c
adb shell am start -n vn.hungle.vll/.MainActivity >/dev/null; sleep 8
adb shell am start -n vn.hungle.vll/.MainActivity --ei vllGateTest "$N" --es vllGateCc "JP,KR,VN,TH,US" >/dev/null
END=$(( $(date +%s) + 1500 ))
: > vll-emu.txt
while [ "$(date +%s)" -lt "$END" ]; do
  adb logcat -d -s VLLTEST:I | grep VLLTEST > vll-emu.txt
  grep -q "XONG" vll-emu.txt && break
  sleep 10
done
kill $TAPPER 2>/dev/null
adb logcat -d | grep -iE "openvpn|VLLTEST|AndroidRuntime" | tail -150 > vll-emu-full.txt
sed 's/^.*VLLTEST: //' vll-emu.txt
OK=$(grep -o 'KẾT QUẢ: [0-9]*' vll-emu.txt | grep -o '[0-9]*$'); OK=${OK:-0}
if [ "$OK" -ge "$WANT" ] && grep -q "VE_GOC" vll-emu.txt; then echo "ĐẠT: $OK/$N lần đổi ra IP mới, ngắt xong về IP gốc"; exit 0; fi
echo "CHƯA ĐẠT ($OK/$N)"; tail -60 vll-emu-full.txt; exit 1
