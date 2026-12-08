"""Sonido y música de Sacred Gold -> OGG para el juego.

Efectos: sound.pak (WAV PCM o IMA ADPCM) elegidos a través de los perfiles de sndProfiles.pak.
Cada perfil (nombre de 32 bytes) tiene, desde +0x48, ranuras de 8 índices u16 de sound.pak
(variantes de un mismo sonido). En las criaturas, ranura 0 = ataque, 1 = dolor, 2 = muerte.

Música: los MP3 originales de la carpeta mp3/ convertidos a OGG.

Uso: python3 -I audio.py <carpeta de Sacred> <salida assets/sacred/audio>
Requiere ffmpeg. Se puede retomar: salta lo que ya existe.
"""
import os
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pak import Pak  # noqa: E402

# nombre en el juego -> (perfil, ranura, nº máx. de variantes)
SFX = {
    'golpe_aire': ('woosh_2h', 0, 4),
    'golpe_puno': ('brass_knuckles', 0, 4),
    'golpe_arma': ('sword', 0, 4),
    'golpe_fuerte': ('sword', 1, 3),
    'heroe_grito': ('gladiator_snd_1', 0, 3),
    'heroe_dolor': ('gladiator_snd_1', 1, 3),
    'lobo_ataque': ('animal_wolf_snd', 0, 2),
    'lobo_dolor': ('animal_wolf_snd', 1, 2),
    'lobo_muerte': ('animal_wolf_snd', 2, 1),
    'zombi_ataque': ('zombie01_snd', 0, 2),
    'zombi_dolor': ('zombie01_snd', 1, 2),
    'zombi_muerte': ('zombie01_snd', 2, 2),
    'esqueleto_ataque': ('skeletons', 0, 2),
    'esqueleto_dolor': ('skeletons', 1, 2),
    'esqueleto_muerte': ('skeletons', 2, 2),
    'orco_ataque': ('another orc', 0, 2),
    'orco_dolor': ('another orc', 1, 2),
    'orco_muerte': ('another orc', 2, 2),
    'ogro_ataque': ('ogre_cloth', 0, 2),
    'ogro_dolor': ('ogre_cloth', 1, 2),
    'ogro_muerte': ('ogre_cloth', 2, 2),
}

MUSIC = {
    'menu': 'MUSIC_MENU.mp3',
    'lucha1': 'MUSIC_FIGHT01.mp3',
    'lucha2': 'MUSIC_FIGHT02.mp3',
    'lucha3': 'MUSIC_FIGHT05.mp3',
    'muerte': 'MUSIC_DEATH.mp3',
    'nivel': 'Jingle_Fanfare01.mp3',
    'runa': 'Jingle_Air.mp3',
}


def profile_slots(data, name):
    i = data.find(name.encode() + b'\0')
    if i < 0:
        raise KeyError(name)
    vals = struct.unpack_from('<%dH' % ((0xB8 - 0x48) // 2), data, i + 0x48)
    slots = [vals[k:k + 8] for k in range(0, len(vals), 8)]
    return [s for s in slots if any(s)]


def to_ogg(src, dst, quality=4, mono=True):
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src]
    if mono:
        cmd += ['-ac', '1']
    cmd += ['-c:a', 'libvorbis', '-q:a', str(quality), dst]
    subprocess.run(cmd, check=True)


def main():
    root, out = sys.argv[1], sys.argv[2]
    sfx_dir = os.path.join(out, 'sfx')
    mus_dir = os.path.join(out, 'music')
    os.makedirs(sfx_dir, exist_ok=True)
    os.makedirs(mus_dir, exist_ok=True)
    prof = open(os.path.join(root, 'PAK', 'sndProfiles.pak'), 'rb').read()
    snd = Pak(os.path.join(root, 'PAK', 'sound.pak'))
    manifest = {}
    for name, (pname, slot, nmax) in SFX.items():
        ids = []
        for v in profile_slots(prof, pname)[slot]:
            if v and v not in ids:
                ids.append(v)
        files = []
        for k, sid in enumerate(ids[:nmax]):
            dst = os.path.join(sfx_dir, '%s_%d.ogg' % (name, k))
            if not os.path.exists(dst):
                tmp = '/tmp/_snd_%d.wav' % sid
                open(tmp, 'wb').write(snd.read(sid))
                to_ogg(tmp, dst, quality=3)
            files.append(os.path.basename(dst))
        manifest[name] = files
        print(name, files, flush=True)
    for name, src in MUSIC.items():
        dst = os.path.join(mus_dir, name + '.ogg')
        if not os.path.exists(dst):
            to_ogg(os.path.join(root, 'mp3', src), dst, quality=3, mono=False)
        print(name, flush=True)
    import json
    with open(os.path.join(out, 'sfx.json'), 'w') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
