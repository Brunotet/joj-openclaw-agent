# Runs our Blender 5 skill on three tasks, twice each, and executes the generated code.
import json, os, re, subprocess, urllib.request
KEY = os.environ['INFERWAY_API_KEY']
skill = re.sub(r'^---.*?\n---\s*', '', open('skills/blender-5/SKILL.md').read(), flags=re.S)
SYSTEM = 'You write complete, working code. Reply with one code block only. Headless Blender bpy. Define build(bpy, fps) that creates the whole scene: meshes, camera, lights and keyframed animation. The scene starts empty.\n\n### Reference\n' + skill
TASKS = ['A simple robot that waves its right arm for 2 seconds.', 'Five balls bouncing on a floor for 2 seconds.', 'A door swinging open on its hinge for 2 seconds.']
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
results = []
for rep in range(2):
    for i, task in enumerate(TASKS):
        try:
            body = {'model': 'qwen/qwen4-35b-a3b-uncensored', 'max_tokens': 8000, 'temperature': 0.4, 'chat_template_kwargs': {'enable_thinking': False},
                    'messages': [{'role': 'system', 'content': SYSTEM}, {'role': 'user', 'content': task}]}
            req = urllib.request.Request('https://api.inferway.ai/v1/chat/completions', json.dumps(body).encode(), {'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json', 'User-Agent': 'joj-agent'})
            text = json.load(urllib.request.urlopen(req, timeout=300))['choices'][0]['message']['content']
            m = re.search(r'```[a-z]*\n(.*?)```', text, re.S)
            open('/tmp/scene.py', 'w').write(m.group(1) if m else text)
            p = subprocess.run(['python3', '/tmp/bl_run.py', '/tmp/scene.py'], capture_output=True, text=True, timeout=600)
            ok, note = p.returncode == 0, p.stderr[-220:]
        except Exception as e:
            ok, note = False, str(e)[:200]
        results.append({'task': i, 'rep': rep, 'pass': ok, 'note': '' if ok else note})
        json.dump(results, open('eval/results.json', 'w'), indent=1)
results.append({'task': 'done', 'pass': True})
json.dump(results, open('eval/results.json', 'w'), indent=1)
