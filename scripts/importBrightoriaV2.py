"""Merge audited ZIP gameplay into existing offline shells, preserving mobile budgets.
Usage: python3 scripts/importBrightoriaV2.py <extracted-game-folder> <audited-baseline>
The second directory contains the seven canonical HTML files from the audited
mobile runtime (e69e9f1 for the v15 port). Extract these with git show before
running; never use unoptimized upstream files as the baseline. The lobby is
imported and reviewed separately.
"""
import json
from pathlib import Path
import re
import sys
import subprocess

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
assert len(list(source.glob('*.html'))) == 8, 'Expected seven games and arcade HTML directly inside source root'
baseline = Path(sys.argv[2])
target = root / 'public/games/brightoria'
profile = "var profileSuffix = ':profile:' + encodeURIComponent(new URLSearchParams(location.search).get('profile') || 'guest');"
for file in sorted(source.glob('*.html')):
    if file.name == 'arcade-3d.html':
        continue
    name = file.stem
    shell = (baseline / file.name).read_text()
    scripts = list(re.finditer(r'<script\b[^>]*>(.*?)</script>', shell, re.S))
    old = scripts[-1][1]
    assert 'window.__cahayaGamePerformance' in old, 'Baseline must contain the audited mobile runtime'
    incoming = list(re.finditer(r'<script\b[^>]*>(.*?)</script>', file.read_text(), re.S))[-1][1]
    node = r"""
import {parseSync} from 'rolldown/utils';
let input='';for await (const chunk of process.stdin) input+=chunk;
function functions(source){
  const {program,errors}=parseSync('game.js',source);if(errors.length)throw Error(JSON.stringify(errors));
  let body;
  function walk(n){if(!n||typeof n!=='object')return;
    if(n.type==='FunctionExpression'&&(!body||n.body.end-n.body.start>body.end-body.start))body=n.body;
    for(const v of Object.values(n)){if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);}
  }walk(program);
  return Object.fromEntries(body.body.filter(n=>n.type==='FunctionDeclaration').map(n=>[n.id.name,{start:n.start,end:n.end,text:source.slice(n.start,n.end)}]));
}
const d=JSON.parse(input);process.stdout.write(JSON.stringify({current:functions(d.current),incoming:functions(d.incoming)}));
"""
    functions = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', node], input=json.dumps({'current': old, 'incoming': incoming}).encode(), cwd=root))
    patches = []
    for key in ['startCountdown', 'resize', 'frame']:
        item = functions['incoming'][key]
        if key == 'startCountdown':
            replacement = "function startCountdown(done) { if (readyTimer) clearTimeout(readyTimer); readyTimer = null; readyEl.style.display = 'none'; done(); }"
        elif key == 'resize':
            replacement = functions['current'][key]['text']
        else:
            replacement = functions['current']['frame']['text']
            replacement = re.sub(r'(placeCamera\((?:dt, )?now\);)', r'\1\n      billboardCards();', replacement)
            # Copy the complete incoming HUD, including practice hearts/timer and lane hint.
            hud_start = item['text'].index('      billboardCards();') + len('      billboardCards();\n') if '      billboardCards();' in item['text'] else item['text'].index('      pairsEl.textContent')
            hud_end = item['text'].index('      renderer.render(scene, camera);', hud_start)
            old_hud_start = replacement.index('      heartsEl.textContent') if '      heartsEl.textContent' in replacement else replacement.index('      pairsEl.textContent')
            old_hud_end = replacement.index('      renderer.render(scene, camera);', old_hud_start)
            replacement = replacement[:old_hud_start] + item['text'][hud_start:hud_end] + replacement[old_hud_end:]
        patches.append((item['start'], item['end'], replacement))
    for a, b, replacement in sorted(patches, reverse=True):
        incoming = incoming[:a] + replacement + incoming[b:]
    incoming = incoming.replace("var canvas = document.getElementById('game');", "var canvas = document.getElementById('game');\n  var mobileQuality = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024;\n  " + profile)
    portrait = source / 'preview' / (name + '-karakter.png')
    if not portrait.exists(): portrait = source / 'preview' / 'pulau-fathah-3d-karakter.png'
    if portrait.exists():
        (target / 'covers' / ('hero-' + name + '.png')).write_bytes(portrait.read_bytes())
        incoming = incoming.replace('var renders = window.__renderSlots ? window.__renderSlots(190) : null;', "var renders = {hero:'/games/brightoria/covers/hero-" + name + ".png'};")
    else:
        incoming = incoming.replace('var renders = window.__renderSlots ? window.__renderSlots(190) : null;', 'var renders = null;')
    incoming = incoming.replace('antialias: true, alpha: true, powerPreference:', 'antialias: !mobileQuality, alpha: true, powerPreference:')
    incoming = incoming.replace('renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));', 'renderer.setPixelRatio(mobileQuality ? 1 : Math.min(2, window.devicePixelRatio || 1));')
    incoming = incoming.replace('renderer.shadowMap.enabled = true;', 'renderer.shadowMap.enabled = !mobileQuality;')
    incoming = incoming.replace('if (!parentWindow) return;\n    try { post({ type: \'renders\'', 'if (!parentWindow || GAME.studioPreview !== true) return;\n    try { post({ type: \'renders\'')
    # The deferred font render path must also stay editor-only.
    incoming = incoming.replace("      try { post({ type: 'renders', renders: renderSlots(256) });", "      if (!parentWindow || GAME.studioPreview !== true) return;\n      try { post({ type: 'renders', renders: renderSlots(256) });")
    loop_prefix = old[old.index('  var last = performance.now();'):old.index('  function frame(now)')]
    incoming = incoming.replace('  var last = performance.now();\n', loop_prefix)
    telemetry = old[old.index('  window.__cahayaGamePerformance ='):old.index('  setTimeout(function () {', old.index('  window.__cahayaGamePerformance ='))]
    if 'cardMeshes: CARD_MESHES.length' not in telemetry:
        telemetry = telemetry.replace('frames: renderFrames,', 'frames: renderFrames, cardMeshes: CARD_MESHES.length, cardTextures: Object.keys(cardTexCache).length,')
    incoming = incoming.replace('  window.__renderSlots = renderSlots;', '  window.__renderSlots = renderSlots;\n' + telemetry)
    # Keep design coordinates, halve only mobile backing texture resolution.
    marker = "    c.width = W; c.height = H;\n    var g = c.getContext('2d');"
    assert marker in incoming, name
    incoming = incoming.replace(marker, "    var textureScale = mobileQuality ? 0.5 : 1;\n    c.width = W * textureScale; c.height = H * textureScale;\n    var g = c.getContext('2d');\n    g.scale(textureScale, textureScale);", 1)
    incoming = incoming.replace('tex.anisotropy = 8;', 'tex.anisotropy = mobileQuality ? 1 : 8;')
    incoming = incoming.replace('group.traverse(function (node) {\n      if (node.geometry)', 'group.traverse(function (node) {\n      var cardIndex = CARD_MESHES.indexOf(node);\n      if (cardIndex >= 0) CARD_MESHES.splice(cardIndex, 1);\n      if (node.geometry)')
    incoming = incoming.replace('if (!placed) return;', 'if (!placed) { disposeGroup(node); return; }')
    incoming = incoming.replace("+ ISLAND.id + ':levels';", "+ ISLAND.id + ':levels' + profileSuffix;")
    incoming = incoming.replace("+ ISLAND.id + ':best'", "+ ISLAND.id + ':best' + profileSuffix")
    # Isolate both new level progress and the pre-existing high score by child.
    incoming = re.sub(r"(var \w*(?:KEY|Key)\s*=\s*[^;]+)(;)", lambda m: m[1] + (' + profileSuffix' if 'local' not in m[1] and 'profileSuffix' not in m[1] and ':voxel:' in m[1] else '') + m[2], incoming)
    incoming = incoming.replace('if (savedProg && savedProg.unlocked)', 'if (savedProg && savedProg.unlocked && Array.isArray(savedProg.stars))')
    incoming = re.sub(r'savedProg.stars\[(\d)\] \| 0', r'Math.max(0, Math.min(3, savedProg.stars[\1] | 0))', incoming)
    # Latch the completed round mode: changing the next-round toggle cannot advance a practice win.
    incoming = incoming.replace('var practice = false;', 'var practice = false, roundPractice = false;')
    incoming = incoming.replace("phase === 'won' && !practice", "phase === 'won' && !roundPractice")
    incoming = incoming.replace('    applyLevelKnobs();\n    if (practice)', '    roundPractice = practice;\n    wrongLog = {}; wrongOrder = [];\n    clearTimeout(flashHint._t);\n    applyLevelKnobs();\n    if (practice)')
    incoming = re.sub(r'hearts -= ([^;]+);', r'if (!practice) hearts -= \1;', incoming)
    incoming = incoming.replace('hearts = Math.max(0, hearts - 1);', 'if (!practice) hearts = Math.max(0, hearts - 1);')
    incoming = incoming.replace('hearts = practice ? 99 : R.hearts', 'hearts = R.hearts')
    incoming = re.sub(r'hearts = practice \? 99 : ([^;\n]+);', r'hearts = \1;', incoming)
    incoming = incoming.replace("if (phase !== 'playing') { showToast('Bantuan", "if (paused || phase !== 'playing') { showToast('Bantuan")
    # A hint is an overlay only: allow world touch through it and never retain keyboard focus.
    if name == 'pulau-syaddah-3d':
        incoming = incoming.replace("    var txt = targetLetterEl.textContent || '?';", "    var hintTablet = firstPick || tablets.filter(function (t) { return t.state !== 'locked'; })[0];\n    var txt = hintTablet ? hintTablet.char + 'ّ' : targetLetterEl.textContent || '?';")
    incoming = incoming.replace("    if (event.code === 'KeyM')", "    if (event.target.closest && event.target.closest('button, summary, details')) return;\n    if (event.code === 'KeyM')")
    incoming = incoming.replace('    canvas.focus();', '    if (paused) return;\n    canvas.focus();')
    incoming = incoming.replace('practice: practice, hints:', 'practice: practice, roundPractice: roundPractice, hints:')
    incoming = incoming.replace('hearts: hearts,', 'hearts: practice ? null : hearts,')
    incoming = incoming.replace('hearts: level.goal - score,', 'hearts: practice ? null : level.goal - score,')
    incoming = incoming.replace("    if (practice && (next === 'won'", "    if (next !== 'playing' && typeof drag !== 'undefined' && drag) { drag = null; if (typeof joyBase !== 'undefined') joyBase.style.display = 'none'; }\n    if (practice && (next === 'won'")
    if 'window.__v13 =' in incoming:
        # Export telemetry only; the source's debug mutators can award arbitrary combo/boss points.
        a = incoming.index('    up: function () { comboUp();')
        b = incoming.index('\n  };', a)
        incoming = incoming[:a] + incoming[b:]
        incoming = incoming.replace("if (phase !== 'playing' || boss) return;", "if (practice || levelNum !== 3 || phase !== 'playing' || boss || bossSpawned) return;")
        incoming = incoming.replace('  function consumeShield() {', '  function consumeShield() {\n    if (practice) return 0;')
    # Preserve compact intro/toast styling while retaining new level controls.
    for start, end in [('  card.style.padding', '  var toast'), ('  toast.style.boxSizing', '  var toastTimer')]:
        a = old.find(start)
        if a >= 0:
            block = old[a:old.index(end, a)]
            if start.startswith('  card'):
                block += "  card.style.boxSizing = 'border-box';\n  card.style.width = 'min(calc(100vw - 24px), 380px)';\n  card.style.maxHeight = 'calc(100dvh - 24px)';\n  card.style.overflowY = 'auto';\n  card.style.pointerEvents = 'auto';\n"
            destination = incoming.index(end)
            incoming = incoming[:destination] + block + incoming[destination:]
    incoming = incoming.replace('min(86vw,560px)', 'min(calc(100vw - 24px),380px)')
    incoming = incoming.replace('min-width:8.8em;', 'min-width:0;flex:1 1 90px;min-height:64px;font-size:12px;')
    incoming = incoming.replace("margin-top:1.15em;display:none;gap:.55em;", "margin-top:10px;display:none;gap:6px;")
    incoming = incoming.replace('return performance.now() - endedAt > 600;', "return phase === 'title' || performance.now() - endedAt > 600;")
    incoming = incoming.replace("  var readyEl =", "  card.addEventListener('click', function (event) { if (event.target.closest('button, details, summary, a')) return; if (phase !== 'playing' && canRestart()) startAfterCard(); });\n  var readyEl =")
    incoming = incoming.replace("function refreshLetters() {\n    letterCache = {};", "function refreshLetters() {\n    Object.keys(cardTexCache).forEach(function (key) { cardTexCache[key].dispose(); });\n    cardTexCache = {};\n    letterCache = {};")
    if name == 'kota-al-3d':
        refreshStart = incoming.index('  function refreshLetters()')
        refreshEnd = incoming.index('\n  function ', refreshStart + 10)
        incoming = incoming[:refreshStart] + incoming[refreshStart:refreshEnd].replace('Math.round(crate.x)', 'Math.round(peek.crate.x)') + incoming[refreshEnd:]
    incoming = incoming.replace("  toast.style.boxSizing = 'border-box';", "  toast.style.boxSizing = 'border-box';\n  toast.style.width = 'max-content';")
    incoming = incoming.replace("b.style.opacity = open ? '1' : '.5';", "b.disabled = !open;\n        b.style.opacity = open ? '1' : '.5';")
    if name == 'pulau-syaddah-3d':
        incoming = incoming.replace("+ ISLAND.pairsPerRound + ' pasangan'", "+ level.goal")
        incoming = incoming.replace('if (closeTimer > 0 && closers.length) { /* let mismatches close first */ }', 'if (closeTimer > 0 && closers.length) return;')
    if name == 'lintasan-mad-3d':
        incoming = incoming.replace('CONSONANTS[ci].say.slice(0, -1) + CONSONANTS[ci].say.slice(-1) + MAD_LETTERS[mi].tail', 'CONSONANTS[ci].say.slice(0, -1) + MAD_LETTERS[mi].tail + MAD_LETTERS[mi].tail')
        incoming = incoming.replace('  var COMBOS = [];', "  function spellMad(combo) { return combo.ch + (combo.mad === 'ا' ? '\\u064e' : combo.mad === 'و' ? '\\u064f' : '\\u0650') + combo.mad; }\n  var COMBOS = [];")
        for variable in ['combo', 'exEntry', 'targetCombo', 'lane', 'wave.lanes[wave.targetLane]']:
            incoming = incoming.replace(variable + '.ch + ' + variable + '.mad', 'spellMad(' + variable + ')')
    incoming = incoming.replace('var mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * (wide ? 16 / 9 : 1), size), mat);', 'var visualSize = size * (mobileQuality ? (fixed ? 0.8 : 0.68) : 0.86);\n    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(visualSize * (wide ? 16 / 9 : 1), visualSize), mat);')
    incoming = incoming.replace(" + ' \\u2014 ' + level.desc", '')
    incoming = incoming.replace("targetEl.style.top = width < 480 ? '52px' : '1.7vmin';", "targetEl.style.top = '56px';")
    incoming = incoming.replace('card.insertBefore(stepsToggle, stepsEl);', "card.insertBefore(stepsToggle, stepsEl); stepsToggle.style.display = 'none';")
    incoming = incoming.replace("phase === 'title' && briStepsOpen", "phase === 'title' && compactHelp.open")
    incoming = re.sub(r'stepsToggle\.style\.display = [^;]+;', "stepsToggle.style.display = 'none';", incoming)
    layout = (root / 'scripts/brightoria/compactGameLayout.js').read_text()
    incoming = incoming.replace('  /* 14. STATE', layout + '\n  /* 14. STATE')
    # Text-only brand adaptation; retain attribution comments above the IIFE.
    split = incoming.index('(function ()')
    incoming = incoming[:split] + incoming[split:].replace('Brightoria', 'Cahaya Tahfidz').replace('BRIGHTORIA', 'CAHAYA TAHFIDZ').replace('Bri ', 'Lumi ').replace('PERISAI BRI', 'PERISAI LUMI')
    # Normalize export whitespace only inside the replaceable gameplay script.
    incoming = re.sub(r'[ \t]+(?=\n)', '', incoming)
    last = scripts[-1]
    output = shell[:last.start(1)] + incoming + shell[last.end(1):]
    output = output.replace('img-src data: blob:', "img-src 'self' data: blob:")
    (target / (name + '.html')).write_text(output)
    print(name, len(output.encode()))
