import ScreenSaver
import WebKit

/// Earthlight Radio screen saver: shows one station (or rotates through several) in a web view.
@objc(EarthlightSaverView)
final class EarthlightSaverView: ScreenSaverView {
    private static let moduleName = "com.earthlightradio.screensaver"
    private var web: WKWebView?
    private var previewCard: NSImageView?
    private var rotateTimer: Timer?
    private var sheet: NSWindow?
    private var stationPopup: NSPopUpButton?
    private var rotatePopup: NSPopUpButton?
    private var soundBox: NSButton?
    private let stations: [Station]

    private var defaults: UserDefaults {
        ScreenSaverDefaults(forModuleWithName: EarthlightSaverView.moduleName) ?? .standard
    }
    private var chosenID: String {
        get { defaults.string(forKey: "station") ?? "iss" }
        set { defaults.set(newValue, forKey: "station"); defaults.synchronize() }
    }
    /// Minutes between stations; 0 means stay on the chosen station.
    private var rotateMinutes: Int {
        get { defaults.integer(forKey: "rotateMinutes") }
        set { defaults.set(newValue, forKey: "rotateMinutes"); defaults.synchronize() }
    }
    private var soundOn: Bool {
        get { defaults.bool(forKey: "sound") }
        set { defaults.set(newValue, forKey: "sound"); defaults.synchronize() }
    }

    override init?(frame: NSRect, isPreview: Bool) {
        stations = StationList.load(from: Bundle(for: EarthlightSaverView.self))
        super.init(frame: frame, isPreview: isPreview)
        wantsLayer = true
        layer?.backgroundColor = NSColor(calibratedRed: 0.02, green: 0.027, blue: 0.05, alpha: 1).cgColor
        animationTimeInterval = 1.0
        // macOS 14+ can keep the screen saver process alive after it ends; stop the page so sound and video stop too.
        DistributedNotificationCenter.default().addObserver(
            self, selector: #selector(screenSaverWillStop),
            name: NSNotification.Name("com.apple.screensaver.willstop"), object: nil)
    }

    required init?(coder: NSCoder) {
        stations = StationList.load(from: Bundle(for: EarthlightSaverView.self))
        super.init(coder: coder)
    }

    deinit { DistributedNotificationCenter.default().removeObserver(self) }

    // MARK: lifecycle

    override func startAnimation() {
        super.startAnimation()
        if isPreview { showPreviewCard(); return }
        showStation(currentStation())
        scheduleRotation()
    }

    override func stopAnimation() {
        super.stopAnimation()
        tearDown()
    }

    @objc private func screenSaverWillStop() { tearDown() }

    override func animateOneFrame() { /* the web page animates itself */ }

    private func tearDown() {
        rotateTimer?.invalidate(); rotateTimer = nil
        if let w = web { w.stopLoading(); w.loadHTMLString("", baseURL: nil); w.removeFromSuperview() }
        web = nil
    }

    // MARK: stations

    private func currentStation() -> Station {
        stations.first { $0.id == chosenID } ?? stations[0]
    }

    private func makeWebView() -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.suppressesIncrementalRendering = true
        if !soundOn {
            cfg.userContentController.addUserScript(
                WKUserScript(source: PageScripts.mute, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        }
        let w = WKWebView(frame: bounds, configuration: cfg)
        w.autoresizingMask = [.width, .height]
        w.setValue(false, forKey: "drawsBackground")
        return w
    }

    private func showStation(_ s: Station) {
        if web == nil { let w = makeWebView(); addSubview(w); web = w }
        web?.load(URLRequest(url: s.streamURL))
    }

    private func scheduleRotation() {
        rotateTimer?.invalidate(); rotateTimer = nil
        let mins = rotateMinutes
        guard mins > 0, stations.count > 1 else { return }
        rotateTimer = Timer.scheduledTimer(withTimeInterval: TimeInterval(mins * 60), repeats: true) { [weak self] _ in
            guard let self = self else { return }
            let i = self.stations.firstIndex { $0.streamURL == self.web?.url } ?? self.stations.firstIndex(of: self.currentStation()) ?? 0
            self.showStation(self.stations[(i + 1) % self.stations.count])
        }
    }

    /// System Settings shows a small previewCard; a still card keeps it light instead of running a whole station.
    private func showPreviewCard() {
        guard previewCard == nil else { return }
        let iv = NSImageView(frame: bounds)
        iv.autoresizingMask = [.width, .height]
        iv.imageScaling = .scaleProportionallyUpOrDown
        addSubview(iv); previewCard = iv
        let url = URL(string: "/og/\(currentStation().id).jpg", relativeTo: Station.site)!.absoluteURL
        URLSession.shared.dataTask(with: url) { data, _, _ in
            guard let data = data, let img = NSImage(data: data) else { return }
            DispatchQueue.main.async { iv.image = img }
        }.resume()
    }

    // MARK: options sheet

    override var hasConfigureSheet: Bool { true }

    override var configureSheet: NSWindow? {
        if let s = sheet { syncSheet(); return s }
        let win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 420, height: 230),
                           styleMask: [.titled], backing: .buffered, defer: false)
        win.title = "Earthlight Radio"
        let v = win.contentView!

        func label(_ text: String, y: CGFloat) {
            let l = NSTextField(labelWithString: text)
            l.frame = NSRect(x: 20, y: y, width: 120, height: 22); l.alignment = .right
            v.addSubview(l)
        }
        label("Station:", y: 178)
        let sp = NSPopUpButton(frame: NSRect(x: 150, y: 174, width: 250, height: 28))
        sp.addItems(withTitles: stations.map { $0.name })
        v.addSubview(sp); stationPopup = sp

        label("Change station:", y: 138)
        let rp = NSPopUpButton(frame: NSRect(x: 150, y: 134, width: 250, height: 28))
        rp.addItems(withTitles: ["Never", "Every 10 minutes", "Every 30 minutes", "Every hour"])
        v.addSubview(rp); rotatePopup = rp

        let sb = NSButton(checkboxWithTitle: "Play the station's music", target: nil, action: nil)
        sb.frame = NSRect(x: 150, y: 98, width: 250, height: 22)
        v.addSubview(sb); soundBox = sb

        let note = NSTextField(wrappingLabelWithString: "Needs an internet connection. earthlightradio.com")
        note.frame = NSRect(x: 20, y: 56, width: 380, height: 32); note.textColor = .secondaryLabelColor
        v.addSubview(note)

        let ok = NSButton(title: "OK", target: self, action: #selector(closeSheet(_:)))
        ok.frame = NSRect(x: 310, y: 14, width: 90, height: 32); ok.keyEquivalent = "\r"
        v.addSubview(ok)
        let cancel = NSButton(title: "Cancel", target: self, action: #selector(cancelSheet(_:)))
        cancel.frame = NSRect(x: 214, y: 14, width: 90, height: 32); cancel.keyEquivalent = "\u{1b}"
        v.addSubview(cancel)

        sheet = win
        syncSheet()
        return win
    }

    private static let rotateChoices = [0, 10, 30, 60]

    private func syncSheet() {
        stationPopup?.selectItem(at: stations.firstIndex { $0.id == chosenID } ?? 0)
        rotatePopup?.selectItem(at: EarthlightSaverView.rotateChoices.firstIndex(of: rotateMinutes) ?? 0)
        soundBox?.state = soundOn ? .on : .off
    }

    @objc private func closeSheet(_ sender: Any?) {
        if let i = stationPopup?.indexOfSelectedItem, i >= 0, i < stations.count { chosenID = stations[i].id }
        if let r = rotatePopup?.indexOfSelectedItem, r >= 0 { rotateMinutes = EarthlightSaverView.rotateChoices[r] }
        soundOn = soundBox?.state == .on
        endSheet()
        if isPreview, let iv = previewCard { iv.removeFromSuperview(); previewCard = nil; showPreviewCard() }
    }

    @objc private func cancelSheet(_ sender: Any?) { endSheet() }

    private func endSheet() {
        guard let s = sheet else { return }
        if let parent = s.sheetParent { parent.endSheet(s) } else { s.close() }
    }
}
