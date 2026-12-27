/* Menu music: three songs composed by tools/compose.cjs, played in turn. Files are only fetched once music is on. */
const Music = (() => {
  'use strict';
  const songs = [['neon', 'Neon Drive'], ['lounge', 'Late Lobby'], ['highscore', 'High Score']], dir = document.currentScript.src.replace(/music\.js.*/, '');
  let i = Math.random() * songs.length | 0, tape, gain, quiet = 0, fails = 0;
  const load = () => { tape.src = dir + songs[i][0] + '.aac?v=1'; document.dispatchEvent(new Event('song')); };
  return {
    get name() { return songs[i][1]; },
    next() { i = (i + 1) % songs.length; if (tape) load(); else document.dispatchEvent(new Event('song')); },
    // called a few times a second with the wanted volume, 0 to 1. Fades there, and stops the file once it is silent.
    run(volume) {
      if (!tape) {
        if (!volume) return; tape = new Audio(); tape.onended = () => { fails = 0; Music.next(); }; tape.onerror = () => { if (++fails < songs.length) Music.next(); }; load();
        gain = ac.createGain(); gain.gain.value = 0; ac.createMediaElementSource(tape).connect(gain).connect(ac.destination); // not through bus(): its compressor would squeeze the song
      }
      gain.gain.setTargetAtTime(volume * .55, ac.currentTime, volume ? .5 : .25);
      if (volume) { quiet = 0; if (tape.paused && fails < songs.length) tape.play().catch(() => { }); } else if (!tape.paused && ++quiet > 7) tape.pause();
    },
  };
})();
