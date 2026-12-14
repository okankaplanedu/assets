/**
 * Okan Kaplan Sound Lab — MusicXML Core
 * Converts the application's piece/event model into MusicXML 4.0.
 *
 * This module has no DOM or OpenSheetMusicDisplay dependency.
 * Pitch spelling is injected from the host application so its exact TPC
 * and enharmonic policy remains authoritative.
 */

const DURATIONS = [
  [16, "whole", false], [12, "half", true], [8, "half", false],
  [6, "quarter", true], [4, "quarter", false],
  [3, "eighth", true], [2, "eighth", false], [1, "16th", false]
];

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[char]);
}

function piecesOfDuration(value) {
  const result = [];
  let remaining = value;
  while (remaining > 0) {
    const part = DURATIONS.find(item => item[0] <= remaining);
    if (!part) throw new RangeError(`Unsupported duration: ${value}`);
    result.push(part);
    remaining -= part[0];
  }
  return result;
}

function notationTracks(piece, instrument) {
  const events = piece.events
    .filter(event => event.inst === instrument)
    .slice()
    .sort((a, b) => a.beat - b.beat || a.midi - b.midi);

  const tracks = [];
  const ends = [];

  for (const event of events) {
    const start = Math.round(event.beat * 4);
    const end = start + Math.round(event.dur * 4);
    let index = ends.findIndex(trackEnd => trackEnd <= start);

    if (index < 0) {
      index = tracks.length;
      tracks.push([]);
      ends.push(0);
    }

    tracks[index].push({ event, start, end });
    ends[index] = end;
  }

  return tracks.length ? tracks : [[]];
}

function pitchXML(event, chord, piece, spelling) {
  const pair = event.tpc !== undefined
    ? spelling.tpcToSpelling(event.tpc)
    : spelling.noteSpelling(event.midi, 0, chord, piece.keyInfo);

  if (!Array.isArray(pair) || pair.length < 2) {
    throw new TypeError("Pitch spelling callback must return [step, alter].");
  }

  const [step, alter] = pair;
  const octave = Math.floor((event.midi - alter) / 12) - 1;
  return `<pitch><step>${xmlEscape(step)}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch>`;
}

const PARTS = [
  ["oboe", "Oboe", "G", 69],
  ["timpani", "Timpani", "F", 48],
  ["brass", "Horns & Low Brass", "F", 61],
  ["harp", "Harp", "G", 47],
  ["cello", "Cello (arco)", "F", 43],
  ["celloPizz", "Cello (pizzicato)", "F", 46],
  ["contrabass", "Double Bass", "F", 44],
  ["mutedBass", "Muted Bass", "F", 33],
  ["violin", "Violin", "G", 41],
  ["viola", "Viola", "C", 42],
  ["flute", "Flute", "G", 74],
  ["horn", "Bassoon", "F", 71],
  ["clarinet", "Clarinet", "G", 72]
];

function validatePiece(piece, spelling) {
  if (!piece || !Array.isArray(piece.parts) || !Array.isArray(piece.events)) {
    throw new TypeError("piece must contain parts[] and events[].");
  }
  if (!Number.isFinite(piece.totalBars) || piece.totalBars < 1) {
    throw new TypeError("piece.totalBars must be a positive number.");
  }
  if (!spelling || typeof spelling.tpcToSpelling !== "function" ||
      typeof spelling.noteSpelling !== "function") {
    throw new TypeError("Provide tpcToSpelling() and noteSpelling() callbacks.");
  }
  if (!piece.keyInfo && !spelling.defaultKeyInfo) {
    throw new TypeError("Provide piece.keyInfo or spelling.defaultKeyInfo.");
  }
}

export function createMusicXML(piece, spelling) {
  validatePiece(piece, spelling);

  const scoreParts = PARTS.filter(part =>
    piece.parts.includes(part[0]) &&
    piece.events.some(event => event.inst === part[0])
  );

  if (!scoreParts.length) throw new Error("No active part contains notes.");

  const beatsPerBar = piece.beatsPerBar || 3;
  const barTicks = Math.round(beatsPerBar * 4);
  const timeBeats = piece.timeBeats || 6;
  const timeBeatType = piece.timeBeatType || 8;
  const keyMeta = piece.keyInfo || spelling.defaultKeyInfo;
  const titleText = `Okan Kaplan Sound Lab · Opus #${String(piece.editionNumber || 1).padStart(4, "0")}`;
  const subtitleText = `${piece.dnaCode || ""} · ${keyMeta.name} (${timeBeats}/${timeBeatType})`;

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtd/partwise.dtd">',
    `<score-partwise version="4.0"><work><work-number>${xmlEscape("Opus #" + String(piece.editionNumber || 1).padStart(4, "0"))}</work-number><work-title>${xmlEscape(titleText)}</work-title></work><movement-title>${xmlEscape(subtitleText)}</movement-title><identification><creator type="composer">Okan Kaplan Sound Lab</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling></defaults><part-list>`
  ];

  scoreParts.forEach(([id, name], index) => {
    xml.push(`<score-part id="P${index + 1}"><part-name>${xmlEscape(name)}</part-name><part-abbreviation>${xmlEscape(name)}</part-abbreviation><score-instrument id="I${index + 1}"><instrument-name>${xmlEscape(name)}</instrument-name></score-instrument><midi-instrument id="I${index + 1}"><midi-channel>${index >= 9 ? index + 2 : index + 1}</midi-channel><midi-program>${PARTS.find(part => part[0] === id)[3]}</midi-program></midi-instrument></score-part>`);
  });
  xml.push("</part-list>");

  const fermataBars = new Set(piece.fermataBars || []);

  scoreParts.forEach(([instrument, name, clef], partIndex) => {
    const tracks = notationTracks(piece, instrument);
    const phraseEnds = new Map();

    for (const item of tracks[0] || []) {
      const event = item.event;
      const phraseId = event.phrase || event.duoGroup || event.supportBridge ||
        event.themePhrase || event.branchGroup;
      if (!phraseId) continue;

      const group = phraseEnds.get(phraseId);
      if (!group) phraseEnds.set(phraseId, [item, item]);
      else {
        if (item.start < group[0].start) group[0] = item;
        if (item.end > group[1].end) group[1] = item;
      }
    }

    xml.push(`<part id="P${partIndex + 1}">`);
    const lastPizz = Array(tracks.length).fill(false);
    let lastPrintedTerm = "";

    for (let bar = 0; bar < piece.totalBars; bar++) {
      const start = bar * barTicks;
      const end = start + barTicks;
      xml.push(`<measure number="${bar + 1}">`);

      if (bar === 0) {
        xml.push(`<attributes><divisions>4</divisions><key><fifths>${keyMeta.fifths}</fifths><mode>${keyMeta.xmlMode || "minor"}</mode></key><time><beats>${timeBeats}</beats><beat-type>${timeBeatType}</beat-type></time><clef><sign>${clef}</sign><line>${clef === "G" ? 2 : clef === "C" ? 3 : 4}</line></clef></attributes>`);
        if (partIndex === 0) {
          const tempo = Math.round(piece.tempo);
          xml.push(`<direction placement="above"><direction-type><words font-weight="bold">${xmlEscape(piece.tempoTerm?.name || "Andante maestoso")}</words></direction-type><sound tempo="${tempo}"/></direction>`);
          xml.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type></direction>`);
        }
      }

      if (partIndex === 0 && bar > 0 && Array.isArray(piece.tempoMap)) {
        const marker = piece.tempoMap.find(item => Math.abs(item.beat - bar * beatsPerBar) < 0.05);
        if (marker) {
          if (marker.dyn && ["pp", "p", "mp", "mf", "f", "ff"].includes(marker.dyn)) {
            xml.push(`<direction placement="below"><direction-type><dynamics><${marker.dyn}/></dynamics></direction-type></direction>`);
          }
          if (marker.term && marker.term !== lastPrintedTerm) {
            lastPrintedTerm = marker.term;
            xml.push(`<direction placement="above"><direction-type><words font-style="italic">${xmlEscape(marker.term)}</words></direction-type><sound tempo="${Math.round(marker.bpm)}"/></direction>`);
          } else {
            xml.push(`<sound tempo="${Math.round(marker.bpm)}"/>`);
          }
        }
      }

      tracks.forEach((track, voiceIndex) => {
        if (voiceIndex > 0) xml.push(`<backup><duration>${barTicks}</duration></backup>`);
        const barItems = track.filter(item => item.end > start && item.start < end);

        if (!barItems.length) {
          xml.push(`<note${voiceIndex > 0 ? ' print-object="no"' : ""}><rest measure="yes"/><duration>${barTicks}</duration><voice>${voiceIndex + 1}</voice></note>`);
          return;
        }

        let cursor = start;
        const addRest = duration => {
          for (const [ticks, type, dotted] of piecesOfDuration(duration)) {
            xml.push(`<note${voiceIndex > 0 ? ' print-object="no"' : ""}><rest/><duration>${ticks}</duration><voice>${voiceIndex + 1}</voice><type>${type}</type>${dotted ? "<dot/>" : ""}</note>`);
          }
        };

        for (const item of barItems) {
          const segmentStart = Math.max(item.start, start);
          const segmentEnd = Math.min(item.end, end);
          const event = item.event;
          if (segmentStart > cursor) addRest(segmentStart - cursor);

          if ((instrument === "cello" || instrument === "celloPizz") && item.start === segmentStart) {
            const pizzicato = event.articulation === "pizz";
            if (pizzicato !== lastPizz[voiceIndex]) {
              xml.push(`<direction placement="above"><direction-type><words>${pizzicato ? "pizz." : "arco"}</words></direction-type><voice>${voiceIndex + 1}</voice></direction>`);
              lastPizz[voiceIndex] = pizzicato;
            }
          }

          if (instrument === "timpani" && item.start === segmentStart && event.marking) {
            xml.push(`<direction placement="above"><direction-type><words font-style="italic">${xmlEscape(event.marking)}</words></direction-type><voice>${voiceIndex + 1}</voice></direction>`);
          }

          const chunks = piecesOfDuration(segmentEnd - segmentStart);
          let offset = segmentStart;
          const isLastFermataNote = voiceIndex === 0 && fermataBars.has(bar) && segmentEnd === end;
          const phraseId = event.phrase || event.duoGroup || event.supportBridge ||
            event.themePhrase || event.branchGroup;
          const group = voiceIndex === 0 && phraseId ? phraseEnds.get(phraseId) : null;
          const canSlur = Boolean(group && group[0] !== group[1]);

          chunks.forEach(([ticks, type, dotted], chunkIndex) => {
            const tieStop = offset > item.start;
            const tieStart = offset + ticks < item.end;
            const slurStart = canSlur && group[0] === item && offset === item.start;
            const slurStop = canSlur && group[1] === item && offset + ticks === item.end;
            const fermata = isLastFermataNote && chunkIndex === chunks.length - 1 && !tieStart;
            const articulation = event.articulation === "staccato" ? "<staccato/>" :
              event.articulation === "tenuto" ? "<tenuto/>" :
              event.articulation === "accent" ? "<accent/>" : "";
            const bow = event.bow === "down" ? "<down-bow/>" :
              event.bow === "up" ? "<up-bow/>" : "";
            const notations =
              (tieStop ? '<tied type="stop"/>' : "") +
              (tieStart ? '<tied type="start"/>' : "") +
              (slurStart ? '<slur type="start" number="1"/>' : "") +
              (slurStop ? '<slur type="stop" number="1"/>' : "") +
              (fermata ? '<fermata type="upright"/>' : "") +
              (articulation && !tieStart ? `<articulations>${articulation}</articulations>` : "") +
              (bow && offset === item.start ? `<technical>${bow}</technical>` : "") +
              (event.technique === "roll" ? '<ornaments><tremolo type="single">3</tremolo></ornaments>' : "");

            xml.push(`<note>${pitchXML(event, piece.harmony?.[bar], piece, spelling)}<duration>${ticks}</duration>${tieStop ? '<tie type="stop"/>' : ""}${tieStart ? '<tie type="start"/>' : ""}<voice>${voiceIndex + 1}</voice><type>${type}</type>${dotted ? "<dot/>" : ""}${event.technique === "rim" ? '<notehead>x</notehead>' : ""}${notations ? `<notations>${notations}</notations>` : ""}</note>`);
            offset += ticks;
          });

          cursor = segmentEnd;
        }

        if (cursor < end) addRest(end - cursor);
      });

      xml.push("</measure>");
    }

    xml.push(`<measure number="${piece.totalBars + 1}" implicit="yes">${partIndex === 0 ? '<direction placement="above"><direction-type><words font-style="italic">Morendo · Fine</words></direction-type><sound tempo="50"/></direction>' : ""}<note><rest measure="yes"/><duration>${barTicks}</duration><voice>1</voice><notations><fermata type="upright"/></notations></note></measure>`);
    xml.push("</part>");
  });

  xml.push("</score-partwise>");
  return xml.join("");
}

export { xmlEscape, piecesOfDuration, notationTracks };
