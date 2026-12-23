"""Static package checks, not an Apple trust or notarization check."""
from pathlib import Path
import hashlib
import json
import plistlib
import struct
from zipfile import ZipFile
import sys

root = Path(__file__).resolve().parent.parent
version = json.loads((root / "package.json").read_text("utf-8"))["version"]
folder = root / "交付" / f"Mac-{version}-预览版"
target = folder / f"TmgMind-{version}-macOS-universal-preview.zip"
assert __debug__, "Run Python without -O"


def digest(data):
    return hashlib.sha256(data).digest()


def verify_slice(image, cpu, info, resources):
    magic, arch, _, kind, count, total = struct.unpack_from("<6I", image)
    assert magic == 0xFEEDFACF and arch == cpu and kind == 2
    offset = 32
    frameworks = []
    signature = None
    minimum = entry = None
    for _ in range(count):
        cmd, size = struct.unpack_from("<2I", image, offset)
        assert size >= 8 and offset + size <= len(image)
        if cmd == 0x1D:  # LC_CODE_SIGNATURE
            pos, length = struct.unpack_from("<2I", image, offset + 8)
            signature = image[pos:pos + length]
        elif cmd == 0x32:  # LC_BUILD_VERSION
            platform, minimum = struct.unpack_from("<2I", image, offset + 8)
            assert platform == 1
        elif cmd == 0x80000028:
            entry = struct.unpack_from("<Q", image, offset + 8)[0]
        elif cmd == 0xC:
            begin = struct.unpack_from("<I", image, offset + 8)[0]
            name = image[offset + begin:offset + size].split(b"\0")[0].decode()
            assert name.startswith(("/System/Library/Frameworks/", "/usr/lib/"))
            frameworks.append(name.split("/")[-1])
        offset += size
    assert offset == 32 + total and minimum == 13 << 16 and 0 < entry < len(image)
    assert "WebKit" in frameworks and "libSystem.B.dylib" in frameworks
    assert "AppKit" in frameworks or "Cocoa" in frameworks
    assert signature and len(signature) == length
    sigmagic, extent, count = struct.unpack_from(">3I", signature)
    assert sigmagic == 0xFADE0CC0 and extent <= len(signature)
    blobs = {}
    for i in range(count):
        slot, address = struct.unpack_from(">II", signature, 12 + i * 8)
        size = struct.unpack_from(">I", signature, address + 4)[0]
        assert address + size <= extent
        blobs[slot] = signature[address:address + size]
    cd = blobs[0]
    magic, _, _, flags, offset, name, special, pages, limit, width, alg, _, power = struct.unpack_from(
        ">9I4B", cd)
    assert magic == 0xFADE0C02 and flags & 2 and width == 32 and alg == 2
    assert cd[name:].split(b"\0")[0] == b"com.dstmg.tmgmind"
    assert special >= 3 and limit == pos and pages == (limit + (1 << power) - 1) >> power
    for number, raw in ((1,info), (2,blobs[2]), (3,resources)):
        assert cd[offset - number * width:offset - (number-1) * width] == digest(raw)
    for i in range(pages):
        chunk = image[i << power:min((i + 1) << power, limit)]
        assert digest(chunk) == cd[offset + i * width:offset + (i + 1) * width]
    print("arm64" if cpu == 0x100000C else "x86_64", pages, "pages, ad hoc signature hashes and system libraries OK")


def verify():
    prefix = "TmgMind.app/Contents/"
    with ZipFile(target) as z:
        def get(name):
            return z.read(prefix + name)
        assert not z.testzip()
        assert z.getinfo(prefix + "MacOS/TmgMind").external_attr >> 16 == 0o100755
        info = get("Info.plist")
        meta = plistlib.loads(info)
        assert meta["CFBundleExecutable"] == "TmgMind" and meta["CFBundleShortVersionString"] == version
        assert meta["LSMinimumSystemVersion"] == "13.0"
        assert meta["CFBundleIdentifier"] == "com.dstmg.tmgmind"
        resources = get("_CodeSignature/CodeResources")
        manifest = plistlib.loads(resources)["files2"]
        expected = {"Resources/" + x for x in ("editor.html","LICENSE","THIRD_PARTY_NOTICES.md","TmgMind.icns")}
        assert set(manifest) == expected
        for key in expected:
            assert digest(get(key)) == manifest[key]["hash2"]
        for fn in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
            assert get("Resources/" + fn) == (root / fn).read_bytes()
        icon = get("Resources/TmgMind.icns")
        assert struct.unpack_from(">4sI",icon) == (b"icns",len(icon))
        assert b"__TMG_MAC__=true" in get("Resources/editor.html")
        fat = get("MacOS/TmgMind")
        assert struct.unpack_from(">II",fat) == (0xCAFEBABE,2)
        seen = set()
        for i in range(2):
            cpu, _, start, length, align = struct.unpack_from(">5I",fat,8 + i * 20)
            assert start % (1 << align) == 0 and start + length <= len(fat)
            verify_slice(fat[start:start + length],cpu,info,resources)
            seen.add(cpu)
        assert seen == {0x1000007,0x100000C}
    sums = (folder/"SHA256SUMS.txt").read_text("utf-8").strip().splitlines()
    for name in (target.name, f"TmgMind-{version}-offline.html"):
        assert digest((folder / name).read_bytes()).hex() + "  " + name in sums
    print("ZIP, permissions, icon, plist, resources and checksums OK")
    if sys.platform != "darwin":
        print("Native codesign, WKWebView and Gatekeeper verification require macOS.")


if __name__ == "__main__":
    verify()
