/* Z voice-to-voice call (ElevenLabs Conversational AI) inside the Chatbot page.
   1. GET  /chat/voice/session/  -> signed WebSocket URL (the API key stays on the server)
   2. mic -> 16 kHz PCM chunks -> WebSocket; agent audio chunks -> speakers
   3. the agent's tool `query_zee_database` runs here: POST /chat/voice/ask/ -> database answer + table,
      the answer goes back to the agent (it speaks it) and the table is shown in the chat. */
(function () {
  'use strict';
  var root = document.getElementById('chat');
  var btn = document.getElementById('voiceBtn');
  var dock = document.getElementById('vdock');
  if (!root || !btn || !dock) return;
  var SESSION = root.getAttribute('data-voice-session'), ASK = root.getAttribute('data-voice-ask');

  var $ = function (s) { return dock.querySelector(s); };
  var orb = $('.v-orb'), stateEl = $('.v-state'), capEl = $('.v-cap'), muteBtn = $('[data-v="mute"]'), endBtn = $('[data-v="end"]'), timeEl = $('.v-time');

  var ws = null, stream = null, ctxIn = null, ctxOut = null, node = null, srcIn = null, analyserOut = null, gainOut = null;
  var inRate = 16000, outRate = 16000, outFmt = 'pcm', muted = false, live = false, state = 'idle';
  var playing = [], nextTime = 0, pendingTable = null, pendingTimer = null, startedAt = 0, clock = null, raf = 0, levelIn = 0;
  var lastBot = null;

  var LABEL = { idle: 'Voice call', connecting: 'Connecting…', listening: 'Listening', thinking: 'Reading the database…', speaking: 'Z is speaking', ended: 'Call ended', error: 'Could not connect' };

  function cookie(name) {
    var m = document.cookie.split(';').map(function (c) { return c.trim(); }).filter(function (c) { return c.indexOf(name + '=') === 0; })[0];
    return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
  }
  function setState(s, note) {
    state = s;
    dock.setAttribute('data-state', s);
    stateEl.textContent = LABEL[s] || s;
    if (note !== undefined) capEl.textContent = note;
  }
  function chat() { return window.ZeeChat || null; }

  /* ---------------------------------------------------------------- audio helpers */
  function b64FromInt16(int16) {
    var u8 = new Uint8Array(int16.buffer), s = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  }
  function bytesFromB64(b64) {
    var bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function ulawToFloat(u8) {
    var out = new Float32Array(u8.length);
    for (var i = 0; i < u8.length; i++) {
      var u = ~u8[i] & 0xff, sign = u & 0x80, exp = (u >> 4) & 7, man = u & 0x0f;
      var v = ((man << 3) + 0x84) << exp; v -= 0x84;
      out[i] = (sign ? -v : v) / 32768;
    }
    return out;
  }
  function parseFmt(f, dflt) {
    var m = /^(pcm|ulaw)_(\d+)$/.exec(f || '');
    return m ? { kind: m[1], rate: +m[2] } : { kind: 'pcm', rate: dflt };
  }

  /* mic: native-rate frames -> resampled to the agent's input rate -> 100 ms PCM16 chunks */
  var carry = new Float32Array(0), resPos = 0, chunk = [];
  function pushMic(frame) {
    var sum = 0; for (var k = 0; k < frame.length; k += 4) sum += frame[k] * frame[k];
    levelIn = Math.min(1, Math.sqrt(sum / (frame.length / 4)) * 4);
    var srcRate = ctxIn.sampleRate, ratio = srcRate / inRate;
    var buf = new Float32Array(carry.length + frame.length); buf.set(carry); buf.set(frame, carry.length);
    var pos = resPos;
    while (pos + 1 < buf.length) {
      var i = Math.floor(pos), f = pos - i;
      chunk.push(buf[i] * (1 - f) + buf[i + 1] * f);
      pos += ratio;
    }
    var keep = Math.floor(pos);
    carry = buf.slice(keep); resPos = pos - keep;
    var size = inRate / 10;
    while (chunk.length >= size) {
      var part = chunk.splice(0, size), pcm = new Int16Array(size);
      for (var j = 0; j < size; j++) { var s = muted ? 0 : Math.max(-1, Math.min(1, part[j])); pcm[j] = s < 0 ? s * 0x8000 : s * 0x7fff; }
      send({ user_audio_chunk: b64FromInt16(pcm) });
    }
  }

  function playChunk(b64) {
    if (!ctxOut) return;
    var bytes = bytesFromB64(b64), data;
    if (outFmt === 'ulaw') data = ulawToFloat(bytes);
    else {
      var i16 = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
      data = new Float32Array(i16.length);
      for (var i = 0; i < i16.length; i++) data[i] = i16[i] / 32768;
    }
    if (!data.length) return;
    var ab = ctxOut.createBuffer(1, data.length, outRate);
    ab.copyToChannel(data, 0);
    var src = ctxOut.createBufferSource();
    src.buffer = ab; src.connect(gainOut);
    var t = Math.max(nextTime, ctxOut.currentTime + 0.04);
    src.start(t); nextTime = t + ab.duration;
    playing.push(src);
    src.onended = function () { playing = playing.filter(function (p) { return p !== src; }); };
    if (state !== 'speaking') setState('speaking');
  }
  function stopPlayback() {
    playing.forEach(function (p) { try { p.stop(); } catch (e) {} });
    playing = []; nextTime = 0;
  }

  /* orb animation: mic level while listening, agent level while speaking */
  var outBuf = null;
  function animate() {
    var lvl = 0;
    if (state === 'speaking' && analyserOut) {
      if (!outBuf) outBuf = new Uint8Array(analyserOut.fftSize);
      analyserOut.getByteTimeDomainData(outBuf);
      var s = 0; for (var i = 0; i < outBuf.length; i++) { var v = (outBuf[i] - 128) / 128; s += v * v; }
      lvl = Math.min(1, Math.sqrt(s / outBuf.length) * 5);
      if (ctxOut && ctxOut.currentTime > nextTime + 0.25 && !playing.length) setState('listening');
    } else if (state === 'listening') lvl = muted ? 0 : levelIn;
    orb.style.setProperty('--lvl', lvl.toFixed(3));
    raf = requestAnimationFrame(animate);
  }

  /* ---------------------------------------------------------------- socket */
  function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

  function onMessage(ev) {
    var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    switch (m.type) {
      case 'conversation_initiation_metadata':
        var md = m.conversation_initiation_metadata_event || {};
        var fi = parseFmt(md.user_input_audio_format, 16000), fo = parseFmt(md.agent_output_audio_format, 16000);
        inRate = fi.rate; outRate = fo.rate; outFmt = fo.kind;
        setState('listening', 'Start speaking: availability, load shedding, revenue, OFC cuts, complaints…');
        break;
      case 'ping':
        var pe = m.ping_event || {};
        setTimeout(function () { send({ type: 'pong', event_id: pe.event_id }); }, pe.ping_ms || 0);
        break;
      case 'audio':
        var ae = m.audio_event || {};
        if (ae.audio_base_64) playChunk(ae.audio_base_64);
        break;
      case 'interruption':
        stopPlayback(); setState('listening');
        break;
      case 'user_transcript':
        var ut = ((m.user_transcription_event || {}).user_transcript || '').trim();
        if (ut) { capEl.textContent = '“' + ut + '”'; if (chat()) chat().addMessage(ut, 'user', false, null, null, { voice: true }); }
        break;
      case 'agent_response':
        var ar = ((m.agent_response_event || {}).agent_response || '').trim();
        if (!ar) break;
        capEl.textContent = ar;
        var text = ar;
        if (pendingTable) { text += '\n\n' + pendingTable; pendingTable = null; clearTimeout(pendingTimer); }
        if (chat()) lastBot = chat().addMessage(text, 'bot', false, null, null, { voice: true });
        break;
      case 'agent_response_correction':
        var c = (m.agent_response_correction_event || {}).corrected_agent_response;
        if (c && lastBot && chat() && chat().updateMessage) chat().updateMessage(lastBot, c);
        break;
      case 'client_tool_call':
        runTool(m.client_tool_call || {});
        break;
    }
  }

  async function runTool(call) {
    var params = call.parameters || {}, q = params.query || params.question || '';
    if (call.tool_name !== 'query_zee_database') {
      send({ type: 'client_tool_result', tool_call_id: call.tool_call_id, result: 'Unknown tool', is_error: true });
      return;
    }
    setState('thinking', q ? 'Database: ' + q : '');
    var result = '', isErr = false;
    try {
      var res = await fetch(ASK, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': cookie('csrftoken') },
        body: JSON.stringify({ query: q })
      });
      var data = await res.json().catch(function () { return {}; });
      result = data.answer || data.error || 'No answer came back from the database.';
      isErr = !res.ok;
      if (data.table_markdown && data.rows) {
        pendingTable = data.table_markdown;
        clearTimeout(pendingTimer);
        pendingTimer = setTimeout(function () {            // no spoken reply came back: show the data on its own
          if (pendingTable && chat()) chat().addMessage(result + '\n\n' + pendingTable, 'bot', false, null, null, { voice: true });
          pendingTable = null;
        }, 15000);
      }
    } catch (e) {
      result = 'Could not reach the server.'; isErr = true;
    }
    send({ type: 'client_tool_result', tool_call_id: call.tool_call_id, result: result, is_error: isErr });
  }

  /* ---------------------------------------------------------------- start / stop */
  async function start() {
    if (live) return;
    live = true; muted = false; muteBtn.setAttribute('aria-pressed', 'false');
    dock.hidden = false; btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true');
    setState('connecting', 'Connecting to the microphone and the voice agent…');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('No microphone is available in this browser. Use Chrome or Edge (on https or localhost).');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      var res = await fetch(SESSION, { credentials: 'same-origin' });
      var s = await res.json().catch(function () { return {}; });
      if (!res.ok || !(s.signed_url || s.agent_id)) throw new Error(s.error || 'Could not start a voice session (HTTP ' + res.status + ').');
      if (!live) return cleanup();
      var url = s.signed_url || ('wss://api.elevenlabs.io/v1/convai/conversation?agent_id=' + encodeURIComponent(s.agent_id));

      var AC = window.AudioContext || window.webkitAudioContext;
      ctxOut = new AC();
      gainOut = ctxOut.createGain(); analyserOut = ctxOut.createAnalyser(); analyserOut.fftSize = 512;
      gainOut.connect(analyserOut); analyserOut.connect(ctxOut.destination);
      ctxIn = new AC();
      var code = 'class P extends AudioWorkletProcessor{process(i){var c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor("zee-mic",P);';
      var mod = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      await ctxIn.audioWorklet.addModule(mod);
      URL.revokeObjectURL(mod);
      srcIn = ctxIn.createMediaStreamSource(stream);
      node = new AudioWorkletNode(ctxIn, 'zee-mic');
      node.port.onmessage = function (e) { if (ws && ws.readyState === 1) pushMic(e.data); };
      var sink = ctxIn.createGain(); sink.gain.value = 0;
      srcIn.connect(node); node.connect(sink); sink.connect(ctxIn.destination);

      ws = new WebSocket(url);
      ws.onmessage = onMessage;
      ws.onopen = function () { send({ type: 'conversation_initiation_client_data' }); };
      ws.onerror = function () { if (state === 'connecting') setState('error', 'Could not connect to the voice agent.'); };
      ws.onclose = function (e) {
        if (!live) return;
        var why = e.code === 3000 ? ': the ElevenLabs voice agent is not available right now (credits used up or agent switched off)' : e.reason ? ' (' + e.reason + ')' : '';
        stop(state === 'connecting' || e.code === 1008 ? 'error' : 'ended', e.code === 1000 ? 'Call ended.' : 'Connection closed' + why + '.');
      };
      startedAt = Date.now();
      clock = setInterval(function () {
        var t = Math.floor((Date.now() - startedAt) / 1000);
        timeEl.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
      }, 500);
      cancelAnimationFrame(raf); animate();
    } catch (err) {
      stop('error', (err && err.name === 'NotAllowedError') ? 'Microphone permission was denied. Allow the microphone in your browser.' : (err.message || String(err)));
    }
  }

  function cleanup() {
    try { if (ws) { ws.onclose = null; ws.close(); } } catch (e) {}
    ws = null;
    stopPlayback();
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    try { if (node) node.disconnect(); if (srcIn) srcIn.disconnect(); } catch (e) {}
    [ctxIn, ctxOut].forEach(function (c) { if (c) try { c.close(); } catch (e) {} });
    ctxIn = ctxOut = node = srcIn = analyserOut = gainOut = null; outBuf = null;
    carry = new Float32Array(0); resPos = 0; chunk = []; levelIn = 0;
    clearInterval(clock); cancelAnimationFrame(raf);
    if (pendingTable && chat()) chat().addMessage(pendingTable, 'bot', false, null, null, { voice: true });
    pendingTable = null; clearTimeout(pendingTimer);
  }

  function stop(endState, note) {
    live = false;
    cleanup();
    btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false');
    orb.style.setProperty('--lvl', '0');
    setState(endState || 'ended', note || 'Call ended.');
    setTimeout(function () { if (!live) dock.hidden = true; }, endState === 'error' ? 12000 : 1800);
  }

  btn.addEventListener('click', function () { if (live) stop('ended'); else start(); });
  endBtn.addEventListener('click', function () { stop('ended'); });
  muteBtn.addEventListener('click', function () {
    muted = !muted;
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.querySelector('span').textContent = muted ? 'Unmute' : 'Mute';
    dock.classList.toggle('muted', muted);
  });
  window.addEventListener('beforeunload', function () { if (live) cleanup(); });
})();
