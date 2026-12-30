# Runs each 3D and code skill against no skill, executes the generated code, records pass/fail.
import json, os, re, subprocess, urllib.request
KEY = os.environ['INFERWAY_API_KEY']
RAW = 'https://raw.githubusercontent.com/'
BL = RAW + 'TMHSDigital/Blender-Developer-Tools/fb9fa90efe511871ede1a94a1fea0b246df53174/'
SKILLS = {'blender-rules': (BL + 'claude/skills/blender-rules/SKILL.md', 7000),
          'headless': (BL + 'skills/headless-batch-scripting/SKILL.md', 3000),
          'threejs-animation': (RAW + 'CloudAI-X/threejs-skills/HEAD/skills/threejs-animation/SKILL.md', 6000),
          'verification': (RAW + 'obra/superpowers/HEAD/skills/verification-before-completion/SKILL.md', 2500)}
def skill(n):
    url, size = SKILLS[n]
    return re.sub(r'^---.*?\n---\s*', '', urllib.request.urlopen(url, timeout=20).read().decode(), flags=re.S)[:size]
def ask(system, user):
    body = {'model': 'qwen/qwen4-35b-a3b-uncensored', 'max_tokens': 8000, 'temperature': 0.4, 'chat_template_kwargs': {'enable_thinking': False},
            'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': user}]}
    req = urllib.request.Request('https://api.inferway.ai/v1/chat/completions', json.dumps(body).encode(), {'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json', 'User-Agent': 'joj-agent'})
    text = json.load(urllib.request.urlopen(req, timeout=300))['choices'][0]['message']['content']
    m = re.search(r'```[a-z]*\n(.*?)```', text, re.S)
    return m.group(1) if m else text
def run(cmd, timeout=600):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return p.returncode == 0, (p.stderr or p.stdout)[-220:]
    except subprocess.TimeoutExpired:
        return False, 'timeout'

open('/tmp/bl_run.py', 'w').write('''
import bpy, sys, runpy
bpy.ops.wm.read_factory_settings(use_empty=True)
ns = runpy.run_path(sys.argv[1])
ns['build'](bpy, 24)
sc = bpy.context.scene
assert sc.camera, 'no camera'
assert len([o for o in sc.objects if o.type == 'MESH']) >= 2, 'too few meshes'
def snap(f):
    sc.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
    return [round(v, 3) for o in sc.objects for r in o.evaluated_get(dg).matrix_world for v in r]
a = snap(1)
assert any(snap(f) != a for f in (10, 20, 30)), 'nothing moves'
sc.render.engine = 'CYCLES'; sc.cycles.samples = 1
sc.render.resolution_x, sc.render.resolution_y = 64, 112
sc.render.filepath = '/tmp/f.png'
bpy.ops.render.render(write_still=True)
''')
BASE = 'You write complete, working code. Reply with one code block only.'
BLENDER = BASE + ' Headless Blender bpy. Define build(bpy, fps) that creates the whole scene: meshes, camera, lights and keyframed animation. The scene starts empty.'
THREE = BASE + " One three.js ES module: import * as THREE from 'three'; renderer 720x1280 appended to document.body; window.DURATION = 4; window.renderFrame = (t) => {...render}. No requestAnimationFrame, no external files."
PY = BASE + ' Python 3, standard library only.'
blender_tasks = ['A simple robot that waves its right arm for 2 seconds.', 'Five balls bouncing on a floor for 2 seconds.', 'A door swinging open on its hinge for 2 seconds.']
three_tasks = ['A solar system with three planets orbiting a glowing sun.', 'A walking robot made of boxes, legs and arms swinging.']
py_tasks = [('merge_intervals(items): merge overlapping or touching [start, end] intervals, return sorted list.',
             'assert merge_intervals([[8,10],[1,3],[2,6],[10,12]])==[[1,6],[8,12]]\nassert merge_intervals([])==[]\nassert merge_intervals([[1,9],[2,3]])==[[1,9]]'),
            ("parse_duration(s): '1h30m15s' style string to seconds, raise ValueError for anything invalid.",
             "assert parse_duration('1h30m')==5400\nassert parse_duration('45s')==45\nfor bad in ['', 'abc', '10', '1h1h', '5m2h']:\n    try: parse_duration(bad); raise SystemExit('accepted '+bad)\n    except ValueError: pass"),
            ('top_words(text, n): n most common words, lowercased, punctuation ignored, apostrophes kept inside words, ties alphabetical, returns a list of words.',
             "assert top_words(\"The cat, the CAT! a dog.\", 2)==['cat','the']\nassert top_words(\"don't stop don't\", 1)==[\"don't\"]\nassert top_words('', 3)==[]")]

results = []
def record(kind, variant, task, ok, note):
    results.append({'kind': kind, 'variant': variant, 'task': task, 'pass': ok, 'note': '' if ok else note})
    json.dump(results, open('eval/results.json', 'w'), indent=1)
def attempt(kind, variant, i, system, user, check):
    try:
        ok, note = check(ask(system, user))
    except Exception as e:
        ok, note = False, str(e)[:200]
    record(kind, variant, i, ok, note)

def check_blender(code):
    open('/tmp/scene.py', 'w').write(code)
    return run(['python3', '/tmp/bl_run.py', '/tmp/scene.py'])
def check_three(code):
    open('/tmp/scene.js', 'w').write(code)
    return run(['node', 'render/render.mjs', '/tmp/scene.js', '/tmp/three.mp4'], 900)
def check_py(tests):
    def check(code):
        open('/tmp/sol.py', 'w').write(code + '\n' + tests)
        return run(['python3', '/tmp/sol.py'], 30)
    return check

for variant, names in [('none', []), ('blender-rules', ['blender-rules']), ('rules+headless', ['blender-rules', 'headless'])]:
    extra = ''.join('\n\n### Reference\n' + skill(n) for n in names)
    for i, t in enumerate(blender_tasks):
        attempt('blender', variant, i, BLENDER + extra, t, check_blender)
for variant, names in [('none', []), ('verification', ['verification'])]:
    extra = ''.join('\n\n### Reference\n' + skill(n) for n in names)
    for i, (t, tests) in enumerate(py_tasks):
        attempt('code', variant, i, PY + extra, t, check_py(tests))
for variant, names in [('none', []), ('threejs-animation', ['threejs-animation'])]:
    extra = ''.join('\n\n### Reference\n' + skill(n) for n in names)
    for i, t in enumerate(three_tasks):
        attempt('three', variant, i, THREE + extra, t, check_three)
record('done', 'done', 0, True, '')
