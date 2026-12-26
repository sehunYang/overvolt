# Packs the art the game loads into public/art (run: python3 tools/art/pack_game.py).
#   atlas.png + atlas.json   board sprites and short animations, 1 px per dot, every frame packed on its own.
#       json: name -> { "f": [[x, y, w, h], ...], "ax": anchor x, "ay": anchor y }  (anchor = the middle of the board cell)
#   arcade.png + arcade.json   the same for the arcade, loaded when it opens.
#   fx/<name>.png            big one-shot effects as frame grids, loaded when first needed (sizes in atlas.json "fx")
#   ui/<name>.png            pieces used by the DOM screens, 1 px per dot (scaled with image-rendering: pixelated)
# Sources: assets/px (approved art) and .art-work/anim (sheets made by tools/art/events*.py).
import os, sys, json
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PX = ROOT + '/assets/px/'; AN = ROOT + '/.art-work/anim/'; OUT = ROOT + '/public/art/'
for d in ('', 'fx', 'ui'): os.makedirs(OUT + d, exist_ok=True)

def small(path):
    im = Image.open(path).convert('RGBA'); return im.resize((im.width // 4, im.height // 4), Image.NEAREST)
def split(im, w): return [im.crop((i * w, 0, (i + 1) * w, im.height)) for i in range(im.width // w)]
def anim(name, w=96): return split(small(AN + name + '.png'), w)
def lead_row(im):                                             # middle of the lead where it meets the left cell edge
    ys = [y for y in range(im.height) if im.getpixel((0, y))[3] > 128]
    return (ys[0] + ys[-1]) // 2
def lead_end(im):                                             # vertical parts: the lead ends on the last row of the cell
    return max(y for y in range(im.height) if im.getpixel((48, y))[3] > 128)

S = {}                                                        # name -> (frames, ax, ay)
def add(name, frames, ax=None, ay=None):
    f = frames[0]; S[name] = (frames, f.width // 2 if ax is None else ax, f.height // 2 if ay is None else ay)
def h_part(name, frames): add(name, frames, 48, lead_row(frames[0]))
def v_part(name, frames): add(name, frames, 48, lead_end(frames[0]) - 47)

STATIC_H = dict(res='res_cool_1_96', bulb_dark='bulb_off_96', batt='batt_c1_96', meter='meter_nn_1_96', cap='capacitor_96',
                rheo='rheostat_96', sw_open='switch_open_96', sw_closed='switch_closed_96', unknown='unknown_96')
STATIC_V = dict(v_res='v_res_96', v_bulb_dark='v_bulb_96', v_batt='v_batt_96', v_cap='v_cap_96', v_rheo='v_rheo_96',
                v_sw_open='v_swo_96', v_sw_closed='v_swc_96', v_unknown='v_unk_96')
for k, n in STATIC_H.items(): h_part(k, [small(PX + n + '.png')])
for k, n in STATIC_V.items(): add(k, [small(PX + n + '.png')], 48, 48)
# vertical meter: the approved plate has a needle painted in; put the empty dial of the horizontal one over it
vm = small(PX + 'v_meter_96.png'); mn = small(PX + 'meter_nn_1_96.png'); off = 48 - lead_row(mn)
for y in range(mn.height):
    for x in range(mn.width):
        if (x - 48) ** 2 + (y - 32) ** 2 < 21 ** 2: vm.putpixel((x, y + off), mn.getpixel((x, y)))
add('v_meter', [vm], 48, 48)

for n in ('res_on', 'res_l1', 'res_l2', 'res_l3', 'res_burnout', 'bulb_l1', 'bulb_l2', 'bulb_l3', 'bulb_off', 'bulb_snap', 'bulb_broken',
          'batt_l1', 'batt_short', 'batt_down', 'batt_restore', 'rheostat_on', 'switch_open', 'switch_closed', 'switch_close',
          'switch_open_anim', 'switch_arc_1', 'switch_arc_2', 'switch_arc_3', 'cap_idle', 'cap_pop', 'unknown_scan'):
    h_part(n, anim(n)); v_part('v_' + n, anim('v_' + n))
for n in ('fixed_idle', 'fixed_deny', 'place_dust', 'fuse_in', 'fuse_out', 'probe_idle', 'blocked_pulse'): add(n, anim(n), 48, 48)
for n in ('fuse_head', 'fuse_head_urgent'): add(n, anim(n, 16), 7, 6)
add('explode', anim('explode', 144)); add('rheo_knob', [small(PX + 'c/rheo_knob.png')]); add('rheo_slide_fx', anim('rheo_slide_fx', 16))
h_part('cap_charge', anim('cap_charge')); v_part('v_cap_charge', anim('v_cap_charge'))
for n in ('cap_gauge_lit', 'cap_gauge_full', 'cap_gauge_warn'): add(n, anim(n, 60))
add('floor', [small(PX + 'floor_r2b.png')], 0, 0); add('blocked', [small(PX + 'blocked_96.png')], 48, 48)
add('belt', anim('conveyor', 48), 0, 0); add('belt_divider', [small(PX + 'c/belt_divider.png')], 0, 0)
add('bin', anim('trash_count', 73)[:1], 0, 0); add('bin_dispose', anim('trash_dispose', 73), 0, 0)
for n in ('frame', 'die', 'flaps'): add('press_' + n, [small(PX + f'c/feeder_{n}.png')], 0, 0)
add('lamp', [small(PX + 'c/lamp_ceiling.png')], 88, 0); add('lamp_off', [small(PX + 'c/lamp_ceiling_off.png')], 88, 0)
add('lamp_broken', [small(PX + 'c/lamp_ceiling_broken.png')], 88, 0); add('lamp_burst', anim('lamp_burst', 176), 88, 17); add('lamp_spark', anim('lamp_spark', 176), 88, 17)
add('gauge', [small(PX + 'c/gauge_meter.png')], 0, 0); add('overvolt', [small(PX + 'c/overvolt_meter.png')], 0, 0)
add('panel', [small(PX + 'c/ui_panel.png')], 0, 0); add('screen', [small(PX + 'c/ui_screen.png')], 0, 0)
add('ink_draw', anim('ink_draw', 35)); add('ink_empty', anim('ink_empty', 35))
for n, (x, y) in dict(point=(6, 2), iron=(4, 25), erase=(2, 21), grab=(13, 25), lamp=(9, 8)).items(): add('cur_' + n, [small(PX + f'c/cur_{n}.png')], x, y)
add('press_lamp', anim('press_lamp', 15), 0, 0)
add('charge_bead', anim('charge_bead', 13)); add('cur_iron_hot', anim('cur_iron_hot', 28), 4, 25); add('cur_erase_rub', anim('cur_erase_rub', 28), 2, 21)
add('cur_grab_close', anim('cur_grab_close', 28), 13, 25)

# colour bands: the ceramic skirt under the resistor body, painted per value (real 4-band code)
import bands
DIGIT = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white']
def band_colors(r):
    if r < 10: a = int(round(r * 10)); return [DIGIT[a // 10], DIGIT[a % 10], 'gold', 'gold']
    e = 0
    while r >= 100: r /= 10; e += 1
    a = int(round(r)); return [DIGIT[a // 10], DIGIT[a % 10], DIGIT[e], 'gold']
for r in (1, 2, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30, 40, 50, 60, 75, 100, 200, 10000, 20000, 30000, 50000):
    im = Image.new('RGBA', (96, 40)); bands.shape_ceramic(im, band_colors(r))
    im = im.crop((0, 0, 96, 32)); add(f'skirt_{r}', [im], 48, 13)
    v = im.rotate(-90, expand=True); add(f'v_skirt_{r}', [v], v.width - 1 - 13, 48)

# ---- pack every frame (shelves, 2-dot gaps); equal frames share one place
W = 2048
def pack(name, S):
    items = []; seen = {}
    for n, (frames, ax, ay) in S.items():
        for i, f in enumerate(frames):
            key = (f.size, f.tobytes())
            if key not in seen: seen[key] = None; items.append((f.height, key, f))
    items.sort(key=lambda t: (-t[0], -t[2].width)); x = y = sh = 0
    for h, key, f in items:
        if x + f.width > W: x = 0; y += sh + 2; sh = 0
        seen[key] = (x, y); x += f.width + 2; sh = max(sh, h)
    atlas = Image.new('RGBA', (W, y + sh))
    for _, key, f in items: atlas.paste(f, seen[key])
    atlas.save(OUT + name + '.png', optimize=True); print(name, atlas.size, 'sprites', len(S))
    return {n: dict(f=[[*seen[(f.size, f.tobytes())], f.width, f.height] for f in fr], ax=ax, ay=ay) for n, (fr, ax, ay) in S.items()}
meta = pack('atlas', S); BASE = S

# ---- arcade only (loaded when the arcade opens): ports, special tiles, the bin's lamps, small meters, parts bursting into light
S = {}
for n in ('power_gauge', 'power_appear', 'power_dead', 'power_vanish', 'power_recharge', 'order_timer', 'order_arrive', 'order_urgent', 'order_done',
          'order_miss', 'bonus_warn', 'bonus_appear', 'bonus_idle', 'bonus_flow', 'bonus_award', 'bonus_vanish', 'special_warn', 'forbidden_appear',
          'forbidden_idle', 'forbidden_vanish', 'hotplate_appear', 'hotplate_idle', 'hotplate_vanish', 'probe_appear', 'probe_live', 'probe_ok',
          'probe_vanish', 'life_bar'): add(n, anim(n), 48, 48)
for n in ('trash_count', 'trash_empty', 'trash_recharge'): add(n, anim(n, 73), 0, 0)
add('mini_meter', [small(PX + 'c/mini_meter.png')], 0, 0); add('mini_in', anim('mini_in', 94), 0, 0)
from fxlib import clear_pop
for n in ('res', 'bulb_l1', 'meter', 'rheo', 'sw_closed'):
    for v in ('', 'v_'):
        (part, *_), ax, ay = BASE[v + n]; add('pop_' + v + n, clear_pop(part), ax + 24, ay + 24)
json.dump(dict(frames=pack('arcade', S), fx={}), open(OUT + 'arcade.json', 'w'), separators=(',', ':'))
S = BASE

# ---- big effects as grids
FX = dict(clear_grade1=480, clear_grade2=480, clear_grade3=480, clear_grade4=480, overload_blast=320)
fx = {}
for n, w in FX.items():
    fr = anim(n, w); cols = 4 if w > 400 else 6; h = fr[0].height
    g = Image.new('RGBA', (w * cols, h * -(-len(fr) // cols)))
    for i, f in enumerate(fr): g.paste(f, (i % cols * w, i // cols * h))
    g.quantize(128, method=Image.Quantize.FASTOCTREE).save(OUT + f'fx/{n}.png', optimize=True); fx[n] = dict(w=w, h=h, n=len(fr), cols=cols)
json.dump(dict(frames=meta, fx=fx), open(OUT + 'atlas.json', 'w'), separators=(',', ':'))

# ---- pieces for the DOM screens
for n in ('ui_panel', 'btn_menu', 'btn_menu_on', 'btn_menu_down', 'star_off', 'star_on', 'pause_box'): small(PX + f'c/{n}.png').save(OUT + f'ui/{n}.png')
for n in ('star_earn', 'banner_drop', 'banner_hot', 'pause_in', 'pause_idle', 'pause_out', 'goal_done_current') + tuple(
        f'goal_{s}_{k}' for s in ('idle', 'hold') for k in ('lit', 'current', 'voltage', 'resistance', 'galvo', 'answer', 'waveform')):
    small(AN + n + '.png').save(OUT + f'ui/{n}.png', optimize=True)
# front screens: menu, stage select, concept cards, explanation tags, settings
def ui(n, im, colors=0):
    if colors: im = im.quantize(colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    im.save(OUT + f'ui/{n}.png', optimize=True)
ui('menu_loop', Image.open(AN + 'menu_loop.png').convert('RGBA'), 96)
ui('title_idle', small(AN + 'title_idle.png'), 96); ui('step_lamp', small(AN + 'step_lamp.png'))
for n in ('wire', 'erase', 'place', 'confirm', 'switch', 'discard', 'hurry', 'rotate', 'move', 'rheo', 'cap'):
    for k in ('pc', 'touch'): ui(f'how_{n}_{k}', small(AN + f'how_{n}_{k}.png'), 48)
for n in ('boss_1', 'boss_2'):
    for k in ('dark', 'wake', 'loop', 'face', 'weak', 'hit', 'die'): ui(f'{n}_{k}', Image.open(AN + f'{n}_{k}.png').convert('RGBA'), 96)
ui('hazard', Image.open(AN + 'hazard.png').convert('RGBA'))
for n in ('logo_idle', 'btn_select', 'plate_states', 'plate_select', 'plate_unlock', 'note_pop', 'note_idle', 'set_panel_idle', 'set_key_glow',
          'set_fader_lit', 'set_fader_cap_hold', 'set_toggle_turn_on', 'set_toggle_turn_off', 'set_toggle_glow'): ui(n, small(AN + n + '.png'), 128 if n == 'logo_idle' else 0)
for n in ('bg_menu', 'padlock', 'set_panel', 'set_key', 'set_fader', 'set_fader_cap', 'set_toggle'): ui(n, small(PX + f'c/{n}.png'))
# phone: touch buttons, the ink tube of the left console
for k in ('wire', 'erase', 'rotate', 'pause'):
    for st in ('idle', 'on', 'press'): ui(f'touch_{st}_{k}', small(AN + f'touch_{st}_{k}.png'))
for n in ('ink_draw', 'ink_empty'): ui(n, small(AN + n + '.png'))
# chapter 2: waveform glass and its printed snapshot, the rheostat slider, the WHEATSTONE BALANCED cut-in
for n in ('scope_glass', 'printout', 'rheo_slider', 'rheo_thumb'): ui(n, small(PX + f'c/{n}.png'))
for n in ('scope_on', 'rheo_slider_open', 'rheo_thumb_hold'): ui(n, small(AN + n + '.png'))
for n in ('cutin_in', 'cutin_loop', 'cutin_out'): ui(n, Image.open(AN + n + '.png').convert('RGBA'), 96)
for n in sorted(os.listdir(PX + 'b')):
    if n.startswith('concept_'): ui(n[:-4], small(PX + 'b/' + n))
print('anchors', {n: (a, b) for n, (_, a, b) in S.items() if n in ('res', 'res_l1', 'v_res_l1', 'bulb_dark', 'bulb_l1', 'v_batt_down', 'batt_short', 'switch_arc_1', 'switch_open', 'meter')})
