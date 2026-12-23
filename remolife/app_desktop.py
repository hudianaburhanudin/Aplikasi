"""RemoLife untuk Windows dan Linux: jendela berisi kode QR, server berjalan di belakang."""
import asyncio, os, queue, sys, threading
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

import account
import secure
import server
from tunnel import Tunnel

PORT = 8765


def run_server(token, errors):
    try:
        asyncio.set_event_loop(asyncio.new_event_loop())
        app = server.App(token, Path.home() / "Downloads" / "RemoLife", server.relay_setting()).web_app()
        web.run_app(app, host="0.0.0.0", port=PORT, print=None, access_log=None,
                    handle_signals=False, loop=asyncio.get_event_loop())
    except Exception as e:
        errors.append(str(e))


def window():
    import tkinter as tk
    from tkinter import messagebox, simpledialog

    token, errors = server.load_token(), []
    threading.Thread(target=run_server, args=(token, errors), daemon=True).start()
    lan = f"http://{server.lan_ip()}:{PORT}/#{token}"
    # Dengan Tailscale tidak perlu membuka alamat publik.
    relay = server.relay_setting()
    tunnel = None if relay or server.tailscale_ip() else Tunnel(PORT)
    if sys.platform == "win32":  # jangan tidur selama RemoLife berjalan
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001 | 0x00000002)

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
    canvas = tk.Canvas(root, width=320, height=320, bg="white", highlightthickness=0)
    canvas.pack()
    field = tk.Entry(root, width=64, justify="center")
    field.pack(padx=20)
    status = label("Menyiapkan alamat internet…")
    shown = []

    def draw(url):
        code = qrcode.QRCode(border=2)
        code.add_data(url)
        matrix = code.get_matrix()
        cell = max(4, 320 // len(matrix))
        canvas.delete("all")
        canvas.configure(width=cell * len(matrix), height=cell * len(matrix))
        for y, row in enumerate(matrix):
            for x, dark in enumerate(row):
                if dark:
                    canvas.create_rectangle(x * cell, y * cell, (x + 1) * cell, (y + 1) * cell, fill="black", width=0)
        field.configure(state="normal")
        field.delete(0, "end")
        field.insert(0, url)
        field.configure(state="readonly")

    label("Jangan bagikan alamat ini. Tutup jendela untuk berhenti;\nperkecil (minimize) agar tetap berjalan.")

    # Dialog harus dibuat di thread utama Tk; server menunggu jawabannya lewat antrean.
    requests = queue.Queue()

    def ui_approve(name, code):
        answer = queue.Queue()
        requests.put((name, code, answer))
        return answer.get()

    account.ui_approve = ui_approve

    def prompts():
        try:
            name, code, answer = requests.get_nowait()
            answer.put(messagebox.askyesno("RemoLife", f'Izinkan "{name}" mengendalikan komputer ini?\n\n'
                                           f"Kode harus sama dengan di ponsel: {code}", default="no", parent=root))
        except queue.Empty:
            pass
        root.after(500, prompts)

    def sign_in():
        def ask(question):
            return simpledialog.askstring("RemoLife", question, parent=root)

        try:
            messagebox.showinfo("RemoLife", asyncio.run(account.login(relay[0], ask)), parent=root)
        except OSError as e:
            messagebox.showerror("RemoLife", f"Server tidak terjangkau: {e}", parent=root)

    if relay:
        tk.Button(root, text="Masuk dengan email", command=sign_in).pack(pady=(0, 12))
    prompts()

    def check():
        tailnet = server.tailscale_ip()
        if relay:
            url, note = secure.address(*relay), "Lewat server RemoLife: bisa dari mana saja, terenkripsi."
        elif tailnet:
            url, note = f"http://{tailnet}:{PORT}/#{token}", "Lewat Tailscale: bisa dari mana saja. Alamat ini tetap."
        elif tunnel and tunnel.url:
            url, note = f"{tunnel.url}/#{token}", "Siap. Bisa dari mana saja asal ada internet."
        elif not tunnel or tunnel.failed:
            url, note = lan, "Alamat internet tidak tersedia. Ponsel harus satu Wi-Fi."
        else:
            url = note = None
        if url and shown[-1:] != [url]:
            shown.append(url)
            draw(url)
            status.configure(text=note)
        if errors:
            status.configure(text=f"Server gagal (port {PORT} dipakai?): {errors[0]}", fg="red", wraplength=360)
        else:
            root.after(1000, check)

    check()
    root.mainloop()
    if tunnel:
        tunnel.stop()
    os._exit(0)


if __name__ == "__main__":
    if "--serve" in sys.argv:  # tanpa jendela, dipakai untuk pengujian
        sys.argv = [sys.argv[0]]
        server.main()
    else:
        window()
