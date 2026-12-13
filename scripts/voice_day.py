import datetime as dt
import json, sys, time, wave
from pathlib import Path
from urllib.request import Request, build_opener, ProxyHandler
from urllib.parse import urlparse

root = Path.home() / '.chatlab' / 'sync'
asr = root / 'asr'
sys.path.insert(0, str(asr / 'lib'))
day, session = sys.argv[1:3]
config = json.loads((root / 'config.json').read_text(encoding='utf-8-sig'))
peer = next(m['conversationId'] for m in config['mappings'] if m['sessionId'] == session)
base = config['baseUrl']
if urlparse(base).hostname not in ('127.0.0.1','localhost','::1'):
    raise ValueError('Local WeFlow required')
client = build_opener(ProxyHandler({}))

def api(path, data=None):
    body = json.dumps(data).encode() if data else None
    req = Request(base + '/v1/tasks' + path, data=body, headers={'Authorization':'Bearer '+config['token'],'Content-Type':'application/json'})
    with client.open(req, timeout=20) as res:
        return json.load(res)

def export():
    start = int(dt.datetime.fromisoformat(day+'T00:00:00+08:00').timestamp()*1000)
    task = api('', {'operation':'exports.start','idempotencyKey':f'voice-{session}-{day}-{int(time.time()//1800)}',
        'input':{'conversationIds':[peer],'format':'chatlab-jsonl','media':['voice'],'startTimeUnixMs':start,'endTimeUnixMs':start+86399999}})
    for _ in range(90):
        status = api('/'+task['id'])
        if status['state']=='completed':
            return task['id']
        if status['state'] in ('failed','canceled','cancelled','interrupted'):
            break
        time.sleep(1)
    raise RuntimeError('Voice export failed')

def transcribe():
    import numpy as np
    from scipy.signal import resample_poly
    import sherpa_onnx
    folder = Path.home() / 'AppData/Roaming/WeFlow-Lite/integration-center/exports' / (sys.argv[3] if len(sys.argv)>3 else export())
    messages = next(folder.rglob('*.jsonl'))
    rows = [json.loads(line) for line in messages.read_text(encoding='utf-8-sig').splitlines() if line.strip()]
    rows = [r for r in rows if r.get('_type')=='message']
    manifest = json.loads((messages.parent/'media-manifest.json').read_text(encoding='utf-8-sig'))
    model = asr/'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'
    decoder = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=str(model/'model.int8.onnx'),tokens=str(model/'tokens.txt'),language='zh',use_itn=True,num_threads=4)
    result = []
    for item in manifest['items']:
        if item['media_kind']!='voice' or not item.get('relative_path'):
            continue
        msg = rows[item['message_index_1based']-1]
        if msg['type']!=2 or dt.datetime.fromtimestamp(int(msg['timestamp']),dt.timezone(dt.timedelta(hours=8))).date().isoformat()!=day:
            continue
        path = (messages.parent/item['relative_path']).resolve()
        if not path.is_relative_to(messages.parent) or not path.is_file():
            continue
        try:
            with wave.open(str(path),'rb') as audio:
                if audio.getsampwidth()!=2: continue
                samples = np.frombuffer(audio.readframes(audio.getnframes()),dtype='<i2').astype(np.float32).reshape(-1,audio.getnchannels()).mean(axis=1)/32768
                samples = resample_poly(samples,16000,audio.getframerate())
            stream = decoder.create_stream()
            stream.accept_waveform(16000,samples)
            decoder.decode_stream(stream)
            result.append({'key':'ta' if msg['sender']==peer else 'me','ts':msg['timestamp'],'text':stream.result.text.strip()})
        except (wave.Error,ValueError,RuntimeError,EOFError):
            continue
    return result

print(json.dumps(transcribe()))