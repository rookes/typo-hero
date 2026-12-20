// A stand-in for YouTube's iframe player API, for tests: the same calls and states, with a
// clock in place of a video. Load it as a script, or import it, before the player asks for
// the API. Like YouTube, it reports the time only a few times a second. Tests can look at
// window.fakeYouTube: the players made, and switches to make the next play fail.
(() => {
  const STEP = 0.25; // seconds between time reports
  const fake = (window.fakeYouTube = window.fakeYouTube || {
    players: [],
    /** Set to keep playVideo from starting, as a browser's autoplay rules can. */
    refusePlay: false,
    /** Set to an error code to make the next playVideo report it, and not play. */
    failNextPlay: 0,
  });

  class Player {
    constructor(element, options) {
      this.options = options;
      this.state = -1;
      this.cueing = false;
      this.rate = 1;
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
    now() {
      if (this.state !== 1) return this.at;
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
      if (fake.refusePlay) return;
      this.set(3);
      setTimeout(() => this.state === 3 && this.set(1), 30);
    }
    pauseVideo() {
      this.set(2);
    }
    seekTo(seconds) {
      const playing = this.state !== 2;
      this.at = seconds;
      this.since = performance.now();
      if (playing) this.set(1);
    }
    getCurrentTime() {
      return Math.floor(this.now() / STEP) * STEP;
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
      this.state = -1;
      this.frame.remove();
      fake.players = fake.players.filter((p) => p !== this);
    }
  }

  window.YT = { Player };
  setTimeout(() => window.onYouTubeIframeAPIReady?.(), 0);
})();
