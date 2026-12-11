import Foundation

/// One Earthlight station, read from stations.json (generated from engine/stations.js at build time).
struct Station: Codable, Equatable {
    let id: String
    let name: String
    let path: String
    let line: String

    static let site = URL(string: "https://earthlightradio.com")!

    /// The station page in ?stream mode (no buttons or cards that need a tap) and ?lite (lighter on the CPU).
    var streamURL: URL {
        var c = URLComponents(url: pageURL, resolvingAgainstBaseURL: false)!
        c.percentEncodedQuery = "stream&lite&app=mac"
        return c.url!
    }
    var pageURL: URL { URL(string: path, relativeTo: Station.site)!.absoluteURL }
}

enum StationList {
    static let fallback: [Station] = [
        Station(id: "iss", name: "Space Station", path: "/iss/", line: "Earth from the International Space Station")
    ]

    /// Stations bundled with the app (always available offline).
    static func load(from bundle: Bundle) -> [Station] {
        guard let url = bundle.url(forResource: "stations", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let list = try? JSONDecoder().decode([Station].self, from: data), !list.isEmpty
        else { return fallback }
        return list
    }
}

/// JavaScript run before each station page loads. With sound off it keeps the page silent:
/// Web Audio contexts stay suspended and media elements stay muted.
enum PageScripts {
    static let mute = """
    (function(){
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        AC.prototype.resume = function(){ return Promise.resolve(); };
        var Orig = AC;
        var Quiet = function(a){ var c = new Orig(a); try { c.suspend(); } catch(e) {} return c; };
        Quiet.prototype = Orig.prototype;
        window.AudioContext = Quiet; window.webkitAudioContext = Quiet;
      }
      var play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function(){ this.muted = true; return play.apply(this, arguments); };
    })();
    """
}
