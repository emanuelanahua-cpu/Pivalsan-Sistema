#!/usr/bin/env python3
"""Publica el SISTEMA (backend + frontend) en GitHub para desplegarlo gratis en Render.

Uso:
  python3 tool/publicar_sistema.py login    # inicia sesion en GitHub (mismo token que la app)
  python3 tool/publicar_sistema.py push     # crea el repo publico "Pivalsan-Sistema" y sube main
  python3 tool/publicar_sistema.py status   # muestra el repo

El token se guarda solo en ~/.config/reparto-pivalsan/token.json (permisos 600).
"""
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

CLIENT_ID = "178c6fc778ccc68e1d6a"  # app publica de GitHub CLI (device flow)
API = "https://api.github.com"
WWW = "https://github.com"
CONFIG_DIR = Path.home() / ".config" / "reparto-pivalsan"
TOKEN_FILE = CONFIG_DIR / "token.json"
ROOT = Path(__file__).resolve().parent.parent


def pedir(url, data=None, token=None, method=None, raw=False):
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "pivalsan-sistema-script",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            text = r.read().decode()
            return r.status, (text if raw else (json.loads(text) if text else None))
    except urllib.error.HTTPError as e:
        text = e.read().decode()
        try:
            payload = json.loads(text)
        except Exception:
            payload = text
        return e.code, payload


def guardar_token(token, login):
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    TOKEN_FILE.write_text(json.dumps({"token": token, "login": login}))
    os.chmod(TOKEN_FILE, 0o600)


def cargar_token():
    if not TOKEN_FILE.exists():
        sys.exit("No hay sesion de GitHub. Ejecuta primero: python3 tool/publicar_sistema.py login")
    return json.loads(TOKEN_FILE.read_text())


def login():
    status, r = pedir(f"{WWW}/login/device/code", data={"client_id": CLIENT_ID, "scope": "repo workflow"}, raw=True)
    if status != 200:
        sys.exit(f"GitHub no respondio el codigo de dispositivo ({status}): {r}")
    r = json.loads(r) if isinstance(r, str) else r
    print("\n  1) Abre en tu celular:  " + r["verification_uri"])
    print("  2) Escribe este codigo:  " + r["user_code"])
    print("\nEsperando que autorices en GitHub...", flush=True)
    interval = int(r.get("interval", 5))
    expires = time.time() + int(r.get("expires_in", 900))
    while time.time() < expires:
        time.sleep(interval)
        status, t = pedir(
            f"{WWW}/login/oauth/access_token",
            data={"client_id": CLIENT_ID, "device_code": r["device_code"], "grant_type": "urn:ietf:params:oauth:grant-type:device_code"},
            raw=True,
        )
        try:
            t = json.loads(t) if isinstance(t, str) else t
        except Exception:
            t = {}
        if status == 200 and t.get("access_token"):
            token = t["access_token"]
            st, user = pedir(f"{API}/user", token=token)
            if st != 200:
                sys.exit(f"No se pudo leer el usuario: {user}")
            guardar_token(token, user["login"])
            print(f"\nListo: sesion iniciada como {user['login']}.")
            return
        err = t.get("error")
        if err == "authorization_pending":
            continue
        if err == "slow_down":
            interval += 5
            continue
        sys.exit(f"Error de autorizacion: {err} {t.get('error_description', '')}")
    sys.exit("El codigo expiro. Vuelve a ejecutar login.")


def git(args, env=None):
    return subprocess.run(["git", "-C", str(ROOT)] + args, env=env)


def push():
    info = cargar_token()
    token, login = info["token"], info["login"]
    nombre = "Pivalsan-Sistema"

    # Asegura commit local de todo el sistema
    git(["add", "-A"])
    if git(["diff", "--cached", "--quiet"]).returncode != 0:
        git(["-c", "user.name=Pivalsan", "-c", "user.email=pivalsan@localhost", "commit", "-m", "Sistema Panaderia Pivalsan: backend, frontend y despliegue en la nube"])

    st, existing = pedir(f"{API}/repos/{login}/{nombre}", token=token)
    if st == 404:
        st, created = pedir(
            f"{API}/user/repos",
            data={
                "name": nombre,
                "description": "Sistema web Panaderia Pivalsan (Express + React) listo para Render + Neon",
                "private": False,
                "has_issues": True,
                "auto_init": False,
            },
            token=token,
            method="POST",
        )
        if st != 201:
            sys.exit(f"No se pudo crear el repositorio ({st}): {created}")
        print(f"Repositorio creado: {created['html_url']}")
    elif st == 200:
        print(f"Repositorio existente: {existing['html_url']}")
    else:
        sys.exit(f"Error consultando el repositorio ({st}): {existing}")

    remoto = f"https://github.com/{login}/{nombre}.git"
    git(["remote", "remove", "origin"])
    git(["remote", "add", "origin", remoto], )

    env = dict(os.environ)
    env["GIT_ASKPASS"] = "/bin/echo"
    env["GIT_TERMINAL_PROMPT"] = "0"
    helper = '!f() { echo "username=x-access-token"; echo "password=$GH_TOKEN"; }; f'
    env["GH_TOKEN"] = token
    base = ["git", "-C", str(ROOT), "-c", f"credential.helper={helper}"]
    r = subprocess.run(base + ["push", "-u", "origin", "main"], env=env)
    if r.returncode != 0:
        sys.exit("Fallo el push de main")

    print("\n=== Sistema subido a GitHub ===")
    print(f"Codigo:   https://github.com/{login}/{nombre}")
    print(f"Render:   https://dashboard.render.com/blueprint/new?repo=https://github.com/{login}/{nombre}")
    print(f"Neon:     https://console.neon.tech")
    print("\nSiguiente paso: sigue DESPLIEGUE_GRATIS.md (Neon -> Render -> URL en la app).")


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return
    if args[0] == "login":
        login()
    elif args[0] == "push":
        push()
    elif args[0] == "status":
        info = cargar_token()
        print(f"https://github.com/{info['login']}/Pivalsan-Sistema")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
