/**
 * Okan Kaplan Sound Lab — Score Renderer adapter
 *
 * This is intentionally separate from MusicXML generation.
 * It renders a MusicXML string through OpenSheetMusicDisplay (OSMD).
 * The application's custom staff gutter, moving playhead and scroll-follow
 * logic remain in the host UI until their DOM contract is migrated.
 */

export class ScoreRenderer {
  constructor({ OSMD = globalThis.opensheetmusicdisplay, options = {} } = {}) {
    if (!OSMD?.OpenSheetMusicDisplay) {
      throw new Error("OpenSheetMusicDisplay is not available.");
    }
    this.OSMD = OSMD;
    this.options = options;
    this.instance = null;
  }

  async render(container, musicXML) {
    if (!(container instanceof Element)) {
      throw new TypeError("render() requires a score container Element.");
    }
    if (typeof musicXML !== "string" || !musicXML.includes("<score-partwise")) {
      throw new TypeError("render() requires valid MusicXML score-partwise text.");
    }

    this.instance = new this.OSMD.OpenSheetMusicDisplay(container, {
      autoResize: false,
      backend: "svg",
      drawingParameters: "compact",
      renderSingleHorizontalStaffline: true,
      drawPartNames: false,
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawCredits: false,
      ...this.options
    });

    await this.instance.load(musicXML);
    this.instance.render();
    this.instance.cursor?.hide();
    return this.instance;
  }

  setZoom(value) {
    if (!this.instance) throw new Error("Render a score before setting zoom.");
    if (!Number.isFinite(value) || value <= 0) throw new RangeError("Zoom must be positive.");
    this.instance.Zoom = value;
    this.instance.render();
  }

  clear(container) {
    this.instance = null;
    if (container instanceof Element) container.replaceChildren();
  }
}
