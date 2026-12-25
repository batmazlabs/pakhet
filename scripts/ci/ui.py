#!/usr/bin/env python3
"""Emülatörde basit arayüz sürüşü (Erkenci ile aynı yardımcı): metni ya da erişilebilirlik etiketi eşleşen öğeye dokunur.
Kullanım: ui.py tap "Set alarm" [--timeout 20]   |   ui.py shot ad   |   ui.py has "metin"
"""
import re, subprocess, sys, time, os

OUT = os.environ.get('SMOKE_OUT', 'test-out')

def adb(*args, check=False):
    try:
        return subprocess.run(['adb', *args], capture_output=True, text=True, check=check, timeout=30)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(args, 1, '', 'timeout')

def dump():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    return adb('exec-out', 'cat', '/sdcard/ui.xml').stdout

def find(label, xml=None, part=False):
    xml = xml or dump()
    for m in re.finditer(r'<node [^>]*>', xml):
        node = m.group(0)
        text = re.search(r' text="([^"]*)"', node)
        desc = re.search(r' content-desc="([^"]*)"', node)
        vals = [v.group(1) for v in (text, desc) if v]
        if any((len(label) > 5 and label.lower() in v.lower()) if part else (v.lower() == label.lower()) for v in vals):
            b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
            if b:
                x1, y1, x2, y2 = map(int, b.groups())
                if y2 > y1 and x2 > x1:
                    return (x1 + x2) // 2, (y1 + y2) // 2
    return None if part else find(label, xml, True)

def checkbox():
    m = re.search(r'<node [^>]*class="android.widget.CheckBox"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', dump())
    if m:
        x1, y1, x2, y2 = map(int, m.groups())
        adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
    print('checkbox', bool(m))

def dismiss_anr():
    """Yavaş emülatörde çıkan "System UI isn't responding" penceresini "Wait" ile kapatır."""
    for word in ('Wait', 'Bekle'):
        pos = find(word)
        if pos:
            adb('shell', 'input', 'tap', str(pos[0]), str(pos[1]))
            time.sleep(1)
            print('dismissed ANR dialog')
            return True
    return False

def tap(label, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        dismiss_anr()
        pos = find(label)
        if pos:
            adb('shell', 'input', 'tap', str(pos[0]), str(pos[1]))
            time.sleep(1.5)
            print(f'tapped {label!r} at {pos}')
            return True
        time.sleep(1.5)
    print(f'NOT FOUND: {label!r}')
    return False

def shot(name):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f'{name}.png'), 'wb') as f:
        try:
            f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=30).stdout)
        except subprocess.TimeoutExpired:
            pass
    print('shot', name)

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'box':
        checkbox()
    if cmd == 'tap':
        t = int(sys.argv[3]) if len(sys.argv) > 3 else 20
        sys.exit(0 if tap(sys.argv[2], t) else 1)
    if cmd == 'shot':
        dismiss_anr()
        shot(sys.argv[2])
    if cmd == 'anr':
        dismiss_anr()
    if cmd == 'has':
        sys.exit(0 if find(sys.argv[2]) else 1)
    if cmd == 'scroll':
        adb('shell', 'input', 'swipe', '540', '1700', '540', '500', '400')
        time.sleep(1)
