"""
What every sound effect of the game is made of (see build_sounds.py for the engine and L()).

Direction: real things, recorded. Weight before brightness: a sound carries a low or middle body and only a little top, so nothing
rings like a synthesised bell. No tones, sweeps or chimes in the menus: just switches and wood.
"""
from build_sounds import L, decay

# name: (opengameart.org page, author, [files]). All CC0.
PACKS = {
    'firearms': ('the-free-firearm-sound-library', 'Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney', ['Prepared%20SFX%20Library.7z']),
    'shotreload': ('shotgun-reload-sound-effects', 'zer0_sol', ['shotgunsounds.zip']),
    'gunreload': ('handgun-reload-sound-effect', 'zer0_sol', ['reload.wav']),
    'break75': ('75-cc0-breaking-falling-hit-sfx', 'rubberduck', ['sfx_breaking_and_falling.zip']),
    'metalwood': ('100-cc0-metal-and-wood-sfx', 'rubberduck', ['100-CC0-wood-metal-SFX.zip']),
    'sfx1': ('100-cc0-sfx', 'rubberduck', ['100-CC0-SFX_0.zip']),
    'sfx2': ('100-cc0-sfx-2', 'rubberduck', ['sfx_100_v2.zip']),
    'rpg80': ('80-cc0-rpg-sfx', 'rubberduck', ['80-CC0-RPG-SFX_0.zip']),
    'bang25': ('25-cc0-bang-firework-sfx', 'rubberduck', ['25-CC0-bang-sfx.zip']),
    'clickety': ('87-clickety-clips', 'OwlishMedia', ['Click_Clips.zip']),
    'owl202': ('202-more-sound-effects', 'OwlishMedia', ['MoreSounds.zip']),
    'rpgk': ('50-rpg-sound-effects', 'Kenney', ['RPGsounds_Kenney.zip']),
    'sword1': ('20-sword-sound-effects-attacks-and-clashes', 'StarNinjas', ['sword_-_starninjas_1.zip']),
    'swishes': ('swishes-sound-pack', 'artisticdude', ['swishes.zip']),
    'punch37': ('37-hitspunches', 'Independent.nu', ['independent_nu_ljudbank-hits_and_punches.7z']),
    'towelbody': ('40-wet-towel-clubpoundhitattack-sounds', 'qubodup', ['wet_towel_on_body.7z']),
    'towelfloor': ('12-wet-towel-hittingfallingpunching-floor-sounds', 'qubodup', ['wet_towel_on_floor.7z']),
    'wobble': ('wood-wobbling-rattling', 'qubodup', ['qubodup-wobble.7z']),
    'metalint': ('metal-interactions', 'qubodup', ['metal_interactions.7z']),
    'accessory': ('fantasy-accessory-sfx-library', 'Vehicle', ['accessory.zip']),
    'steam': ('steam-release-sounds', 'bart', ['steam_hisses.zip']),
    'winch': ('chain-winch-sounds', 'bart', ['winch.zip']),
    'dspring': ('spring-sounds', 'bart', ['door_springs.7z']),
    'workshop': ('68-workshop-sounds', 'bart', ['workshop.7z']),
    'tesla': ('electricity-sound-effects-0', 'BMacZero', ['continuousspark.wav', 'spark.wav']),
    'mech': ('mechanical-sounds', 'BMacZero', ['clank1.wav', 'lightclunk1.wav', 'lightclunk2.wav', 'rattle1.wav', 'squeakyclick1.wav',
                                              'squeakyclick2.wav', 'mechanical1.wav', 'mechanical2.wav', 'typewriter.wav']),
    'clink': ('metal-impact-sounds', 'BMacZero', ['bing1.wav', 'bong1.wav', 'clink2.wav', 'clink3.wav', 'thud3.wav']),
    'breaker': ('sfx-circuit-breaker', 'CleytonKauffman', ['Circuit%20Breaker.zip']),
    'fantozzi': ('fantozzis-footsteps-grasssand-stone', 'Fantozzi', ['Fantozzi-footsteps.7z']),
    'thunder': ('rain-long-thunder', 'WuxiaScrub', ['rain-thunder.ogg']),
    'generator': ('generator-loop', 'YCbCr', ['loop_generator_1.mp3']),
    'land': ('jump-landing-sound', 'MentalSanityOff', ['jumpland.wav']),
    'heart': ('heartbeat-single-sound', 'Independent.nu', ['heartbeat.mp3_.flac']),
    'bellding': ('bell-dingschimes', 'PWL', ['bell_ding1.wav', 'bell_ding3.wav']),
}

SOUNDS = {}

STEREO = set('''pistol_fire glock_fire rifle_fire smg_fire shotgun_fire drum_fire sniper_fire rail_fire rocket_fire gale_fire bow_fire
sword_swing sword_lunge sword_hit arc_start arc_overheat arc_burst gale_reflect kill_confirm ringout hurt death bot_death pickup_weapon
explosion charge_blast vortex_deploy vortex_collapse static_burst smoke_pop thunder_near thunder_far jumppad spawn
match_start match_end tier_up tier_down hill_move hill_capture hill_lost hill_contested hill_tick'''.split())


def snd(name, loud, n=1, **o):
    """Registers `build(v)` -> layers for variation v. loud = dB of the loudest 60 ms; o: hp, lp, eq, body, max, loop, xf, flat;
    stereo is on for the sounds named in STEREO (the others are placed in 3D and stay mono)."""
    def reg(build):
        SOUNDS[name] = dict(loud=loud, n=n, o=dict(o, stereo=name in STEREO), build=build)
        return build
    return reg


def one(name, loud, variants, **o):
    """Shorthand: a list of variations, each a list of layers built on demand."""
    snd(name, loud, len(variants), **o)(lambda v: variants[v]())


def ring(items, v, k=0):
    return items[(v + k) % len(items)]


W = 'workshop/workshop - '

# ================================================================== guns: real shots, close microphone + the open-air tail

def gun(close, far, v, t20, rate=1.0, tail=-8, d=0.5, td=None, low=4, power=0.6):
    layers = [L('firearms/' + close, shot=v, d=d, rate=rate, eq=[(180, low)]), L('firearms/' + far, g=tail, shot=v, d=td or d, rate=rate, eq=[(180, low)])]
    return decay(layers, max(d, td or 0), t20, power)


@snd('pistol_fire', -5.8, 3, eq=[(130, 4), (-2200, 4)], max=1.1)
def _(v):   # .45 pistol, slowed into a hand cannon
    return gun('A_42P', 'A_34P', v, 0.24, [0.8, 0.8, 0.84][v], -6, 1.0) + [L('bang25/cannon_02', -9, d=0.6, rate=0.9, lp=500)]


@snd('glock_fire', -8.6, 4, max=0.5)
def _(v):   # Walther PPQ / Bersa
    return gun(ring(['X_31P', 'F_47P'], v), ring(['F_41P', 'R_30P'], v), v // 2, 0.1, [1, 1, 1.04, 0.97][v], -14, 0.42, low=3)


@snd('rifle_fire', -8.2, 4, max=0.5)
def _(v):   # AK-47, single shots
    return gun('C_28P', 'D_24P', v, 0.125, 1 - 0.015 * (v % 2), -14, 0.45, low=4)


@snd('smg_fire', -8.8, 4, max=0.36)
def _(v):   # PPSh, single shots
    return gun('P_30P', 'D_24P', v, 0.08, 1.03, -16, 0.3, low=2)


@snd('shotgun_fire', -5.2, 2, eq=[(120, 2), (-1800, 6)], max=1.5)
def _(v):   # Mossberg
    return gun('N_30P', 'N_26P', v, 0.3, 0.9, -5, 1.4) + [L('bang25/cannon_01', -11, d=0.7, rate=0.85, lp=420)]


@snd('drum_fire', -6.6, 3, eq=[(140, 3)], max=0.8)
def _(v):   # Model 12 / Nova, then the drum clunking round a notch
    return gun(ring(['K_22P', 'O_21P'], v), 'O_17P', v // 2, 0.17, 0.95, -10, 0.6) + [L('sfx1/metal_03', -15, at=0.09, d=0.2, rate=1.1)]


@snd('sniper_fire', -5.6, 2, eq=[(110, 4), (-2000, 5)], max=2.6)
def _(v):   # Mosin-Nagant with its echo
    return gun('M_21P', 'M_26P', v, 0.42, 0.92, -4, 0.9, td=2.6, power=0.55) + [L('bang25/cannon_02', -12, d=1.4, rate=0.7, lp=380)]


@snd('rail_fire', -6.6, 2, eq=[(120, 4)], max=1.6)
def _(v):   # .300 rifle, a breaker slamming and a real spark
    return gun('T_27P', 'W_24P', v, 0.3, 0.85, -6, 1.4) + [L('breaker/switch off', -6, d=0.3, rate=0.6), L('tesla/spark', -10, d=0.25, rate=0.8),
                                                    L('metalwood/metal_slam_01', -7, d=0.5, rate=0.75)]


@snd('rocket_fire', -6, 2, eq=[(140, 3)], max=1.7)
def _(v):
    return decay([L(ring(['bang25/cannon_01', 'bang25/cannon_02'], v), 0, d=1.2, rate=0.72), L('bang25/bang_09', -8, d=0.8, rate=0.7, lp=2500),
            L('steam/steam hisses - Marker #1', -8, at=0.04, d=1.3, rate=0.45, lp=3800, a=0.03, out=0.6), L('metalwood/metal_slam_01', -12, d=0.4)], 1.7, 0.7, 0.7)


@snd('gale_fire', -6, 2, body=0.25, eq=[(130, 4)], max=0.95)
def _(v):   # a big soft thump of air
    return [L(ring(['bang25/cannon_04', 'bang25/bang_07'], v), 0, d=0.7, rate=0.55, lp=1800), L('swishes/swish-9', -3, d=0.5, rate=0.45),
            L('sfx2/sfx100v2_air_03', -13, at=0.01, d=0.4, rate=0.6, lp=4500), L('sfx1/slam_03', -9, d=0.4, rate=0.8)]


@snd('bow_fire', -9, 3, body=0.12, max=0.7, lp=9000)
def _(v):   # string slap on wood, limbs shivering, the arrow leaving
    return [L(ring(['metalwood/wood_hit_08', 'metalwood/wood_hit_09', 'metalwood/wood_hammer_02'], v), 0, d=0.2, rate=0.9, lp=3500),
            L('wobble/qubodup-wobble2', -5, d=0.4, rate=1.25 + 0.05 * v, lp=2600), L(ring(['swishes/swish-10', 'swishes/swish-11', 'swishes/swish-12'], v), -2, at=0.012, rate=0.8),
            L('rpgk/clothBelt', -14, d=0.14, lp=6000)]


one('sword_swing', -10.6, [
    lambda: [L('swishes/swish-1', 0, rate=0.85, hp=220), L('sword1/sword.4', -15, at=0.03, d=0.35, lp=7000)],
    lambda: [L('swishes/swish-4', 0, rate=0.88, hp=220), L('sword1/sword.6', -15, at=0.03, d=0.35, lp=7000)],
    lambda: [L('swishes/swish-7', 0, rate=0.92, hp=220), L('sword1/sword.3', -16, at=0.03, d=0.35, lp=7000)]], max=0.45)

# ---- Tempest: a real spark generator
SPARK = 'tesla/continuousspark'


def crackle(dur, g=0, rate=1.0, t0=0.0, lp=9000):
    """The 0.2 s spark recording laid end to end at changing speeds."""
    out, t, k = [], t0, 0
    while t < t0 + dur:
        r = rate * [1, 0.86, 1.07, 0.93, 1.13, 0.8][k % 6]
        out.append(L(SPARK, g - [0, 2, 1, 3, 0, 2][k % 6], at=t, t=0.01 * (k % 3), d=0.19 / 1.0, rate=r, lp=lp, a=0.004, out=0.02))
        t += 0.15
        k += 1
    return out


one('arc_start', -10, [lambda: [L('tesla/spark', 0, d=0.2, rate=0.85, lp=9000), L('breaker/switch on', -4, d=0.2, rate=0.8)] + crackle(0.15, -4, 0.9, 0.05),
                       lambda: [L('tesla/spark', 0, d=0.2, rate=0.95, lp=9000), L('breaker/switch on', -4, d=0.2, rate=0.9)] + crackle(0.15, -4, 1, 0.05)], max=0.34)
snd('arc_loop', -11.5, loop=0.75, flat=0.5, eq=[(300, 3)])(lambda v: crackle(1.2, 0, 0.85, 0, 8000) + [L('generator/loop_generator_1', -4, t=1, d=1.2, rate=1.6)])
one('arc_end', -13, [lambda: [L('breaker/switch off', 0, d=0.25), L(SPARK, -6, d=0.1, lp=8000)], lambda: [L('breaker/switch off', 0, d=0.25, rate=0.9), L(SPARK, -7, d=0.08, rate=0.9, lp=8000)]], max=0.35)
one('arc_overheat', -10.8, [lambda: [L('tesla/spark', 0, rate=0.6, lp=8000), L('metalwood/metal_slam_01', 0, d=0.5), L('steam/steam hisses - Marker #2', -5, at=0.05, d=1.3, rate=0.6, lp=6000, a=0.02, out=0.7)],
                           lambda: [L('tesla/spark', 0, rate=0.7, lp=8000), L('metalwood/metal_slam_01', 0, d=0.5, rate=0.9), L('steam/steam hisses - Marker #4', -5, at=0.05, d=1.3, rate=0.6, lp=6000, a=0.02, out=0.7)]], max=1.4)
one('arc_zap', -15, [lambda: [L('tesla/spark', 0, d=0.16, lp=8000)], lambda: [L('tesla/spark', 0, d=0.16, rate=0.85, lp=8000)], lambda: [L(SPARK, 0, d=0.14, rate=0.9, lp=8000)]], max=0.2)
one('arc_burst', -14, [lambda: [L('tesla/spark', 0, d=0.2, rate=0.8, lp=8000)] + crackle(0.3, -2, 0.9), lambda: [L('tesla/spark', 0, d=0.2, rate=0.7, lp=8000)] + crackle(0.3, -2, 0.8)], max=0.42)
one('arc_vent', -11.2, [lambda: [L('breaker/switch off', -3, d=0.2), L('steam/steam hisses - Marker #3', 0, at=0.03, d=0.8, rate=0.7, lp=7000, out=0.5)],
                       lambda: [L('breaker/switch off', -3, d=0.2, rate=0.9), L('steam/steam hisses - Marker #1', 0, at=0.03, d=0.8, rate=0.7, lp=7000, out=0.5)]], max=0.9)
one('shock_hit', -11.5, [lambda: [L('tesla/spark', 0, d=0.16, lp=8000), L('sfx1/metal_03', -3, d=0.18)], lambda: [L(SPARK, 0, d=0.16, lp=8000), L('sfx1/metal_10', -3, d=0.18)],
                        lambda: [L('tesla/spark', 0, d=0.16, rate=0.85, lp=8000), L('sfx1/metal_07', -3, d=0.18)]], max=0.28)
snd('rail_charge', -8, loop=0.75)(lambda v: [L('sfx2/sfx100v2_loop_machine_04', 0, t=1, d=1.2, lp=3500), L('generator/loop_generator_1', -2, t=1, d=1.2, rate=1.9)] + crackle(1.2, -15, 0.8))
one('rail_ready', -10, [lambda: [L('breaker/switch on', 0, d=0.25, rate=0.8), L('mech/lightclunk2', -4, d=0.2)]], max=0.26)

# ---- Kestrel, Ion Blade, Gale
snd('bow_draw', -14, loop=0.8, flat=0.5, lp=4000)(lambda v: [L('rpgk/creak2', 0, d=0.62, rate=0.75, lp=3500), L('rpgk/creak1', -3, at=0.4, d=0.62, rate=0.7, lp=3500), L('rpgk/clothBelt2', -10, d=1.1, rate=0.7, lp=4000)])
one('bow_ready', -16, [lambda: [L('clickety/click27', 0, d=0.1), L('clickety/click21', -9, at=0.008, d=0.08)]], max=0.2)
one('sword_clash', -14, [lambda: [L('break75/bfh1_metal_hit_03', 0, d=0.35, lp=8000), L('sword1/sword.7', -9, d=0.35, lp=8000)], lambda: [L('break75/bfh1_metal_hit_02', 0, d=0.35), L('sword1/sword.8', -9, d=0.35, lp=8000)],
                         lambda: [L('break75/bfh1_metal_hit_06', 0, d=0.35), L('sword1/sword.5', -9, d=0.35, lp=8000)]], max=0.4)
one('sword_lunge', -10.7, [lambda: [L('swishes/swish-9', 0, rate=0.6, hp=160), L('swishes/swish-3', 0, at=0.08, rate=0.65, hp=160), L('sword1/sword.10', -14, at=0.05, d=0.5, lp=7000)],
                           lambda: [L('swishes/swish-2', 0, rate=0.6, hp=160), L('swishes/swish-8', 0, at=0.09, rate=0.65, hp=160), L('sword1/sword.9', -14, at=0.05, d=0.5, lp=7000)]], max=0.7)
snd('sword_hum', -9, loop=0.8)(lambda v: [L('generator/loop_generator_1', 0, t=2, d=1.2, rate=1.35), L('sfx2/sfx100v2_loop_machine_01', -8, t=1, d=1.2, rate=1.2, lp=900)])
one('sword_hit', -9.5, [lambda: [L('break75/bfh1_metal_hit_02', 0, d=0.4), L('punch37/hit28', -2, d=0.3), L('rpgk/knifeSlice', -9, d=0.4, lp=7000)],
                        lambda: [L('break75/bfh1_metal_hit_06', 0, d=0.35), L('punch37/hit27', -2, d=0.3), L('rpgk/knifeSlice2', -9, d=0.4, lp=7000)],
                        lambda: [L('sfx2/sfx100v2_metal_hit_01', 0, d=0.45), L('punch37/hit29', -2, d=0.3), L('rpgk/knifeSlice', -9, d=0.4, rate=0.9, lp=7000)]], max=0.55)
one('gale_reflect', -10.2, [lambda: [L('clink/bong1', 0, d=0.5, hold=0.12), L('swishes/swish-9', -2, rate=0.5), L('metalwood/metal_sheet_05', -5, d=0.3)],
                            lambda: [L('clink/bong1', 0, d=0.5, rate=0.9, hold=0.12), L('swishes/swish-7', -2, rate=0.5), L('metalwood/metal_sheet_05', -5, d=0.3, rate=0.9)]], max=0.5)
snd('rocket_loop', -10, loop=0.7, flat=0.7, eq=[(250, 4)])(lambda v: [L('bang25/fw_loop', -8, t=3, d=1.2, rate=0.6, lp=3000), L('steam/steam hisses - Marker #1', -3, t=0.12, d=1.1, rate=0.42, lp=2600), L('sfx2/sfx100v2_loop_highway', 0, t=4, d=1.2, rate=0.5)])

# ================================================================== hits: short, dry, mid-heavy
one('hitmarker', -14.5, [lambda: [L('break75/bfh1_hit_08', 0, d=0.07, hold=0.025, lp=4500), L('clickety/click28', -1, d=0.05), L('clickety/click21', -7, d=0.05)],
                         lambda: [L('metalwood/wood_hit_05', 0, d=0.07, hold=0.025, lp=4500), L('clickety/click28', -1, d=0.05), L('clickety/click21', -7, d=0.05, rate=1.05)],
                         lambda: [L('break75/bfh1_hit_08', 0, d=0.07, rate=0.94, hold=0.025, lp=4500), L('clickety/click28', -1, d=0.05, rate=0.95), L('clickety/click21', -7, d=0.05, rate=0.95)]], max=0.09, hp=120)
one('headshot', -11.5, [lambda: [L('break75/bfh1_hit_06', 0, d=0.16, hold=0.07, lp=6000), L('metalwood/wood_cracking_02', -7, d=0.12, rate=0.75, lp=6500), L('break75/bfh1_metal_hit_06', -2, d=0.2, hold=0.07)],
                        lambda: [L('break75/bfh1_hit_06', 0, d=0.16, rate=0.93, hold=0.07, lp=6000), L('metalwood/wood_cracking_04', -7, d=0.12, rate=0.75, lp=6500), L('break75/bfh1_metal_hit_06', -2, d=0.2, rate=0.93, hold=0.07)]], max=0.3, hp=60)
one('kill_confirm', -9.4, [lambda: [L('punch37/hit28', 0, d=0.3, lp=2500), L('metalwood/metal_slam_01', -2, at=0.01, d=0.42), L('break75/bfh1_metal_falling_01', -12, at=0.09, d=0.4, lp=6000)],
                           lambda: [L('punch37/hit27', 0, d=0.3, lp=2500), L('metalwood/metal_slam_01', -2, at=0.01, d=0.42, rate=0.94), L('break75/bfh1_metal_falling_02', -12, at=0.09, d=0.4, lp=6000)]], max=0.55, body=0.1)
one('ringout', -9, [lambda: [L('swishes/swish-9', 0, rate=0.42, hp=120), L('land/jumpland', 0, at=0.5, d=0.4, rate=0.7), L('sfx1/metal_12', -7, at=0.5, d=0.6, rate=0.7, lp=2500)]], max=1.2)
one('hurt', -8, [lambda: [L('punch37/hit13', 0, d=0.3, lp=4000), L('towelbody/wet_towel_on_body-04', -3, d=0.25, lp=4000)], lambda: [L('punch37/hit15', 0, d=0.3, lp=4000), L('towelbody/wet_towel_on_body-06', -3, d=0.25, lp=4000)],
                 lambda: [L('punch37/hit03', 0, d=0.3, lp=4000), L('towelbody/wet_towel_on_body-34', -3, d=0.25, lp=4000)]], max=0.38)
one('melee_hit', -8.5, [lambda: [L('punch37/hit30', 0, d=0.3), L('sfx1/metal_09', -3, d=0.35)], lambda: [L('punch37/hit31', 0, d=0.3), L('sfx1/metal_06', -3, d=0.35)], lambda: [L('punch37/hit28', 0, d=0.3), L('sfx1/metal_01', -3, d=0.35)]], max=0.45, lp=8000)
one('arrow_hit', -10, [lambda: [L('metalwood/wood_hammer_01', 0, d=0.14), L('wobble/qubodup-wobble1', -5, at=0.004, t=None, d=0.42, rate=1.5, hp=90, lp=3000)], lambda: [L('metalwood/wood_hit_07', 0, d=0.14), L('wobble/qubodup-wobble2', -5, at=0.004, d=0.42, rate=1.6, hp=90, lp=3000)],
                       lambda: [L('metalwood/wood_hit_08', 0, d=0.14), L('wobble/qubodup-wobble1', -5, at=0.004, d=0.42, rate=1.7, hp=90, lp=3000)]], max=0.5)

one('impact_metal', -11.5, [lambda k=k, r=r: [L(k, 0, d=0.4, rate=r, lp=7500), L('break75/bfh1_metal_hit_04', -4, d=0.2)] for k, r in
                            [('break75/bfh1_metal_hit_02', 1), ('sfx2/sfx100v2_metal_hit_01', 1.1), ('metalwood/metal_hit_03', 1), ('metalwood/metal_sheet_05', 1.1)]], max=0.5)
one('impact_concrete', -13, [lambda k=k: [L(k, 0, d=0.35, lp=7000), L('metalwood/wood_hit_08', -4, d=0.1, lp=1500)] for k in ['break75/bfh1_rock_breaking_01', 'break75/bfh1_rock_falling_01', 'break75/bfh1_rock_falling_08', 'break75/bfh1_hit_03']], max=0.42)
one('impact_stone', -13.5, [lambda k=k: [L(k, 0, d=0.4, rate=0.85, lp=7000), L('break75/bfh1_hit_08', -3, d=0.1)] for k in ['break75/bfh1_rock_hit_01', 'rpg80/stones_04', 'break75/bfh1_rock_breaking_03', 'rpg80/stones_01']], max=0.42)
one('impact_wood', -11.5, [lambda k=k, c=c: [L(k, 0, d=0.22), L(c, -9, d=0.18, lp=7000)] for k, c in
                           [('metalwood/wood_hit_04', 'metalwood/wood_cracking_02'), ('metalwood/wood_hammer_01', 'metalwood/wood_cracking_03'), ('metalwood/wood_hit_08', 'metalwood/wood_cracking_04'), ('sfx2/sfx100v2_wood_hit_03', 'break75/bfh1_wood_breaking_04')]], max=0.32)
one('impact_dirt', -10.5, [lambda k=k, s=s: [L(k, 0, d=0.2, lp=1600), L(s, -5, d=0.3, lp=4000)] for k, s in [('towelfloor/wet_towel_on_floor-03', 'fantozzi/Fantozzi-SandL1'), ('towelfloor/wet_towel_on_floor-08', 'fantozzi/Fantozzi-SandR1'), ('towelfloor/wet_towel_on_floor-09', 'fantozzi/Fantozzi-SandR2')]], max=0.34)
one('impact_sand', -12, [lambda k=k: [L(k, 0, d=0.3, rate=0.9, lp=6000), L('towelfloor/wet_towel_on_floor-10', -6, d=0.15, lp=900)] for k in ['fantozzi/Fantozzi-SandL2', 'fantozzi/Fantozzi-SandR3', 'fantozzi/Fantozzi-SandL3']], max=0.34)
one('impact_glass', -14.5, [lambda k=k, r=r: [L(k, 0, d=0.7, rate=0.85), L(r, -6, at=0.08, d=0.6, rate=0.9), L('break75/bfh1_hit_08', -4, d=0.1)] for k, r in
                            [('break75/bfh1_glass_breaking_01', 'break75/bfh1_glass_falling_02'), ('break75/bfh1_glass_breaking_03', 'break75/bfh1_glass_falling_01'), ('break75/bfh1_glass_breaking_05', 'break75/bfh1_glass_falling_04')]], max=0.8, lp=9000)
one('impact_grass', -12.5, [lambda k=k: [L(k, -1, d=0.2, rate=1.1, lp=5000), L('towelfloor/wet_towel_on_floor-08', 0, d=0.13, lp=900)] for k in ['fantozzi/Fantozzi-SandR1', 'fantozzi/Fantozzi-SandL1', 'fantozzi/Fantozzi-SandR2']], max=0.26)
one('impact_energy', -12, [lambda k=k: [L('sfx1/pot_02', 0, d=0.25, hold=0.08), L(k, -2, d=0.18, rate=0.9, lp=8000)] for k in ['tesla/spark', SPARK, 'tesla/spark']], max=0.36)
one('impact_robot', -12, [lambda k=k: [L(k, 0, d=0.3, rate=1.15), L('break75/bfh1_metal_hit_04', -2, d=0.18)] for k in ['sfx1/metal_03', 'sfx1/metal_09', 'sfx1/metal_10', 'sfx1/metal_06']], max=0.36, lp=8000)
one('splat', -7, [lambda: [L('towelfloor/wet_towel_on_floor-01', 0, d=0.35, rate=0.8), L('sfx1/slam_03', -2, d=0.35, rate=0.85), L('sfx1/metal_08', -7, d=0.4)],
                  lambda: [L('towelfloor/wet_towel_on_floor-04', 0, d=0.35, rate=0.8), L('sfx1/slam_02', -2, d=0.35, rate=0.85), L('sfx1/metal_12', -7, d=0.4)]], max=0.42)

# ================================================================== deaths
one('death', -7.5, [lambda: [L('punch37/hit02', 0, d=0.5), L('towelbody/wet_towel_on_body-34', -5, d=0.3, lp=3500), L('rpgk/dropLeather', 0, at=0.36, d=0.35, rate=0.7), L('towelfloor/wet_towel_on_floor-08', -3, at=0.5, d=0.4, rate=0.75),
                            L('sfx1/metal_12', -10, at=0.58, d=0.6, lp=4000), L('heart/heartbeat', -6, at=1.0, d=1.1, rate=0.9)]], max=2.1)
one('bot_death', -6.5, [lambda b=b, m=m, f=f: [L(b, 0, d=0.7, rate=0.85), L(m, -1, at=0.01, d=0.6, rate=0.85), L(f, -8, at=0.22, d=1.1, rate=0.8, lp=6500), L(W + 'loud clatter', -7, at=0.3, d=1.1, lp=6500, out=0.5)] for b, m, f in
                       [('bang25/bang_09', 'metalwood/metal_slam_01', 'metalwood/metal_falling_01'), ('bang25/bang_04', 'sfx1/metal_08', 'break75/bfh1_metal_falling_01'), ('bang25/bang_01', 'sfx1/metal_12', 'break75/bfh1_metal_falling_02')]], max=1.5, body=0.12)

# ================================================================== pickups: things being grabbed
one('pickup_health', -11, [lambda: [L('accessory/bottle-pills-shake-05', 0, d=0.35, rate=0.85, lp=6500), L('rpgk/handleSmallLeather', -3, d=0.3), L('metalwood/wood_close_01', -5, at=0.26, d=0.2)],
                           lambda: [L('accessory/bottle-pills-shake-02', 0, d=0.35, rate=0.85, lp=6500), L('rpgk/handleSmallLeather', -3, d=0.3, rate=0.92), L('metalwood/wood_close_02', -5, at=0.26, d=0.2)]], max=0.55)
one('pickup_armor', -10, [lambda: [L('rpgk/dropLeather', 0, d=0.35, rate=0.9), L('rpgk/clothBelt2', -7, d=0.35, lp=6000), L('sfx1/metal_10', -6, at=0.1, d=0.3), L('mech/lightclunk1', -5, at=0.28, d=0.25)],
                          lambda: [L('rpgk/dropLeather', 0, d=0.35), L('rpgk/clothBelt', -7, d=0.35, lp=6000), L('sfx1/metal_07', -6, at=0.1, d=0.3), L('mech/lightclunk2', -5, at=0.28, d=0.25)]], max=0.6)
one('pickup_ammo', -11.5, [lambda k=k, r=r: [L(k, -2, d=0.22, rate=0.85, lp=7500), L('mech/lightclunk2', 0, at=r, d=0.25), L('rpgk/handleSmallLeather', -7, d=0.3)] for k, r in
                           [('rpg80/item_coins_01', 0.13), ('rpg80/item_coins_02', 0.15), ('rpg80/item_coins_03', 0.12)]], max=0.45)
one('pickup_weapon', -10.5, [lambda: [L('rpgk/handleSmallLeather', -3, d=0.25), L('metalwood/wood_close_01', -2, d=0.2), L('shotreload/Rack', 0, at=0.16, t=0.63, d=0.45, rate=0.72, lp=4200, eq=[(700, 10)])],
                             lambda: [L('rpgk/handleSmallLeather', -3, d=0.25, rate=0.9), L('metalwood/wood_close_02', -2, d=0.2), L('mech/mechanical2', 0, at=0.16, d=0.5, lp=7000)]], max=0.75)
one('pickup_grenade', -11.3, [lambda: [L('sfx1/metal_03', 0, d=0.25, rate=1.1), L('rpgk/handleSmallLeather', -3, at=0.05, d=0.3), L('rpgk/beltHandle1', -12, at=0.1, d=0.2, lp=8000)],
                              lambda: [L('sfx1/metal_10', 0, d=0.25, rate=1.1), L('rpgk/handleSmallLeather', -3, at=0.05, d=0.3, rate=0.92), L('rpgk/beltHandle2', -12, at=0.1, d=0.2, lp=8000)]], max=0.42)

# ================================================================== weapon handling
one('dry_fire', -14, [lambda: [L('clickety/click21', 0, d=0.08), L('mech/lightclunk2', -7, d=0.1)], lambda: [L('clickety/click21', 0, d=0.08, rate=0.93), L('mech/lightclunk2', -7, d=0.1, rate=1.1)]], max=0.14)
one('reload_start', -12.2, [lambda: [L('mech/squeakyclick2', 0, d=0.3, rate=1.1, lp=6000), L('clickety/click71', -3, d=0.1)], lambda: [L('mech/lightclunk1', 0, d=0.3, lp=6000), L('clickety/click72', -3, d=0.1)]], max=0.34)
one('reload_insert', -11, [lambda k=k: [L(k, 0, d=0.22, lp=7000), L('gunreload/reload', -5, at=0.01, t=0.595, d=0.16, rate=0.8, lp=7500), L('clickety/click29', -5, d=0.1)] for k in ['mech/lightclunk2', 'mech/lightclunk1', 'metalwood/misc_08']], max=0.32)
one('reload_end', -11, [lambda r=r, k=k: [L('gunreload/reload', 0, t=1.02, d=0.3, rate=r, lp=4500, eq=[(800, 9)]), L(k, 0, at=0.1, d=0.22, lp=5000)] for r, k in [(0.75, 'mech/lightclunk2'), (0.7, 'mech/lightclunk1'), (0.8, 'mech/lightclunk2')]], max=0.42)
one('pump', -10, [lambda r=r: [L('shotreload/Rack', 0, t=0.63, d=0.45, rate=r, lp=4200, eq=[(700, 10)]), L('metalwood/wood_close_01', -4, d=0.15), L('metalwood/wood_close_02', -3, at=0.19, d=0.2)] for r in (0.78, 0.74, 0.82)], max=0.65)
one('bolt', -11, [lambda r=r: [L('mech/lightclunk1', -2, d=0.2), L('shotreload/Shell in Chamber', 0, at=0.05, t=0.51, d=0.32, rate=r, lp=4800, eq=[(600, 8)]), L('mech/mechanical2', -1, at=0.3, d=0.4, lp=6500), L('mech/lightclunk2', 0, at=0.56, d=0.2)] for r in (0.8, 0.75)], max=0.8)
one('weapon_switch', -13, [lambda k=k, r=r: [L('rpgk/handleSmallLeather', 0, d=0.25, rate=r), L(k, -3, at=0.09, d=0.2, lp=6000)] for k, r in [('mech/lightclunk2', 1), ('mech/lightclunk1', 0.92), ('clickety/click12', 1.05)]], max=0.32)
one('melee_swing', -10.5, [lambda k=k, r=r: [L(k, 0, rate=r, hp=200), L('rpgk/cloth4', -11, d=0.25)] for k, r in [('swishes/swish-2', 0.8), ('swishes/swish-6', 0.82), ('swishes/swish-5', 0.78)]], max=0.4)
one('grenade_pin', -12.5, [lambda: [L('metalwood/metal_spring_01', 0, d=0.35, rate=0.7, lp=7000), L('mech/lightclunk2', -2, at=0.05, d=0.15)], lambda: [L('metalwood/metal_spring_02', 0, d=0.35, rate=0.7, lp=7000), L('mech/lightclunk1', -2, at=0.05, d=0.15)]], max=0.42)
one('grenade_throw', -12, [lambda k=k: [L(k, 0, rate=0.75, hp=180), L('rpgk/cloth4', -4, d=0.3), L('clickety/click12', -8, d=0.12)] for k in ('swishes/swish-4', 'swishes/swish-1', 'swishes/swish-6')], max=0.42)
one('grenade_bounce', -12, [lambda k=k: [L(k, 0, d=0.22, rate=1.15, hold=0.07), L('clickety/click71', -3, d=0.1)] for k in ('sfx1/metal_03', 'sfx1/metal_10', 'sfx1/metal_07')], max=0.3)
one('charge_arm', -12, [lambda: [L('mech/typewriter', 0, d=0.1, lp=6000), L('mech/typewriter', 0, at=0.09, d=0.1, rate=0.9, lp=6000), L('mech/lightclunk2', 0, at=0.17, d=0.15)], lambda: [L('mech/typewriter', 0, d=0.1, rate=0.95, lp=6000), L('mech/typewriter', 0, at=0.09, d=0.1, rate=0.85, lp=6000), L('mech/lightclunk2', 0, at=0.17, d=0.15, rate=0.95)]], max=0.32)

# ================================================================== explosions
AIR = 'sfx2/sfx100v2_air_02'


def boom(v, rate, debris=True, d=2.6):
    k = [('bang25/cannon_01', 'bang25/bang_09', 'break75/bfh1_rock_falling_03'), ('bang25/cannon_02', 'bang25/bang_06', 'rpg80/stones_03')][v % 2]
    out = [L(k[0], 0, d=1.8, rate=rate, eq=[(120, 5)]), L(k[1], -3, d=1.6, rate=rate * 0.9), L('firearms/N_26P', -3, shot=v, d=1.6, rate=0.6, eq=[(150, 4)]), L('sfx2/sfx100v2_thunder_01', -7, at=0.1, d=d, rate=1.1, a=0.05, out=1.2)]
    return out + ([L(k[2], -14, at=0.35, d=1.2, rate=0.8, lp=6000), L(W + 'loud clatter', -17, at=0.5, d=1.2, rate=0.8, lp=5000)] if debris else [])


snd('explosion', -6, 2, max=3.2, eq=[(110, 4)])(lambda v: decay(boom(v, 0.6), 3.2, 0.9, 0.7))
snd('charge_blast', -6, 3, max=1.4, eq=[(110, 4)])(lambda v: decay(boom(v, 0.72 + 0.04 * v, False, 1.2) + [L('swishes/swish-9', -4, rate=0.35)], 1.4, 0.45, 0.7))
snd('static_burst', -7.5, 3, body=0.25, max=1.0)(lambda v: [L('bang25/bang_0' + '159'[v], 0, d=0.8, rate=0.8), L('tesla/spark', 0, d=0.3, rate=0.6, lp=8000)] + crackle(0.5, -6, 0.75, 0.06, 7000))
snd('smoke_pop', -8, 2, max=1.3)(lambda v: [L('sfx1/slam_02', 0, d=0.3, rate=0.9), L(f'steam/steam hisses - Marker #{v + 2}', -3, at=0.02, d=1.2, rate=0.5, lp=5000, a=0.02, out=0.8)])
snd('vortex_deploy', -8, 2, max=0.6)(lambda v: [L('swishes/swish-9', 0, rate=0.32, rev=True), L('sfx1/metal_12', -4, d=0.5, rate=0.6 + 0.05 * v, rev=True, lp=2500), L('mech/lightclunk2', -3, at=0.42, d=0.18)])
snd('vortex_loop', -6, loop=0.9, flat=0.6, eq=[(160, 4)])(lambda v: [L('sfx2/sfx100v2_loop_machine_01', 0, t=1, d=1.3, rate=0.6), L('sfx2/sfx100v2_loop_highway', -3, t=6, d=1.3, rate=0.45), L('sfx2/sfx100v2_air_01', -11, t=0.4, d=1.3, rate=0.6, lp=3000)])
snd('vortex_collapse', -6, 3, max=1.9, eq=[(110, 4)])(lambda v: [L('bang25/cannon_02', -5, d=0.34, rate=0.7, rev=True, lp=2500)] + [(at + 0.3, x) for at, x in decay(boom(v, 0.55, False, 1.4), 1.6, 0.6, 0.7)])
snd('thunder_near', -7.5, 2, max=3.6, body=0.25)(lambda v: [L('firearms/M_26P', -4, shot=v, d=1.8, rate=0.5), L('sfx2/sfx100v2_thunder_01', 0, d=3.6, rate=1.15 - 0.1 * v, a=0.01, out=1.5), L('thunder/rain-thunder', -3, t=21.4 + v * 3, d=3.4, lp=1500, out=1.5)])
snd('thunder_far', -8.5, 2, max=3.8)(lambda v: [L('thunder/rain-thunder', 0, t=[23.5, 28.0][v], d=3.8, rate=0.9, lp=500, a=0.5, out=1.8)])
snd('storm_warning', -11, max=1.4)(lambda v: crackle(1.2, 0, 0.7, 0, 5000) + [L('sfx2/sfx100v2_thunder_01', 2, d=1.4, rate=1, a=0.6, out=0.3), L('generator/loop_generator_1', 0, t=1, d=1.4, rate=2, a=0.7, out=0.2)])

# ================================================================== movement
STEP = ['L1', 'R1', 'L2', 'R2', 'L3', 'R3']
one('footstep', -12.5, [lambda s=s, k=k: [L('fantozzi/Fantozzi-Stone' + s, 0, d=0.26, lp=5500), L('rpgk/footstep0' + str(k), -2, d=0.2)] for k, s in enumerate(STEP[:5])], max=0.28)
one('jump', -10.5, [lambda s=s, c=c: [L('fantozzi/Fantozzi-Stone' + s, -2, d=0.2, rate=1.1, lp=5000), L('rpgk/' + c, 0, d=0.32)] for s, c in [('L1', 'cloth2'), ('R2', 'cloth4'), ('L3', 'cloth1')]], max=0.34)
one('double_jump', -11, [lambda k=k: [L('sfx2/sfx100v2_air_03', -3, d=0.3, rate=0.62, lp=5000), L(k, 0, rate=0.72, hp=140), L('rpgk/cloth2', -4, d=0.3)] for k in ('swishes/swish-3', 'swishes/swish-4', 'swishes/swish-8')], max=0.46)
one('land', -10.5, [lambda s=s: [L('land/jumpland', 0, d=0.3), L('fantozzi/Fantozzi-Stone' + s, -4, d=0.25, lp=5000), L('rpgk/cloth4', -10, d=0.25)] for s in ('R1', 'L2', 'R3')], max=0.34)
one('land_hard', -7, [lambda s=s, r=r: [L('land/jumpland', 0, d=0.45, rate=0.75 * r), L('sfx1/slam_03', -4, d=0.4, rate=0.75), L('fantozzi/Fantozzi-Stone' + s, -5, d=0.3, rate=0.85, lp=5000), L('rpgk/dropLeather', -4, at=0.03, d=0.35)] for s, r in (('R1', 1), ('L2', 0.95), ('R3', 1.05))], max=0.6)
one('wall_jump', -10.5, [lambda s=s, k=k: [L('land/jumpland', -2, d=0.2, rate=1.2), L('fantozzi/Fantozzi-Stone' + s, 0, d=0.25, lp=6000), L(k, -2, at=0.05, rate=0.6)] for s, k in (('L1', 'swishes/swish-4'), ('R1', 'swishes/swish-1'), ('R2', 'swishes/swish-6'))], max=0.42)
one('mantle', -10.5, [lambda c=c, s=s: [L('rpgk/' + c, 0, d=0.4), L('towelbody/wet_towel_on_body-04', -8, d=0.2, lp=2500), L('land/jumpland', -1, at=0.3, d=0.25, rate=1.1), L('fantozzi/Fantozzi-Stone' + s, -5, at=0.31, d=0.25, lp=5000)] for c, s in (('cloth1', 'L1'), ('cloth3', 'R1'), ('cloth2', 'L2'))], max=0.6)
snd('slide', -12, loop=1.0, flat=0.8)(lambda v: [L(W + 'quiet scrape', 0, t=1.0, d=1.5, rate=0.9, lp=3500), L('sfx2/sfx100v2_loop_highway', -2, t=3, d=1.5, rate=0.9), L(W + 'scrape3', -12, t=0.4, d=1.4, rate=0.75, lp=5000)])


@snd('wallrun', -13, loop=1.2, flat=0, xf=0.1)
def _(v):   # quick steps along the wall in moving air
    steps = [L('fantozzi/Fantozzi-Stone' + STEP[i % 6], [0, -2, -1, -3, 0, -2, 0][i], at=0.1 + i * 0.2, d=0.19, rate=1.1, lp=5000) for i in range(6)]
    return steps + [L('sfx2/sfx100v2_loop_highway', -7, t=5, d=1.6, rate=0.7), L('land/jumpland', -9, at=0.1, d=0.2), L('land/jumpland', -9, at=0.7, d=0.2)]


one('grapple_fire', -11, [lambda r=r: [L('sfx1/slam_02', -2, d=0.2, rate=1.2), L('steam/steam hisses - Marker #1', -7, d=0.3, rate=0.6, lp=6000, hold=0.08), L('winch/winch - Marker #7', -3, at=0.05, d=0.4, rate=1.5 * r, lp=6500), L('mech/lightclunk1', 0, d=0.2)] for r in (1, 0.93, 1.07)], max=0.6)
one('grapple_attach', -9.5, [lambda k=k: [L('mech/clank1', 0, d=0.4, rate=0.85, lp=6500), L(k, -1, d=0.35), L('sfx1/slam_04', -3, d=0.2)] for k in ('sfx1/metal_09', 'sfx1/metal_06', 'sfx1/metal_01')], max=0.5)
snd('grapple_reel', -13, loop=0.9, flat=0.8)(lambda v: [L('winch/winch - Marker #9', 0, t=0.3, d=1.4, rate=1.3, lp=6000), L('sfx2/sfx100v2_loop_machine_04', -3, t=1, d=1.4, rate=1.1, lp=2500)])
one('grapple_release', -12, [lambda: [L('mech/lightclunk1', 0, d=0.25), L('winch/winch - Marker #7', -4, at=0.04, d=0.25, rate=1.5, lp=6000)], lambda: [L('mech/lightclunk2', 0, d=0.25), L('winch/winch - Marker #6', -4, at=0.04, d=0.25, rate=1.4, lp=6000)]], max=0.36)
one('jumppad', -9, [lambda r=r: [L('sfx1/slam_03', 0, d=0.35, rate=0.9), L('dspring/door spring - Region #5', -3, d=0.35, rate=0.8 * r), L('swishes/swish-9', 0, at=0.03, rate=0.4), L('sfx2/sfx100v2_air_03', -7, at=0.04, d=0.5, rate=0.5, lp=4500)] for r in (1, 0.92)], max=0.7)
one('spawn', -11, [lambda: [L('swishes/swish-9', -2, rate=0.35), L('rpgk/cloth1', 0, at=0.12, d=0.5), L('mech/lightclunk2', -2, at=0.42, d=0.22), L('rpgk/footstep03', 0, at=0.5, d=0.2)], lambda: [L('swishes/swish-7', -2, rate=0.35), L('rpgk/cloth3', 0, at=0.12, d=0.5), L('mech/lightclunk1', -2, at=0.42, d=0.22), L('rpgk/footstep05', 0, at=0.5, d=0.2)]], max=0.8)

# ================================================================== menus and match signals: switches, wood, one real bell
one('ui_hover', -19, [lambda: [L('clickety/click28', 0, d=0.045, lp=3500)], lambda: [L('clickety/click28', 0, d=0.045, rate=0.95, lp=3500)]], max=0.06)
one('ui_click', -14, [lambda: [L('metalint/metal_button_press1', 0, d=0.16, lp=5500, hold=0.06), L('clickety/click72', -4, d=0.08)], lambda: [L('metalint/metal_button_press2', 0, d=0.16, lp=5500, hold=0.06), L('clickety/click72', -4, d=0.08)]], max=0.2)
BELL = 'bellding/bell_ding1'


def drum(at=0, g=0, rate=1.0, d=0.6):
    """A big soft thud: a slammed door and a body landing, slowed down."""
    return [L('sfx1/slam_03', g, at=at, d=d, rate=0.6 * rate, eq=[(120, 6)], lp=2500), L('land/jumpland', g - 2, at=at, d=d, rate=0.55 * rate, lp=3000)]


one('match_start', -8.5, [lambda: [*drum(0, 0, 0.9, 0.35), *drum(0.3, 1, 0.9, 0.35), *drum(0.6, 2, 0.8, 0.6), L('metalwood/metal_slam_01', -4, at=0.6, d=0.5, rate=0.7), L(BELL, -6, at=0.6, d=1.3, rate=0.7, out=0.8)]], max=2.0)
one('match_end', -8.5, [lambda: [*drum(0, 0, 0.7, 0.8), L('sfx1/gong_02', -3, d=1.6, rate=0.55, out=0.9), L(BELL, -8, at=0.02, d=2.0, rate=0.55, out=1.2)]], max=2.4)
one('tier_up', -10, [lambda: [L('shotreload/Rack', 0, t=0.63, d=0.45, rate=0.78, lp=4200, eq=[(700, 10)]), L('sfx1/slam_04', -1, at=0.2, d=0.2), L(BELL, -8, at=0.24, d=0.6, rate=0.9, out=0.4)]], max=0.9)
one('tier_down', -10, [lambda: [L('mech/squeakyclick2', -4, d=0.3, lp=5000), L('sfx1/slam_03', 0, at=0.12, d=0.4, rate=0.8), L('sfx1/metal_08', -5, at=0.12, d=0.5, rate=0.7, lp=3000)]], max=0.7)
one('hill_move', -9, [lambda: [*drum(0, 0, 0.85, 0.5), *drum(0.22, 0, 0.85, 0.6), L('sfx1/gong_02', -7, at=0.22, d=1.0, rate=0.75, out=0.6)]], max=1.2)
one('hill_capture', -10, [lambda: [L(BELL, 0, d=0.35, rate=0.84, out=0.15), L(BELL, 0, at=0.17, d=0.8, rate=0.84, out=0.5), *drum(0, -3, 1, 0.3)]], max=0.95)
one('hill_lost', -9.5, [lambda: [*drum(0, 0, 0.75, 0.5), L('sfx1/metal_12', -4, d=0.6, rate=0.6, lp=2500), L(BELL, -7, d=0.7, rate=0.5, out=0.4)]], max=0.8)
one('hill_contested', -12, [lambda: [L('metalwood/wood_hammer_02', 0, d=0.14), L('metalwood/wood_hammer_02', 0, at=0.15, d=0.18, rate=0.92)]], max=0.36)
one('hill_tick', -14, [lambda: [L('clickety/click71', 0, d=0.09), L('clickety/click21', -7, d=0.07)]], max=0.14)
