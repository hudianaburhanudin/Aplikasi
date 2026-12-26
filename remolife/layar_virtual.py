"""Layar virtual di Mac, supaya tayangan tetap ada saat tutup MacBook ditutup.

Selama tutup terbuka ia mencerminkan layar bawaan, jadi tidak muncul sebagai monitor kedua.
Dijalankan sebagai proses tersendiri: begitu prosesnya selesai, macOS melepas layarnya.
CGVirtualDisplay adalah API macOS yang tidak didokumentasikan; bila tidak ada, fitur ini mati saja.
"""
import ctypes
import os
import sys
import threading


def main():
    import objc
    import Quartz as Q
    from Foundation import NSDate, NSMakeSize, NSRunLoop

    # Ikut berhenti bila RemoLife berhenti.
    threading.Thread(target=lambda: (os.read(0, 1), os._exit(0)), daemon=True).start()

    def online():
        return Q.CGGetOnlineDisplayList(16, None, None)[1]

    def builtin():
        return next((d for d in online() if Q.CGDisplayIsBuiltin(d)), None)

    screen, width, height = builtin(), 1440, 900
    if screen:
        size = Q.CGDisplayBounds(screen).size
        width, height = int(size.width), int(size.height)

    lib = ctypes.CDLL("/usr/lib/system/libdispatch.dylib")
    lib.dispatch_get_global_queue.restype = ctypes.c_void_p
    lib.dispatch_get_global_queue.argtypes = [ctypes.c_long, ctypes.c_ulong]
    make = objc.lookUpClass
    desc = make("CGVirtualDisplayDescriptor").alloc().init()
    desc.setQueue_(objc.objc_object(c_void_p=lib.dispatch_get_global_queue(0, 0)))
    desc.setName_("RemoLife")
    desc.setMaxPixelsWide_(width * 2)
    desc.setMaxPixelsHigh_(height * 2)
    desc.setSizeInMillimeters_(NSMakeSize(290, 290 * height / width))
    desc.setVendorID_(0x524C)
    desc.setProductID_(2)
    desc.setSerialNum_(1)
    display = make("CGVirtualDisplay").alloc().initWithDescriptor_(desc)
    conf = make("CGVirtualDisplaySettings").alloc().init()
    conf.setHiDPI_(1)
    conf.setModes_([make("CGVirtualDisplayMode").alloc().initWithWidth_height_refreshRate_(width, height, 60)])
    if not display.applySettings_(conf):
        sys.exit("Layar virtual ditolak macOS")

    while True:
        screen, mine = builtin(), display.displayID()
        # Setelah tutup dibuka lagi, macOS bisa memisahkan keduanya; cerminkan kembali.
        if screen and mine in online() and not Q.CGDisplayIsInMirrorSet(mine):
            _, config = Q.CGBeginDisplayConfiguration(None)
            Q.CGConfigureDisplayMirrorOfDisplay(config, mine, screen)
            Q.CGCompleteDisplayConfiguration(config, Q.kCGConfigureForAppOnly)
        NSRunLoop.currentRunLoop().runUntilDate_(NSDate.dateWithTimeIntervalSinceNow_(1))


if __name__ == "__main__":
    main()
