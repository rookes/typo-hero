// A stand-in for YouTube's iframe player API, for tests: the same calls and states, with a
// clock in place of a video. Load it as a script, or import it, before the player asks for
// the API. Like YouTube, it reports the time only a few times a second. Tests can look at
// window.fakeYouTube: the players made, and switches to make the next play fail.
(() => {
  const STEP = 0.25; // seconds between time reports
  const fake = (window.fakeYouTube = window.fakeYouTube || {
    players: [],
    /** Set to keep playVideo from starting, muted or not, as a browser's strictest rules can. */
    refusePlay: false,
    /** Set to keep playVideo from doing anything at all. */
    ignorePlay: false,
    /** How long a cued video takes to load once asked to play, in milliseconds. */
    slowStart: 30,
    /** How many times a video was cued. */
    cues: 0,
    /** Set to an error code to make the next playVideo report it, and not play. */
    failNextPlay: 0,
    /** Set to make a paused video keep giving its old time after a seek, until it plays. */
    lateSeek: false,
    /** Set to make a video that goes on after a pause stay at "buffering" for good. */
    stuck: false,
    /** How many seconds past the current time have loaded. */
    loaded: 20,
    /** How many ads to show before the next videos to play. Each lasts until it is skipped. */
    ads: 0,
    /** The state given during an ad. YouTube does not say which to expect. */
    adState: -1,
  });
  const LENGTH = 1000; // seconds

  class Player {
    constructor(element, options) {
      this.options = options;
      this.state = -1;
      this.cueing = false;
      this.rate = 1;
      this.muted = false;
      this.at = 0; // video seconds when the clock last changed
      this.since = 0; // performance.now() then
      this.video = null;
      this.unloaded = [];
      this.frame = document.createElement("iframe");
      this.frame.title = "YouTube video player (stand-in)";
      this.frame.dataset.fakeYoutube = "";
      this.frame.style.cssText = "width:100%;height:100%;border:0;background:#223";
      element.replaceWith(this.frame);
      fake.players.push(this);
      setTimeout(() => options.events?.onReady?.({ target: this }), 10);
    }
    // An ad: a Skip button inside the iframe, while the video's time stands still. Pausing and
    // playing act on the ad.
    showAd() {
      clearTimeout(this.starting);
      this.at = this.now();
      this.ad = document.createElement("button");
      this.ad.textContent = "Skip ad";
      this.ad.style.cssText = "position:fixed;right:8px;bottom:8px;padding:12px";
      this.ad.onclick = () => this.endAd();
      this.frame.contentDocument.body.append(this.ad);
      this.set(fake.adState);
    }
    endAd() {
      this.ad.remove();
      this.ad = null;
      this.state = -1;
      this.set(1);
    }
    now() {
      if (this.state !== 1 || this.ad) return this.at;
      return this.at + ((performance.now() - this.since) / 1000) * this.rate;
    }
    set(state) {
      this.at = this.now();
      this.since = performance.now();
      if (this.state === state) return;
      this.state = state;
      this.options.events?.onStateChange?.({ data: state, target: this });
    }
    // Like YouTube, it answers at once, saying "cued", but finishes later and reports it with
    // events. A play before then is refused with error 2.
    cueVideoById({ videoId, startSeconds = 0 }) {
      fake.cues++;
      clearTimeout(this.starting);
      this.video = videoId;
      this.at = startSeconds;
      this.since = performance.now();
      this.state = -1;
      this.cueing = true;
      setTimeout(() => {
        this.cueing = false;
        if (videoId === "missing") this.options.events?.onError?.({ data: 100, target: this });
        else {
          this.options.events?.onStateChange?.({ data: -1, target: this });
          this.set(5);
        }
      }, 20);
    }
    playVideo() {
      if (this.cueing) {
        setTimeout(() => this.options.events?.onError?.({ data: 2, target: this }), 5);
        return;
      }
      if (fake.failNextPlay) {
        const code = fake.failNextPlay;
        fake.failNextPlay = 0;
        setTimeout(() => this.options.events?.onError?.({ data: code, target: this }), 5);
        return;
      }
      if (fake.ignorePlay || this.state === 1) return;
      if (this.ad) return this.set(fake.adState);
      if (fake.ads > 0 && !fake.refusePlay) {
        fake.ads--;
        this.set(-1);
        this.set(3);
        return this.showAd();
      }
      clearTimeout(this.starting);
      if (this.state === 2 && !fake.refusePlay) {
        this.at = this.coming ?? this.at;
        this.coming = null;
        this.set(3);
        if (fake.stuck) return;
        this.starting = setTimeout(() => this.set(1), 30);
        return;
      }
      // A cued video says "buffering", then "unstarted" for as long as it loads. It says just
      // the same when the browser refuses it, apart from the event for that.
      this.set(-1);
      this.set(3);
      this.set(-1);
      if (fake.refusePlay)
        this.starting = setTimeout(() => this.options.events?.onAutoplayBlocked?.(), 20);
      else this.starting = setTimeout(() => this.set(1), fake.slowStart);
    }
    pauseVideo() {
      clearTimeout(this.starting);
      this.set(2);
    }
    mute() {
      this.muted = true;
    }
    unMute() {
      this.muted = false;
    }
    seekTo(seconds) {
      const playing = this.state !== 2;
      if (!playing && fake.lateSeek) {
        this.coming = seconds;
        return;
      }
      this.at = seconds;
      this.since = performance.now();
      if (playing) this.set(1);
    }
    getCurrentTime() {
      return Math.floor(this.now() / STEP) * STEP;
    }
    // Starts the video afresh, so it is no longer stuck.
    loadVideoById({ videoId, startSeconds = 0 }) {
      fake.loads = (fake.loads ?? 0) + 1;
      clearTimeout(this.starting);
      this.video = videoId;
      this.set(-1);
      this.at = startSeconds;
      this.starting = setTimeout(() => this.set(1), 30);
    }
    getVideoLoadedFraction() {
      return (this.now() + fake.loaded) / LENGTH;
    }
    getDuration() {
      return LENGTH;
    }
    getPlayerState() {
      return this.cueing ? 5 : this.state;
    }
    setPlaybackRate(rate) {
      this.at = this.now();
      this.since = performance.now();
      this.rate = rate;
    }
    unloadModule(name) {
      this.unloaded.push(name);
    }
    getIframe() {
      return this.frame;
    }
    destroy() {
      clearTimeout(this.starting);
      this.state = -1;
      this.frame.remove();
      fake.players = fake.players.filter((p) => p !== this);
    }
  }

  window.YT = { Player };
  setTimeout(() => window.onYouTubeIframeAPIReady?.(), 0);
})();
