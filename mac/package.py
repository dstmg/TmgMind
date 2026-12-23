"""Build the offline TmgMind desktop application (run from the repository root)."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import struct
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "package.json").read_text("utf-8"))["version"]
NAME = f"TmgMind-{VERSION}-macOS-universal-preview"
OUTPUT = ROOT / "交付" / ("Mac-" + VERSION + "-预览版")
IDENTIFIER = "com.dstmg.tmgmind"
SOURCES = ("mac/Main.m", "mac/Chat.m")
FLAGS = ["-fobjc-arc", "-fblocks", "-Oz", "-Wno-undeclared-selector"]
CPU = {"x86_64": 0x1000007, "aarch64": 0x100000C}


def run(*args):
    subprocess.run([str(x) for x in args], check=True, cwd=ROOT)


def stub_dir(tmp):
    # Import libraries contain names only. No Apple binaries or SDK are shipped.
    # Fail the link on any reference outside the explicitly declared surface.
    stubs = {
        "Foundation": ("C", "NSObject NSArray NSBundle NSData NSDictionary NSHTTPURLResponse "
                       "NSJSONSerialization NSMutableData NSMutableURLRequest NSNull NSNumber "
                       "NSOperationQueue NSString NSURL NSURLSession NSURLSessionConfiguration"),
        "AppKit": ("C", "NSAlert NSApplication NSMenu NSMenuItem NSOpenPanel NSSavePanel NSScreen NSWindow"),
        "WebKit": ("A", "WKContentWorld WKWebView WKWebViewConfiguration WKWebsiteDataStore"),
        "CoreFoundation": ("A", ""),
        "objc": ("", ""),
    }
    objc = ("__objc_empty_cache _objc_alloc _objc_alloc_init _objc_autoreleasePoolPop "
            "_objc_autoreleasePoolPush _objc_autoreleaseReturnValue _objc_getProperty _objc_msgSend "
            "_objc_msgSend_stret _objc_release _objc_retain _objc_retainAutoreleasedReturnValue "
            "_objc_setProperty_atomic _objc_setProperty_atomic_copy _objc_storeStrong "
            "_objc_unsafeClaimAutoreleasedReturnValue _objc_retainBlock _objc_retainAutorelease "
            "_objc_retainAutoreleaseReturnValue _objc_msgSendSuper2").split()
    args = []
    for name, (version, classes) in stubs.items():
        install = (f"/System/Library/Frameworks/{name}.framework/Versions/{version}/{name}"
                   if version else "/usr/lib/libobjc.A.dylib")
        symbols = [f"_OBJC_CLASS_$_{cls}" for cls in classes.split()]
        if name == "Foundation":
            symbols.append("_OBJC_METACLASS_$_NSObject")
        if name == "CoreFoundation":
            symbols.append("___CFConstantStringClassReference")
        if name == "objc":
            symbols.extend(objc)
        targets = "[ x86_64-macos, arm64-macos ]"
        (tmp / f"lib{name}.tbd").write_text(
            f"--- !tapi-tbd\ntbd-version: 4\ntargets: {targets}\ninstall-name: '{install}'\n"
            f"exports:\n  - targets: {targets}\n    symbols: [ {', '.join(symbols)} ]\n...\n", "utf-8")
        args.append("-l" + name)
    return args


def cross(tmp, exe, zig):
    libs = stub_dir(tmp)
    os.environ["ZIG_GLOBAL_CACHE_DIR"] = str(ROOT / "verify/zig-global")
    os.environ["ZIG_LOCAL_CACHE_DIR"] = str(ROOT / "verify/zig-local")
    parts = []
    for arch in CPU:
        out = tmp / ("editor-" + arch)
        target = arch + "-macos.13.0"
        run(zig, "cc", "-target", target, *FLAGS, *SOURCES, "-L" + str(tmp), *libs,
            "-Wl,-headerpad,0x1000", "-o", out)
        part = out.read_bytes()
        magic, cpu, subtype = struct.unpack_from("<III", part)
        if magic != 0xFEEDFACF or cpu != CPU[arch]:
            raise ValueError("Incorrect architecture")
        parts.append((cpu, subtype, part))
    # A FAT header wraps the two ordinary linked images. Align both to 16 KiB.
    fat = bytearray(struct.pack(">II", 0xCAFEBABE, len(parts)) + bytes(20 * len(parts)))
    for i, (cpu, subtype, body) in enumerate(parts):
        fat.extend(bytes(-len(fat) % 16384))
        struct.pack_into(">IIIII", fat, 8 + i * 20, cpu, subtype, len(fat), len(body), 14)
        fat.extend(body)
    exe.write_bytes(fat)


def icns():
    data = bytearray()
    for size, code in [(16, b"icp4"), (32, b"icp5"), (64, b"icp6"), (128, b"ic07"),
                       (256, b"ic08"), (32, b"ic11"), (64, b"ic12"), (256, b"ic13")]:
        png = (ROOT / f"assets/icon-{size}.png").read_bytes()
        assert struct.unpack_from(">II", png, 16) == (size, size)
        data.extend(struct.pack(">4sI", code, 8 + len(png)) + png)
    return struct.pack(">4sI", b"icns", 8 + len(data)) + data


def resources(contents):
    info = dict(CFBundleDisplayName="电商腿毛哥 · 思维导图", CFBundleName="TmgMind",
                CFBundleIdentifier=IDENTIFIER, CFBundleVersion=VERSION + ".1",
                CFBundleShortVersionString=VERSION, CFBundlePackageType="APPL",
                CFBundleDevelopmentRegion="zh_CN", CFBundleInfoDictionaryVersion="6.0",
                CFBundleExecutable="TmgMind", CFBundleIconFile="TmgMind.icns",
                LSMinimumSystemVersion="13.0", NSHighResolutionCapable=True,
                NSPrincipalClass="NSApplication",
                NSAppTransportSecurity=dict(NSAllowsLocalNetworking=True))
    (contents / "Info.plist").write_bytes(plistlib.dumps(info))
    res = contents / "Resources"
    res.mkdir()
    (res / "TmgMind.icns").write_bytes(icns())
    html = (ROOT / "dist/index.html").read_text("utf-8")
    assert html.count('<div id="root"></div><script>') == 1
    assert VERSION in html and "tmgSave" in html and "tmgChat" in html
    csp = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
           "img-src data: blob:; font-src data: blob:; connect-src 'none'; base-uri 'none'; "
           "frame-src 'none'; form-action 'none'")
    html = html.replace("<title>", '<meta http-equiv="Content-Security-Policy" content="' + csp + '"><title>', 1)
    html = html.replace("<script>", "<script>globalThis.__TMG_MAC__=true;\n", 1)
    (res / "editor.html").write_bytes(html.encode())
    for name in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
        shutil.copyfile(ROOT / name, res / name)


def archive(app, tmp):
    bundle = tmp / (NAME + ".zip")
    with ZipFile(bundle, "w") as z:
        for f in sorted(app.rglob("*")) + [ROOT / "mac/使用说明.txt"]:
            if not f.is_file():
                continue
            rel = f.relative_to(tmp).as_posix() if f.is_relative_to(tmp) else f.name
            item = ZipInfo(rel, (2026, 12, 23, 0, 0, 0))
            item.create_system = 3
            item.external_attr = (0o100755 if rel.endswith("/MacOS/TmgMind") else 0o100644) << 16
            z.writestr(item, f.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(bundle) as z:
        assert z.testzip() is None
        main = "TmgMind.app/Contents/MacOS/TmgMind"
        assert z.getinfo(main).external_attr >> 16 == 0o100755
        assert z.read(main) == (tmp / main).read_bytes()
        assert "TmgMind.app/Contents/_CodeSignature/CodeResources" in z.namelist()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    dest = OUTPUT / bundle.name
    shutil.copyfile(bundle, dest)
    fallback = OUTPUT / f"TmgMind-{VERSION}-offline.html"
    shutil.copyfile(ROOT / "dist/index.html", fallback)
    (OUTPUT / "SHA256SUMS.txt").write_bytes("".join(
        f"{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}\n" for f in (dest, fallback)).encode())
    print(dest, "bytes:", dest.stat().st_size)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--zig", type=Path, help="Windows cross-build only, Zig 0.14.1")
    parser.add_argument("--rcodesign", type=Path, help="Windows cross-build only, rcodesign 0.29.0")
    args = parser.parse_args()
    if not args.zig and sys.platform != "darwin":
        parser.error("Use --zig and --rcodesign on Windows")
    (ROOT / "verify").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / "verify") as work:
        tmp = Path(work)
        app = tmp / "TmgMind.app"
        contents = app / "Contents"
        exe = contents / "MacOS/TmgMind"
        exe.parent.mkdir(parents=True)
        resources(contents)
        if args.zig:
            if not args.rcodesign:
                parser.error("Missing rcodesign")
            cross(tmp, exe, args.zig.resolve())
            run(args.rcodesign.resolve(), "sign", app)
        else:
            run("xcrun", "clang", "-arch", "arm64", "-arch", "x86_64", "-mmacosx-version-min=13.0",
                *FLAGS, *SOURCES, "-framework", "Cocoa", "-framework", "WebKit", "-o", exe)
            run("codesign", "--force", "--sign", "-", app)
            run("codesign", "--verify", "--deep", "--strict", app)
            subprocess.run([str(exe), "--smoke"], check=True, timeout=30)
        archive(app, tmp)


if __name__ == "__main__":
    main()
