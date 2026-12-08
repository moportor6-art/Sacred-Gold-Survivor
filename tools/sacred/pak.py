"""Lector genérico de los .pak de Sacred Gold.

Formato común (descubierto en la 0.01):
  cabecera de 256 bytes: magia de 3 bytes + versión (1 byte), u32 número de entradas, resto variable
  tabla de entradas desde 0x100, 12 bytes cada una: u32 tipo/flags, u32 offset absoluto, u32 tamaño
  las entradas con tamaño 0 están vacías.

Uso: python3 -I pak.py <archivo.pak> [n=20]   (lista las primeras n entradas)
"""
import struct
import sys


class Pak:
    def __init__(self, path):
        self.path = path
        self.f = open(path, 'rb')
        hdr = self.f.read(256)
        self.magic = hdr[:3].decode('latin1')
        self.version = hdr[3]
        self.count = struct.unpack_from('<I', hdr, 4)[0]
        self.header = hdr
        raw = self.f.read(12 * self.count)
        self.entries = [struct.unpack_from('<III', raw, i * 12) for i in range(self.count)]

    def read(self, i):
        flags, off, size = self.entries[i]
        if size == 0:
            return b''
        self.f.seek(off)
        return self.f.read(size)

    def used(self):
        return [i for i, e in enumerate(self.entries) if e[2]]


if __name__ == '__main__':
    p = Pak(sys.argv[1])
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 20
    print(p.magic, p.version, 'entradas:', p.count, 'usadas:', len(p.used()))
    for i in p.used()[:n]:
        print(i, p.entries[i])
