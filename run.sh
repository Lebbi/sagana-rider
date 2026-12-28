set -u
node mock.js > mock.log 2>&1 &
adb install -r -g app.apk
adb shell settings put system font_scale 1.3
adb emu geo fix 120.6 15.08
adb logcat -G 8M
adb shell settings put global hide_error_dialogs 1
adb shell wm size; adb shell wm density
python3 $1 $2
mkdir -p out; cp mock.log out/
