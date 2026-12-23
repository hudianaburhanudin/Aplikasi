"""RemoLife untuk Windows dan Linux: jendela berisi kode QR, server berjalan di belakang."""
import asyncio, os, sys, threading
from pathlib import Path

# Aplikasi tanpa konsol di Windows tidak punya stdout/stderr.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    sys.stderr = open(Path.home() / "remolife.log", "a", encoding="utf-8")

if sys.platform == "win32":  # agar koordinat kursor cocok pada layar berskala 125%/150%
    import ctypes
    ctypes.windll.shcore.SetProcessDpiAwareness(2)

import qrcode
from aiohttp import web

import server

PORT = 8765


def run_server(token, errors):
    try:
        asyncio.set_event_loop(asyncio.new_event_loop())
        app = server.App(token, Path.home() / "Downloads" / "RemoLife").web_app()
        web.run_app(app, host="0.0.0.0", port=PORT, print=None, access_log=None,
                    handle_signals=False, loop=asyncio.get_event_loop())
    except Exception as e:
        errors.append(str(e))


def window():
    import tkinter as tk

    token, errors = server.load_token(), []
    threading.Thread(target=run_server, args=(token, errors), daemon=True).start()
    url = f"http://{server.lan_ip()}:{PORT}/#{token}"

    root = tk.Tk()
    root.title("RemoLife")
    root.configure(bg="white")
    root.resizable(False, False)
    icon = tk.PhotoImage(file=str(server.HERE / "web" / "icon.png"))
    root.iconphoto(True, icon)

    def label(text, **kw):
        w = tk.Label(root, text=text, bg="white", fg="#111111", **kw)
        w.pack(padx=20, pady=4)
        return w

    label("Pindai dengan kamera ponsel", font=("TkDefaultFont", 14, "bold"))
    code = qrcode.QRCode(border=2)
    code.add_data(url)
    matrix = code.get_matrix()
    cell = max(4, 320 // len(matrix))
    canvas = tk.Canvas(root, width=cell * len(matrix), height=cell * len(matrix), bg="white", highlightthickness=0)
    canvas.pack()
    for y, row in enumerate(matrix):
        for x, dark in enumerate(row):
            if dark:
                canvas.create_rectangle(x * cell, y * cell, (x + 1) * cell, (y + 1) * cell, fill="black", width=0)
    field = tk.Entry(root, width=48, justify="center")
    field.insert(0, url)
    field.configure(state="readonly")
    field.pack(padx=20)
    status = label("Siap. Ponsel harus di Wi-Fi yang sama.")
    label("Jangan bagikan alamat ini. Tutup jendela untuk berhenti;\nperkecil (minimize) agar tetap berjalan.")

    def check():
        if errors:
            status.configure(text=f"Server gagal (port {PORT} dipakai?): {errors[0]}", fg="red", wraplength=360)
        else:
            root.after(1000, check)

    check()
    root.mainloop()
    os._exit(0)


if __name__ == "__main__":
    if "--serve" in sys.argv:  # tanpa jendela, dipakai untuk pengujian
        sys.argv = [sys.argv[0]]
        server.main()
    else:
        window()
