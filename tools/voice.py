"""Records every spoken line into voice/lines.bin and js/voice.js. Needed only when a guided line or a breathing word changes.

    python tools/voice.py FOLDER      FOLDER holds kokoro-v1.0.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx

Needs ffmpeg, and kokoro-onnx, numpy and soundfile from pip. The voice, Kokoro, is free to use and share (Apache 2.0).
"""
import hashlib, io, json, pathlib, re, subprocess, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

ROOT, FOLDER = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path(sys.argv[1])
SAY = {'Close your eyes. It has happened.': 'klˈoʊz jʊɹ ˈaɪz. ɪt hɐz hˈæpənd.'}          # read wrong from the spelling: "close" as in "near"
LOUD = ('highpass=f=110,equalizer=f=2600:t=q:w=1:g=3,acompressor=threshold=-26dB:ratio=3:attack=4:release=90:makeup=2.2,'
        'volume=3dB,alimiter=limit=0.87:level=0:attack=2:release=40')                      # clear on a phone speaker

def lines():
    flows, session = (ROOT / 'js/flows.js').read_text(), (ROOT / 'js/session.js').read_text()
    start = session.index('export const PATTERNS'); words = re.findall(r"\['(?:in|out|sip|hold|rest)', [\d.n]+, '([^']+)'\]", session[start:session.index('};', start)])
    guided = [t for _, t in re.findall(r"\[(\d+), '([^']+)'\]", flows)]
    for a, b in re.findall(r"\['([^']+)', '([^']+)'\]", re.search(r'const parts = (\[\[.*?\]\]);', flows).group(1)): guided += [a, f'{b} Notice the difference.']
    i = flows.index('const pass = k'); guided += re.findall(r"k \? '([^']+)' : '([^']+)'", flows[i:i + 300])[0]
    return list(dict.fromkeys(words)), list(dict.fromkeys(words + guided))

def record(voice, text, short):
    a, rate = voice.create(SAY.get(text, text), voice='af_heart', speed=.95 if short else .8, lang='en-us', is_phonemes=text in SAY)
    on = np.where(np.convolve(np.abs(a), np.ones(480) / 480, 'same') > .006)[0]; a = a[max(0, on[0] - (240 if short else 600)):on[-1] + (1200 if short else 2400)]
    a = a * (10 ** (-19 / 20) / np.sqrt((a[np.abs(a) > .01] ** 2).mean())); a[:240] *= np.linspace(0, 1, 240); a[-1200:] *= np.linspace(1, 0, 1200)
    wav = io.BytesIO(); sf.write(wav, a, rate, format='WAV', subtype='FLOAT')
    return subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-af', LOUD, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], input=wav.getvalue(), stdout=subprocess.PIPE, check=True).stdout

voice, (words, every) = Kokoro(str(FOLDER / 'kokoro-v1.0.onnx'), str(FOLDER / 'voices-v1.0.bin')), lines()
at, spots, parts = 0, {}, []
for i, text in enumerate(every, 1):
    part = record(voice, text, text in words); spots[text] = [at, len(part)]; at += len(part); parts.append(part); print(f'\r{i}/{len(every)}', end='', flush=True)
data = b''.join(parts); (ROOT / 'voice').mkdir(exist_ok=True); (ROOT / 'voice/lines.bin').write_bytes(data)
(ROOT / 'js/voice.js').write_text('// Written by tools/voice.py. Where each spoken line sits in voice/lines.bin: [first byte, size]. The voice is computer-made with Kokoro (Apache 2.0).\n'
    f"export const VOICE_AT = '{hashlib.sha256(data).hexdigest()[:16]}';\nexport const VOICE = {json.dumps(spots, ensure_ascii=False, separators=(',', ':'))};\n")
print(f' lines, {at / 1e6:.2f} MB')
