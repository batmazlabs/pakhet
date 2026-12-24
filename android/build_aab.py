"""Pakhet Google Play Android App Bundle (.aab) üretici ve imzalayıcı.

aapt2 --proto-format + d8 + bundletool + jarsigner kullanır (sıfır Gradle sürüm çakışması).
Kalıcı Google Play yükleme anahtarı gitignored `credentials/pakhet-upload.keystore` içinde tutulur.

Kullanım:
  python android/build_aab.py --vendor-dir <vendor> --android-sdk <sdk> --java-home <jdk> --out pakhet-release.aab
"""
import argparse
import os
import re
import secrets
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile
from pathlib import Path

from build_apk import ROOT, ANDROID_DIR, find_tool, latest_dir, run, stage_web_assets

BUNDLETOOL_URL = "https://github.com/google/bundletool/releases/download/1.17.2/bundletool-all-1.17.2.jar"


def ensure_bundletool(cache_dir: Path) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    jar = cache_dir / "bundletool-all-1.17.2.jar"
    if not jar.is_file() or jar.stat().st_size < 1_000_000:
        print(f"Downloading bundletool -> {jar}", flush=True)
        urllib.request.urlretrieve(BUNDLETOOL_URL, jar)
    return jar


def ensure_upload_keystore(keytool, env):
    cred_dir = ROOT / "credentials"
    cred_dir.mkdir(parents=True, exist_ok=True)
    ks = cred_dir / "pakhet-upload.keystore"
    meta_file = cred_dir / "pakhet-upload.properties"
    alias = "pakhet-upload"

    if ks.is_file() and meta_file.is_file():
        props = {}
        for line in meta_file.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                props[k.strip()] = v.strip()
        return ks, props["storePassword"], props.get("keyAlias", alias)

    pw = secrets.token_urlsafe(24)
    run([
        keytool, "-genkeypair",
        "-keystore", ks,
        "-storepass", pw,
        "-keypass", pw,
        "-alias", alias,
        "-keyalg", "RSA",
        "-keysize", "2048",
        "-validity", "10000",
        "-dname", "CN=Pakhet Upload,OU=Mobile,O=Batmaz Labs,C=TR",
    ], env=env)
    meta_file.write_text(
        f"# Batmaz Labs — Permanent Google Play Upload Key (GITIGNORED — BACK UP SAFELY!)\n"
        f"storeFile=pakhet-upload.keystore\n"
        f"keyAlias={alias}\n"
        f"storePassword={pw}\n",
        encoding="utf-8",
    )
    return ks, pw, alias


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", help="Vite build directory (dist)")
    ap.add_argument("--vendor-dir", help="Local vendor dir")
    ap.add_argument("--android-sdk", default=os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT"))
    ap.add_argument("--java-home", default=os.environ.get("JAVA_HOME"))
    ap.add_argument("--bundletool-cache", default=str(Path.home() / ".cache" / "pakhet-tools"))
    ap.add_argument("--out", default=str(ROOT / "pakhet-release.aab"))
    args = ap.parse_args()

    if not args.android_sdk:
        raise SystemExit("ANDROID_HOME / --android-sdk belirtilmedi.")
    sdk = Path(args.android_sdk)
    build_tools = latest_dir(sdk / "build-tools")
    platform = latest_dir(sdk / "platforms")
    android_jar = platform / "android.jar"

    aapt2 = find_tool(build_tools, "aapt2")
    d8 = find_tool(build_tools, "d8")

    env = os.environ.copy()
    if args.java_home:
        java_bin = Path(args.java_home) / "bin"
        env["JAVA_HOME"] = str(Path(args.java_home))
        env["PATH"] = str(java_bin) + os.pathsep + env.get("PATH", "")
        java = find_tool(java_bin, "java")
        javac = find_tool(java_bin, "javac")
        keytool = find_tool(java_bin, "keytool")
        jarsigner = find_tool(java_bin, "jarsigner")
    else:
        java, javac, keytool, jarsigner = "java", "javac", "keytool", "jarsigner"

    bundletool = ensure_bundletool(Path(args.bundletool_cache))
    ks, ks_pass, ks_alias = ensure_upload_keystore(keytool, env)
    out_aab = Path(args.out).resolve()
    out_aab.parent.mkdir(parents=True, exist_ok=True)
    if out_aab.exists():
        out_aab.unlink()

    with tempfile.TemporaryDirectory(prefix="pakhet_aab_") as td:
        tmp = Path(td)
        res_dir = tmp / "res"
        shutil.copytree(ANDROID_DIR / "res", res_dir)
        for mip, fname in [("mipmap-xxhdpi", "icon-192.png"), ("mipmap-xxxhdpi", "icon-512.png")]:
            src_ic = ROOT / "public" / "icons" / fname
            if src_ic.is_file():
                d = res_dir / mip
                d.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src_ic, d / "ic_launcher.png")

        assets_dir = tmp / "assets"
        stage_web_assets(
            assets_dir / "www",
            Path(args.dist) if args.dist else None,
            Path(args.vendor_dir) if args.vendor_dir else None,
        )

        manifest = tmp / "AndroidManifest.xml"
        mtxt = (ANDROID_DIR / "AndroidManifest.xml").read_text(encoding="utf-8")
        vcode = os.environ.get("PAKHET_VERSION_CODE")
        if vcode:
            mtxt = re.sub(r'android:versionCode="\d+"', f'android:versionCode="{int(vcode)}"', mtxt)
        manifest.write_text(mtxt, encoding="utf-8")

        # 1) Compile resources & link in PROTOBUF format (required for Android App Bundle)
        compiled_res = tmp / "compiled_res.zip"
        run([aapt2, "compile", "--dir", res_dir, "-o", compiled_res], env=env)

        gen_java = tmp / "gen"
        gen_java.mkdir()
        proto_apk = tmp / "base_proto.apk"
        run([
            aapt2, "link",
            "--proto-format",
            "-o", proto_apk,
            "-I", android_jar,
            "--manifest", manifest,
            "-A", assets_dir,
            "--java", gen_java,
            "--auto-add-overlay",
            compiled_res,
        ], env=env)

        # 2) Compile Java & DEX
        classes_dir = tmp / "classes"
        classes_dir.mkdir()
        java_files = list((ANDROID_DIR / "src").rglob("*.java")) + list(gen_java.rglob("*.java"))
        run([
            javac, "-encoding", "UTF-8",
            "-source", "11", "-target", "11",
            "-classpath", android_jar,
            "-d", classes_dir,
            *java_files,
        ], env=env)

        dex_dir = tmp / "dex"
        dex_dir.mkdir()
        class_files = list(classes_dir.rglob("*.class"))
        run([d8, "--min-api", "24", "--lib", android_jar, "--output", dex_dir, *class_files], env=env)

        # 3) Package base.zip in AAB module layout (manifest/AndroidManifest.xml, dex/classes.dex, res/, assets/, resources.pb)
        base_zip = tmp / "base.zip"
        with zipfile.ZipFile(proto_apk, "r") as zin, zipfile.ZipFile(base_zip, "w", compression=zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename == "AndroidManifest.xml":
                    zout.writestr("manifest/AndroidManifest.xml", data)
                else:
                    zout.writestr(item.filename, data)
            for dex in sorted(dex_dir.glob("*.dex")):
                zout.write(dex, f"dex/{dex.name}")

        # 4) Build AAB via bundletool
        run([
            java, "-jar", bundletool,
            "build-bundle",
            f"--modules={base_zip}",
            f"--output={out_aab}",
        ], env=env)

        # 5) Sign AAB with permanent Batmaz Labs Upload Key (SHA256withRSA)
        subprocess.run([
            str(jarsigner),
            "-sigalg", "SHA256withRSA",
            "-digestalg", "SHA-256",
            "-keystore", str(ks),
            "-storepass", ks_pass,
            "-keypass", ks_pass,
            str(out_aab),
            ks_alias,
        ], check=True, env=env)

        # 6) Verify signature + validate bundle structure!
        run([jarsigner, "-verify", out_aab], env=env)
        run([java, "-jar", bundletool, "validate", f"--bundle={out_aab}"], env=env)

    size_mb = out_aab.stat().st_size / (1024 * 1024)
    print(f"\nBASARILI AAB: {out_aab} ({size_mb:.2f} MB) | Keystore: {ks}")


if __name__ == "__main__":
    main()
