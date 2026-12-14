# Okan Kaplan Sound Lab — MusicXML modules

This package separates two responsibilities that were previously mixed into the main application:

- `musicxml-core.js`: converts the application's `piece` data into MusicXML 4.0. It has no DOM or OSMD dependency.
- `score-renderer.js`: displays MusicXML through OpenSheetMusicDisplay (OSMD). It does not generate notation data.

## Important integration contract

The original application owns the exact pitch-spelling rules. The MusicXML core therefore receives those functions explicitly rather than guessing their behavior:

```js
import { createMusicXML } from "./musicxml-core.js";

const xml = createMusicXML(currentPiece, {
  tpcToSpelling,
  noteSpelling,
  defaultKeyInfo: SYMPHONIC_MODES[0]
});
```

If `currentPiece.keyInfo` is present, it is used; otherwise `defaultKeyInfo` is required.

## Render a score

Load OpenSheetMusicDisplay before using the renderer, then:

```js
import { ScoreRenderer } from "./score-renderer.js";

const renderer = new ScoreRenderer();
await renderer.render(document.querySelector("#score"), xml);
```

## Script loading in a plain HTML page

Use module scripts:

```html
<script src="https://cdn.jsdelivr.net/npm/opensheetmusicdisplay@latest/build/opensheetmusicdisplay.min.js"></script>
<script type="module">
  import { createMusicXML } from "https://okankaplanedu.github.io/assets/sound/musicxml-core.js";
  import { ScoreRenderer } from "https://okankaplanedu.github.io/assets/sound/score-renderer.js";

  // Supply the host application's tpcToSpelling, noteSpelling and piece data.
</script>
```

## What is not migrated yet

The supplied source also contained application-specific visual synchronization:
fixed clef strip, staff labels, measure-to-pixel mapping, moving playhead, and scroll-follow behavior. Those routines depend on the main page's exact DOM IDs and global state (`current`, `running`, `$`, `clamp`, `lerp`). They should be moved into a third `score-ui-controller.js` only after the main HTML and its DOM structure are available. This avoids silently breaking the existing score interface.

## Source compatibility

The original file excerpt did not include definitions for `tpcToSpelling`, `noteSpelling`, `SYMPHONIC_MODES`, `$`, `clamp`, or `lerp`. The new core exposes the pitch-spelling dependency explicitly. The renderer keeps OSMD as a separate dependency.

## Validation checklist

- [ ] Serve both files from GitHub Pages with the correct MIME type.
- [ ] Import `createMusicXML` from a `type="module"` script.
- [ ] Pass the real pitch-spelling callbacks from the main application.
- [ ] Generate MusicXML and open it in MuseScore or another MusicXML reader.
- [ ] Render the same XML through OSMD.
- [ ] Migrate the original gutter/playhead controller after inspecting the main HTML.
