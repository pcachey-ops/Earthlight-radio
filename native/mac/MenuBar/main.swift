import AppKit
import WebKit

/// Earthlight Radio for the Mac menu bar: pick a station, play it in a small window (or hidden, sound only).
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuDelegate {
    private let stations = StationList.load(from: .main)
    private let defaults = UserDefaults.standard
    private var statusItem: NSStatusItem!
    private var window: NSWindow?
    private var web: WKWebView?
    private var playing: Station?

    private var floatOnTop: Bool {
        get { defaults.bool(forKey: "floatOnTop") }
        set { defaults.set(newValue, forKey: "floatOnTop") }
    }
    private var lastID: String? {
        get { defaults.string(forKey: "lastStation") }
        set { defaults.set(newValue, forKey: "lastStation") }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let b = statusItem.button {
            b.image = NSImage(systemSymbolName: "dot.radiowaves.left.and.right", accessibilityDescription: "Earthlight Radio")
            b.image?.isTemplate = true
        }
        let menu = NSMenu()
        menu.delegate = self
        statusItem.menu = menu
    }

    // Rebuild the menu each time it opens, so the check mark and labels are current.
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let head = NSMenuItem(title: playing.map { "Playing: \($0.name)" } ?? "Earthlight Radio", action: nil, keyEquivalent: "")
        head.isEnabled = false
        menu.addItem(head)
        menu.addItem(.separator())
        for (i, s) in stations.enumerated() {
            let it = NSMenuItem(title: s.name, action: #selector(pick(_:)), keyEquivalent: i < 9 ? String(i + 1) : "")
            it.target = self; it.tag = i; it.toolTip = s.line
            it.state = (playing == s) ? .on : .off
            menu.addItem(it)
        }
        menu.addItem(.separator())
        if playing != nil {
            let vis = window?.isVisible == true
            add(menu, vis ? "Hide Window (keep sound)" : "Show Window", #selector(toggleWindow), "w")
            let fl = add(menu, "Float Above Other Windows", #selector(toggleFloat), "")
            fl.state = floatOnTop ? .on : .off
            add(menu, "Full Screen", #selector(fullScreen), "f")
            add(menu, "Stop", #selector(stop), ".")
        } else if let id = lastID, let s = stations.first(where: { $0.id == id }) {
            add(menu, "Play \(s.name) Again", #selector(playLast), "p")
        }
        menu.addItem(.separator())
        add(menu, "Open earthlightradio.com", #selector(openSite), "")
        add(menu, "Quit Earthlight Radio", #selector(quit), "q")
    }

    @discardableResult
    private func add(_ m: NSMenu, _ title: String, _ sel: Selector, _ key: String) -> NSMenuItem {
        let it = NSMenuItem(title: title, action: sel, keyEquivalent: key); it.target = self; m.addItem(it); return it
    }

    // MARK: playing

    @objc private func pick(_ sender: NSMenuItem) { play(stations[sender.tag], show: true) }

    @objc private func playLast() {
        if let id = lastID, let s = stations.first(where: { $0.id == id }) { play(s, show: true) }
    }

    private func play(_ s: Station, show: Bool) {
        let win = ensureWindow()
        web?.load(URLRequest(url: s.streamURL))
        playing = s; lastID = s.id
        win.title = "Earthlight Radio · \(s.name)"
        if show { NSApp.activate(ignoringOtherApps: true); win.makeKeyAndOrderFront(nil) }
    }

    private func ensureWindow() -> NSWindow {
        if let w = window { return w }
        let cfg = WKWebViewConfiguration()
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 640, height: 360),
                         styleMask: [.titled, .closable, .resizable, .miniaturizable],
                         backing: .buffered, defer: false)
        w.isReleasedWhenClosed = false
        w.contentAspectRatio = NSSize(width: 16, height: 9)
        w.collectionBehavior = [.fullScreenPrimary, .canJoinAllSpaces]
        w.backgroundColor = NSColor(calibratedRed: 0.02, green: 0.027, blue: 0.05, alpha: 1)
        w.delegate = self
        w.setFrameAutosaveName("EarthlightPlayer")
        if !w.setFrameUsingName("EarthlightPlayer") { w.center() }
        let v = WKWebView(frame: w.contentView!.bounds, configuration: cfg)
        v.autoresizingMask = [.width, .height]
        w.contentView!.addSubview(v)
        w.level = floatOnTop ? .floating : .normal
        window = w; web = v
        return w
    }

    // Closing the window keeps the station playing; Stop or Quit ends it.
    func windowShouldClose(_ sender: NSWindow) -> Bool { sender.orderOut(nil); return false }

    @objc private func toggleWindow() {
        guard let w = window else { return }
        if w.isVisible { w.orderOut(nil) } else { NSApp.activate(ignoringOtherApps: true); w.makeKeyAndOrderFront(nil) }
    }

    @objc private func toggleFloat() {
        floatOnTop.toggle()
        window?.level = floatOnTop ? .floating : .normal
    }

    @objc private func fullScreen() {
        guard let w = window else { return }
        if !w.isVisible { NSApp.activate(ignoringOtherApps: true); w.makeKeyAndOrderFront(nil) }
        w.toggleFullScreen(nil)
    }

    @objc private func stop() {
        web?.stopLoading()
        web?.loadHTMLString("", baseURL: nil)
        window?.orderOut(nil)
        playing = nil
    }

    @objc private func openSite() { NSWorkspace.shared.open(Station.site) }
    @objc private func quit() { NSApp.terminate(nil) }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
