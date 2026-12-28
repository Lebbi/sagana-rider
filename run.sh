set -u
node mock.js > mock.log 2>&1 &
adb install -r -g app.apk
adb emu geo fix 120.6880 15.0330
adb logcat -G 8M
adb shell settings put global hide_error_dialogs 1
python3 drive.py $1
mkdir -p out; cp mock.log out/
