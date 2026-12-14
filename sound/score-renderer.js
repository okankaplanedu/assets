
async function showScore(piece) {
  const token = ++scoreToken;

  scoreReady = false;
  lastCursorBeat = -1;
  userZoomed = false;
  measureBounds = [];
  beatXTable = [];

  $('staffGutter').classList.remove('ready');

  const holder = $('score');
  holder.innerHTML = '';
  $('scoreState').textContent = 'LOADING SCORE';

  try {
    const modules = window.OKAN_SOUND_MODULES;

    if (!modules) {
      throw new Error('GitHub modules not loaded.');
    }

    if (typeof modules.createMusicXML !== 'function') {
      throw new Error('createMusicXML unavailable.');
    }

    if (typeof modules.ScoreRenderer !== 'function') {
      throw new Error('ScoreRenderer unavailable.');
    }

    if (typeof opensheetmusicdisplay === 'undefined') {
      throw new Error('OSMD unavailable.');
    }

    if (!scoreRenderer) {
      scoreRenderer = new modules.ScoreRenderer({
        OSMD: opensheetmusicdisplay
      });
    }

    const xml = modules.createMusicXML(piece);

    osmd = await scoreRenderer.render(holder, xml);

    if (token !== scoreToken) return;

    fitScoreToHeight(piece);

    scoreReady = true;

    rebuildGutter();
    rebuildMeasureMap();

    $('playheadLine').classList.add('active');

    followScore(0, true);

    $('scoreState').textContent = 'MUSICXML · SVG';

  } catch (error) {
    console.error('Score generation:', error);

    if (token === scoreToken) {
      scoreReady = false;
      $('scoreState').textContent = 'SCORE ERROR';
    }
  }
}
