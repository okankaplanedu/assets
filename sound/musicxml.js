  function xmlEscape(v){return String(v).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[x]))}
    const DURATIONS=[[16,'whole',false],[12,'half',true],[8,'half',false],[6,'quarter',true],[4,'quarter',false],[3,'eighth',true],[2,'eighth',false],[1,'16th',false]];
    function piecesOfDuration(n){let out=[];while(n>0){let x=DURATIONS.find(d=>d[0]<=n);if(!x)break;out.push(x);n-=x[0]}return out}

    // Exact TPC -> MusicXML <pitch> (zero enharmonic error by mathematical identity!)
    function pitchXML(e,chord,piece){
      const [step,alt]=(e.tpc!==undefined)?tpcToSpelling(e.tpc):noteSpelling(e.midi,0,chord,piece?.keyInfo);
      const oct=Math.floor((e.midi-alt)/12)-1;
      return `<pitch><step>${step}</step>${alt?`<alter>${alt}</alter>`:''}<octave>${oct}</octave></pitch>`;
    }

    function notationTracks(piece,inst){let events=piece.events.filter(e=>e.inst===inst).slice().sort((a,b)=>a.beat-b.beat||a.midi-b.midi),tracks=[],ends=[];for(const e of events){let start=Math.round(e.beat*4),end=start+Math.round(e.dur*4),idx=ends.findIndex(t=>t<=start);if(idx<0){idx=tracks.length;tracks.push([]);ends.push(0)}tracks[idx].push({event:e,start,end});ends[idx]=end}return tracks.length?tracks:[[]]}

    function createMusicXML(piece){
      const allParts=[['oboe','Oboe','G',69],['timpani','Timpani','F',48],['brass','Horns & Low Brass','F',61],['harp','Harp','G',47],['cello','Cello (arco)','F',43],['celloPizz','Cello (pizzicato)','F',46],['contrabass','Double Bass','F',44],['mutedBass','Muted Bass','F',33],['violin','Violin','G',41],['viola','Viola','C',42],['flute','Flute','G',74],['horn','Bassoon','F',71],['clarinet','Clarinet','G',72]];
      const scoreParts=allParts.filter(x=>piece.parts.includes(x[0])&&piece.events.some(e=>e.inst===x[0]));
      if(!scoreParts.length)throw Error('No active part contains notes');
      const beatsPerBar=piece.beatsPerBar||3,barTicks=Math.round(beatsPerBar*4);
      const timeBeats=piece.timeBeats||6,timeBeatType=piece.timeBeatType||8;
      const keyMeta=piece.keyInfo||SYMPHONIC_MODES[0];
      const titleText=`Okan Kaplan Sound Lab · Opus #${String(piece.editionNumber||1).padStart(4,'0')}`;
      const subtitleText=`${piece.dnaCode||''} · ${keyMeta.name} (${timeBeats}/${timeBeatType})`;

      let xml=['<?xml version="1.0" encoding="UTF-8"?>','<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtd/partwise.dtd">',`<score-partwise version="4.0"><work><work-number>${xmlEscape('Opus #' + String(piece.editionNumber||1).padStart(4,'0'))}</work-number><work-title>${xmlEscape(titleText)}</work-title></work><movement-title>${xmlEscape(subtitleText)}</movement-title><identification><creator type="composer">Okan Kaplan Sound Lab</creator></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling></defaults><part-list>`];
      scoreParts.forEach(([id,name,clef,program],i)=>{xml.push(`<score-part id="P${i+1}"><part-name>${xmlEscape(name)}</part-name><part-abbreviation>${xmlEscape(name)}</part-abbreviation><score-instrument id="I${i+1}"><instrument-name>${xmlEscape(name)}</instrument-name></score-instrument><midi-instrument id="I${i+1}"><midi-channel>${i>=9?i+2:i+1}</midi-channel><midi-program>${program}</midi-program></midi-instrument></score-part>`)});
      xml.push('</part-list>');

      const fermataBars=new Set(piece.fermataBars||[]);
      scoreParts.forEach(([inst,name,clef],pi)=>{
        const tracks=notationTracks(piece,inst),phraseEnds=new Map();
        const t0=tracks[0]||[];
        for(const item of t0){
          const e=item.event;
          const pid=e.phrase||e.duoGroup||e.supportBridge||e.themePhrase||e.branchGroup;
          if(!pid)continue;
          const g=phraseEnds.get(pid);
          if(!g)phraseEnds.set(pid,[item,item]);
          else{if(item.start<g[0].start)g[0]=item;if(item.end>g[1].end)g[1]=item;}
        }

        xml.push(`<part id="P${pi+1}">`);let lastPizz=Array(tracks.length).fill(false),lastPrintedTerm='';
        for(let bar=0;bar<piece.totalBars;bar++){
          const start=bar*barTicks,end=start+barTicks;
          xml.push(`<measure number="${bar+1}">`);
          if(bar===0){
            xml.push(`<attributes><divisions>4</divisions><key><fifths>${keyMeta.fifths}</fifths><mode>${keyMeta.xmlMode||'minor'}</mode></key><time><beats>${timeBeats}</beats><beat-type>${timeBeatType}</beat-type></time><clef><sign>${clef}</sign><line>${clef==='G'?2:clef==='C'?3:4}</line></clef></attributes>`);
            if(pi===0){
              xml.push(`<direction placement="above"><direction-type><words font-weight="bold">${xmlEscape(piece.tempoTerm?.name||'Andante maestoso')}</words></direction-type><sound tempo="${Math.round(piece.tempo)}"/></direction>`);
              xml.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(piece.tempo)}</per-minute></metronome></direction-type></direction>`);
            }
          }
          if(pi===0&&bar>0&&Array.isArray(piece.tempoMap)){
            const marker=piece.tempoMap.find(x=>Math.abs(x.beat-bar*beatsPerBar)<.05);
            if(marker){
              if(marker.dyn&&['pp','p','mp','mf','f','ff'].includes(marker.dyn))xml.push(`<direction placement="below"><direction-type><dynamics><${marker.dyn}/></dynamics></direction-type></direction>`);
              if(marker.term&&marker.term!==lastPrintedTerm){lastPrintedTerm=marker.term;xml.push(`<direction placement="above"><direction-type><words font-style="italic">${xmlEscape(marker.term)}</words></direction-type><sound tempo="${Math.round(marker.bpm)}"/></direction>`);}
              else xml.push(`<sound tempo="${Math.round(marker.bpm)}"/>`);
            }
          }
          tracks.forEach((track,v)=>{
            if(v>0)xml.push(`<backup><duration>${barTicks}</duration></backup>`);
            const barItems=track.filter(item=>item.end>start&&item.start<end);
            if(!barItems.length){
              xml.push(`<note${v>0?' print-object="no"':''}><rest measure="yes"/><duration>${barTicks}</duration><voice>${v+1}</voice></note>`);
              return;
            }
            let cursor=start;
            function rest(n){for(const [ticks,type,dot] of piecesOfDuration(n))xml.push(`<note${v>0?' print-object="no"':''}><rest/><duration>${ticks}</duration><voice>${v+1}</voice><type>${type}</type>${dot?'<dot/>':''}</note>`)}
            for(const item of barItems){
              let segStart=Math.max(item.start,start),segEnd=Math.min(item.end,end),e=item.event;
              if(segStart>cursor)rest(segStart-cursor);
              if((inst==='cello'||inst==='celloPizz')&&item.start===segStart){let pizz=e.articulation==='pizz';if(pizz!==lastPizz[v]){xml.push(`<direction placement="above"><direction-type><words>${pizz?'pizz.':'arco'}</words></direction-type><voice>${v+1}</voice></direction>`);lastPizz[v]=pizz}}
              if(inst==='timpani'&&item.start===segStart&&e.marking)xml.push(`<direction placement="above"><direction-type><words font-style="italic">${xmlEscape(e.marking)}</words></direction-type><voice>${v+1}</voice></direction>`);
              let chunks=piecesOfDuration(segEnd-segStart),offset=segStart;
              const isLastNoteInFermataBar=v===0&&fermataBars.has(bar)&&segEnd===end;
              const pid=e.phrase||e.duoGroup||e.supportBridge||e.themePhrase||e.branchGroup;
              const group=(v===0&&pid)?phraseEnds.get(pid):null;
              const canSlur=!!(group&&group[0]!==group[1]);
              for(let ci=0;ci<chunks.length;ci++){
                const [ticks,type,dot]=chunks[ci];
                let tieStop=offset>item.start,tieStart=offset+ticks<item.end;
                let slurStart=canSlur&&group[0]===item&&offset===item.start;
                let slurStop=canSlur&&group[1]===item&&offset+ticks===item.end;
                let hasFermata=isLastNoteInFermataBar&&ci===chunks.length-1&&!tieStart;
                let artTag=e.articulation==='staccato'?'<staccato/>':e.articulation==='tenuto'?'<tenuto/>':e.articulation==='accent'?'<accent/>':'';
                let bowTag=(e.bow==='down'?'<down-bow/>':e.bow==='up'?'<up-bow/>':'');
                let marks=(tieStop?'<tied type="stop"/>':'')+(tieStart?'<tied type="start"/>':'')+(slurStart?'<slur type="start" number="1"/>':'')+(slurStop?'<slur type="stop" number="1"/>':'')+(hasFermata?'<fermata type="upright"/>':'')+(artTag&&!tieStart?`<articulations>${artTag}</articulations>`:'')+(bowTag&&offset===item.start?`<technical>${bowTag}</technical>`:'')+(e.technique==='roll'?'<ornaments><tremolo type="single">3</tremolo></ornaments>':'');
                xml.push(`<note>${pitchXML(e,piece.harmony[bar],piece)}<duration>${ticks}</duration>${tieStop?'<tie type="stop"/>':''}${tieStart?'<tie type="start"/>':''}<voice>${v+1}</voice><type>${type}</type>${dot?'<dot/>':''}${e.technique==='rim'?'<notehead>x</notehead>':''}${marks?`<notations>${marks}</notations>`:''}</note>`);
                offset+=ticks;
              }
              cursor=segEnd;
            }
            if(cursor<end)rest(end-cursor);
          });
          xml.push('</measure>');
        }
        xml.push(`<measure number="${piece.totalBars+1}" implicit="yes">${pi===0?'<direction placement="above"><direction-type><words font-style="italic">Morendo · Fine</words></direction-type><sound tempo="50"/></direction>':''}<note><rest measure="yes"/><duration>${barTicks}</duration><voice>1</voice><notations><fermata type="upright"/></notations></note></measure>`);
        xml.push('</part>');
      });
      xml.push('</score-partwise>');
      return xml.join('');
    }

    let osmd=null,scoreReady=false,scoreToken=0,lastCursorBeat=-1,measureBounds=[],beatXTable=[],scoreRaf=0;
    function syncGutterScroll(){
      const inner=$('staffInner'),clefInner=$('clefInner'),vp=$('scoreViewport');
      const y=vp?-vp.scrollTop:0;
      if(inner)inner.style.transform=`translateY(${y}px)`;
      if(clefInner)clefInner.style.transform=`translateY(${y}px)`;
    }
    function conveyorAnchor(){const vp=$('scoreViewport');return vp?clamp(Math.round(vp.clientWidth*0.18),105,220):160;}
    function positionFixedPlayhead(){
      const vp=$('scoreViewport'),pl=$('playheadLine');
      if(!vp||!pl)return 180;
      const anchor=conveyorAnchor();
      pl.style.left=(vp.offsetLeft+anchor)+'px';
      return anchor;
    }
    function rebuildMeasureMap(){
      measureBounds=[];beatXTable=[];
      const scoreEl=$('score'),vp=$('scoreViewport'),svg=scoreEl?.querySelector('svg');
      if(!scoreEl||!vp||!svg||!current||!osmd?.GraphicSheet?.MeasureList)return;
      const anchor=positionFixedPlayhead();
      scoreEl.style.transform='translate3d(0px, 0px, 0px)';
      vp.scrollLeft=0;
      scoreEl.style.paddingLeft=anchor+'px';
      scoreEl.style.paddingRight=Math.max(420,vp.clientWidth)+'px';

      const scoreRect=scoreEl.getBoundingClientRect();
      const svgRect=svg.getBoundingClientRect();
      const vb=svg.viewBox?.baseVal;
      const scaleX=(vb&&vb.width>0)?svgRect.width/vb.width:(osmd.Zoom||1);
      const svgOffsetX=svgRect.left-scoreRect.left;
      const ml=osmd.GraphicSheet.MeasureList;
      const bpb=current.beatsPerBar||3;
      const pts=[];

      for(let m=0;m<ml.length;m++){
        const row=ml[m]||[];
        const gm=row.find(x=>x&&typeof x.getVFStave==='function');
        if(!gm)continue;
        const st=gm.getVFStave();
        if(!st)continue;
        const xLeft=svgOffsetX+(m===0&&typeof st.getNoteStartX==='function'?st.getNoteStartX():st.getX())*scaleX;
        const xRight=svgOffsetX+(st.getX()+st.getWidth())*scaleX;
        const xEnd=Math.max(xLeft+14,xRight);
        measureBounds.push({bar:m,xStart:xLeft,xEnd});

        const barPts=new Map();
        for(const cell of row){
          if(!cell?.staffEntries)continue;
          for(const se of cell.staffEntries){
            const rel=se.relInMeasureTimestamp?.RealValue;
            if(!Number.isFinite(rel)||rel<0)continue;
            const b=m*bpb+rel*4;
            const qb=Math.round(b*64);
            let hasNote=false,px=NaN;
            const gves=se.graphicalVoiceEntries||[];
            for(const gve of gves){
              const notes=gve?.notes||[];
              if(notes.some(gn=>gn?.sourceNote&&!gn.sourceNote.isRest()))hasNote=true;
              const vfn=gve?.vfStaveNote;
              if(!Number.isFinite(px)&&vfn&&typeof vfn.getAbsoluteX==='function'){
                const axVf=vfn.getAbsoluteX();
                if(Number.isFinite(axVf))px=svgOffsetX+axVf*scaleX;
              }
            }
            if(!hasNote&&rel<0.002)continue;
            if(!Number.isFinite(px)){
              const ax=se.PositionAndShape?.AbsolutePosition?.x;
              px=Number.isFinite(ax)?(svgOffsetX+ax*10*scaleX):lerp(xLeft,xEnd,clamp((rel*4)/bpb,0,1));
            }
            px=clamp(px,xLeft,Math.max(xLeft+1,xEnd-1));
            const prev=barPts.get(qb);
            if(!prev||(hasNote&&!prev.hasNote)||(hasNote===prev.hasNote&&px<prev.x))barPts.set(qb,{beat:b,x:px,hasNote});
          }
        }
        const qStart=Math.round(m*bpb*64);
        if(!barPts.has(qStart))barPts.set(qStart,{beat:m*bpb,x:xLeft,hasNote:false});
        const sortedBar=[...barPts.values()].sort((a,b)=>a.beat-b.beat);
        for(const p of sortedBar)pts.push({beat:p.beat,x:p.x});
      }
      if(measureBounds.length)pts.push({beat:ml.length*bpb,x:measureBounds[measureBounds.length-1].xEnd});
      pts.sort((a,b)=>a.beat-b.beat||a.x-b.x);
      let lastB=-1,lastX=0;
      for(const p of pts){if(p.beat>lastB+0.01&&p.x>=lastX){beatXTable.push(p);lastB=p.beat;lastX=p.x;}}
    }
    function rebuildGutter(){
      const gutter=$('staffGutter'),inner=$('staffInner'),clefStrip=$('fixedClefStrip'),clefInner=$('clefInner'),vp=$('scoreViewport'),svg=$('score')?.querySelector('svg');
      if(!gutter||!inner||!vp||!svg||!current)return;
      const partNames={oboe:'Oboe (G)',timpani:'Timpani (F)',brass:'Brass (F)',harp:'Harp (G)',cello:'Cello arco (F)',celloPizz:'Cello pizz (F)',contrabass:'D. Bass (F)',mutedBass:'Muted Bass (F)',violin:'Violin (G)',viola:'Viola (C)',flute:'Flute (G)',horn:'Bassoon (F)',clarinet:'Clarinet (G)'};
      const allOrder=['oboe','brass','timpani','harp','cello','celloPizz','contrabass','mutedBass','violin','viola','flute','horn','clarinet'];
      const active=allOrder.filter(p=>current.parts.includes(p)&&current.events.some(e=>e.inst===p));
      const vpRect=vp.getBoundingClientRect();
      const svgRect=svg.getBoundingClientRect();
      const vb=svg.viewBox?.baseVal;
      const scaleX=(vb&&vb.width>0)?svgRect.width/vb.width:(osmd?.Zoom||1);
      const scaleY=(vb&&vb.height>0)?svgRect.height/vb.height:(osmd?.Zoom||1);
      const svgTopInContent=(svgRect.top-vpRect.top)+vp.scrollTop;

      const ys=[];
      const ml0=osmd?.GraphicSheet?.MeasureList?.[0];
      let firstStave=null;
      const allStaves0=[];
      if(Array.isArray(ml0)){
        for(const gm of ml0){
          if(!gm)continue;
          let yCenter=null;
          try{
            const st=typeof gm.getVFStave==='function'?gm.getVFStave():null;
            if(st){if(!firstStave)firstStave=st;allStaves0.push(st);}
            if(st&&typeof st.getYForLine==='function')yCenter=svgTopInContent+st.getYForLine(2)*scaleY;
          }catch(_){}
          if(yCenter===null&&gm.PositionAndShape?.AbsolutePosition)yCenter=svgTopInContent+(gm.PositionAndShape.AbsolutePosition.y*10+20)*(osmd?.Zoom||1);
          if(yCenter!==null&&Number.isFinite(yCenter))ys.push(Math.round(yCenter));
        }
      }

      inner.innerHTML='';
      active.forEach((p,idx)=>{
        const el=document.createElement('div');
        el.className='staff-label';
        el.textContent=partNames[p]||p;
        el.style.top=(ys[idx]!==undefined?ys[idx]:(78+idx*82))+'px';
        inner.appendChild(el);
      });

      if(clefStrip&&clefInner&&firstStave&&vb&&vb.width>0&&vb.height>0){
        svg.querySelectorAll('[data-clef-pin-hidden]').forEach(el=>{el.style.display='';delete el.dataset.clefPinHidden});
        svg.querySelectorAll('[data-staff-ext]').forEach(el=>el.remove());

        const noteStartVb=typeof firstStave.getNoteStartX==='function'?firstStave.getNoteStartX():(firstStave.getX()+75);
        const cropStartVb=Math.max(0,firstStave.getX()-10);
        const cropEndVb=Math.max(cropStartVb+28,noteStartVb-3);
        const stripW=Math.max(46,Math.round((cropEndVb-cropStartVb)*scaleX));
        clefStrip.style.width=stripW+'px';

        const clone=svg.cloneNode(true);
        clone.querySelectorAll('.vf-stavenote,.vf-stavetempo,.vf-stavetie,.vf-beam').forEach(el=>el.remove());
        clone.setAttribute('viewBox',`${cropStartVb.toFixed(2)} 0 ${(cropEndVb-cropStartVb).toFixed(2)} ${vb.height}`);
        clone.setAttribute('width',String(stripW));
        clone.setAttribute('height',String(Math.round(svgRect.height)));
        clone.style.position='absolute';clone.style.left='0px';
        clone.style.top=Math.round(svgTopInContent)+'px';
        clone.style.width=stripW+'px';clone.style.height=Math.round(svgRect.height)+'px';
        clefInner.innerHTML='';clefInner.appendChild(clone);

        svg.querySelectorAll('.vf-clef,.vf-keysignature,.vf-timesignature,.vf-bpm').forEach(el=>{
          try{const bb=el.getBBox();if(bb&&bb.x<noteStartVb-1){el.style.display='none';el.dataset.clefPinHidden='1';}}catch(_){}
        });
        svg.style.overflow='visible';
        const extStartVb=-Math.max(260,(vp.clientWidth*0.25))/Math.max(0.2,scaleX);
        const extEndVb=firstStave.getX()+2;
        const ns='http://www.w3.org/2000/svg';
        for(const st of allStaves0){
          if(typeof st.getYForLine!=='function')continue;
          for(let ln=0;ln<5;ln++){
            const y=st.getYForLine(ln);if(!Number.isFinite(y))continue;
            const line=document.createElementNS(ns,'line');
            line.setAttribute('x1',extStartVb.toFixed(1));line.setAttribute('y1',y.toFixed(2));
            line.setAttribute('x2',extEndVb.toFixed(1));line.setAttribute('y2',y.toFixed(2));
            line.setAttribute('stroke','#222222');line.setAttribute('stroke-width','1');
            line.setAttribute('data-staff-ext','1');svg.appendChild(line);
          }
        }
      }
      gutter.classList.add('ready');
      syncGutterScroll();
    }
    function beatToSvgX(beat){
      if(!current)return 0;
      if(beatXTable.length>=2){
        if(beat<=beatXTable[0].beat){
          if(beatXTable[0].beat<=0.01)return beatXTable[0].x;
          const m0=measureBounds[0];
          return m0?lerp(m0.xStart,beatXTable[0].x,clamp(beat/beatXTable[0].beat,0,1)):beatXTable[0].x;
        }
        const last=beatXTable[beatXTable.length-1];
        if(beat>=last.beat){const mLast=measureBounds[measureBounds.length-1];return mLast?Math.max(last.x,mLast.xEnd):last.x;}
        let lo=0,hi=beatXTable.length-1;
        while(lo+1<hi){const mid=(lo+hi)>>1;if(beatXTable[mid].beat<=beat)lo=mid;else hi=mid;}
        const a=beatXTable[lo],b=beatXTable[hi];
        return lerp(a.x,b.x,clamp((beat-a.beat)/Math.max(0.001,b.beat-a.beat),0,1));
      }
      if(!measureBounds.length)return 0;
      const bpb=current.beatsPerBar||3;
      const bar=clamp(Math.floor(beat/bpb),0,measureBounds.length-1);
      const mb=measureBounds[bar]||measureBounds[measureBounds.length-1];
      return lerp(mb.xStart,mb.xEnd,clamp((beat-bar*bpb)/bpb,0,1));
    }
    let userZoomed=false;
    function fitScoreToHeight(piece){
      const vp=$('scoreViewport'),holder=$('score');
      if(!osmd||!vp||!holder)return;
      const vpH=Math.max(240,vp.clientHeight||500);
      const partCount=Math.max(4,(piece?.parts||current?.parts||[]).length||8);
      osmd.Zoom=clamp((vpH-12)/(partCount*118+65),0.20,0.90);
      osmd.render();
      for(let pass=0;pass<2;pass++){
        const svg=holder.querySelector('svg');
        const svgH=svg?.getBoundingClientRect().height||0;
        if(!svgH||svgH<=0)break;
        const targetH=vpH-10;
        if(svgH<=targetH&&svgH>=vpH-44)break;
        const nextZoom=clamp(osmd.Zoom*(targetH/svgH),0.20,0.92);
        if(Math.abs(nextZoom-osmd.Zoom)<0.012)break;
        osmd.Zoom=nextZoom;osmd.render();
      }
      if(osmd.cursor)osmd.cursor.hide();
    }
    async function showScore(piece){
      const token=++scoreToken;scoreReady=false;lastCursorBeat=-1;userZoomed=false;measureBounds=[];beatXTable=[];
      $('staffGutter').classList.remove('ready');
      const holder=$('score');holder.innerHTML='';$('scoreState').textContent='LOADING SCORE';
      try{
        if(typeof opensheetmusicdisplay==='undefined')throw Error('Score renderer failed to load');
        osmd=new opensheetmusicdisplay.OpenSheetMusicDisplay(holder,{autoResize:false,backend:'svg',drawingParameters:'compact',renderSingleHorizontalStaffline:true,drawPartNames:false,drawTitle:false,drawSubtitle:false,drawComposer:false,drawCredits:false});
        await osmd.load(createMusicXML(piece));
        if(token!==scoreToken)return;
        fitScoreToHeight(piece);
        scoreReady=true;
        rebuildGutter();
        rebuildMeasureMap();
        const pl=$('playheadLine');if(pl)pl.classList.add('active');
        followScore(0,true);
        $('scoreState').textContent='MUSICXML · SVG';
      }catch(e){
        console.error('Score generation:',e);
        if(token===scoreToken)$('scoreState').textContent='SCORE ERROR';
      }
    }
    function followScore(beat,forceSnap=false){
      if(!scoreReady||!current||beat<0)return;
      try{
        if(!measureBounds.length)rebuildMeasureMap();
        const anchor=positionFixedPlayhead();
        const pl=$('playheadLine'),scoreEl=$('score'),view=$('scoreViewport');
        const x=beatToSvgX(beat);
        if(pl){
          pl.classList.add('active');
          if(running&&!forceSnap){
            const hitting=current.events.some(e=>(e.inst==='oboe'||e.inst==='harp'||e.inst==='violin'||e.inst==='timpani'||e.inst==='brass')&&Math.abs(e.beat-beat)<0.07);
            pl.classList.toggle('impact',hitting);
          }else pl.classList.remove('impact');
        }
        if(scoreEl&&view&&Number.isFinite(x)){
          const totalW=Math.max(scoreEl.scrollWidth,scoreEl.getBoundingClientRect().width);
          const maxDx=Math.max(0,totalW-view.clientWidth);
          const dx=clamp(x-anchor,0,maxDx);
          scoreEl.style.transform=`translate3d(${-dx.toFixed(2)}px, 0, 0)`;
        }
        lastCursorBeat=beat;
      }catch(e){console.warn('Playhead:',e);}
    }
    function downloadText(filename,text,type){let url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 
