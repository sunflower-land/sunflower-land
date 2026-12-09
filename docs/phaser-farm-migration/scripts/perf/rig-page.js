/**
 * Page-side half of the perf rig (rig.js). Passed to Playwright's
 * addInitScript, so it runs before any app script on every load and has to be
 * self-contained: no closures over Node values, no imports.
 *
 * It installs window.__rig:
 *  - a wrapper around every WebGL context created on the page, tracking live
 *    textures / framebuffers / renderbuffers / buffers and counting calls;
 *  - a requestAnimationFrame recorder (frame time + GL calls per frame + JS
 *    heap per frame);
 *  - wrappers around AudioContext / decodeAudioData / Audio elements;
 *  - a live DOM event-listener count;
 *  - snapshot helpers that read the Phaser game through the engine's own
 *    harness hooks (localStorage["phaserFarm.hooks"]).
 *
 * The wrappers cost one extra JS call per GL call. Baseline and probe runs
 * both pay it, so differences are comparable; absolute frame times are a
 * little worse than an uninstrumented page.
 */
module.exports = function rigInit(options) {
  if (window.top !== window) return;
  if (window.__rig) return;
  try {
    localStorage.setItem("phaserFarm.hooks", "1");
    localStorage.setItem("phaserFarm", "on");
    // The game's own mute switch [useIsAudioMuted.ts]; always on in the rig.
    localStorage.setItem("settings.audioMuted", "true");
    // P055: --music-paused also pauses the music element [useIsMusicPaused].
    if (options && options.musicPaused)
      localStorage.setItem("settings.musicPaused", "true");
  } catch (e) {
    // storage unavailable
  }
  try {
    performance.setResourceTimingBufferSize(10000);
  } catch (e) {
    // ignore
  }

  const R = (window.__rig = { options: options || {} });

  // ------------------------------------------------------------------ WebGL
  const C = (R.counters = {
    draws: 0,
    verts: 0,
    bindTexture: 0,
    bindFramebuffer: 0,
    useProgram: 0,
    texImage2D: 0,
    texSubImage2D: 0,
    texUploadBytes: 0,
    bufferData: 0,
    bufferSubData: 0,
    bufferUploadBytes: 0,
    clear: 0,
    createTexture: 0,
    deleteTexture: 0,
    createFramebuffer: 0,
    deleteFramebuffer: 0,
    // Added for the probe pass (do not change the counters above).
    renderbufferStorage: 0,
    createProgram: 0,
    texUploadsCanvas: 0,
    texUploadsImage: 0,
    texUploadsOther: 0,
    texUploadBytesCanvas: 0,
  });
  // Texture-upload attribution by call stack, only while R.attribOn (costly).
  R.attribOn = false;
  R.uploadStacks = new Map();
  const uploadKind = (source, bytes) => {
    if (
      typeof HTMLCanvasElement !== "undefined" &&
      (source instanceof HTMLCanvasElement ||
        (typeof OffscreenCanvas !== "undefined" &&
          source instanceof OffscreenCanvas))
    ) {
      C.texUploadsCanvas++;
      C.texUploadBytesCanvas += bytes;
    } else if (
      (typeof HTMLImageElement !== "undefined" &&
        source instanceof HTMLImageElement) ||
      (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap)
    )
      C.texUploadsImage++;
    else C.texUploadsOther++;
    if (R.attribOn) {
      const stack = String(new Error().stack || "")
        .split("\n")
        .slice(3, 9)
        .join("\n");
      const entry = R.uploadStacks.get(stack) || [0, 0];
      entry[0]++;
      entry[1] += bytes;
      R.uploadStacks.set(stack, entry);
    }
  };
  R.glContexts = [];

  const bytesPerPixel = (format, type) => {
    let channels = 4;
    if (format === 0x1907)
      channels = 3; // RGB
    else if (format === 0x1906 || format === 0x1909 || format === 0x1903)
      channels = 1; // ALPHA / LUMINANCE / RED
    else if (format === 0x190a || format === 0x8227) channels = 2; // LA / RG
    if (type === undefined || type === 0x1401) return channels; // UNSIGNED_BYTE
    if (type === 0x1406) return channels * 4; // FLOAT
    if (type === 0x140b || type === 0x8d61) return channels * 2; // HALF_FLOAT
    if (type === 0x8363 || type === 0x8033 || type === 0x8034) return 2; // packed 16
    return channels;
  };
  const renderbufferBytesPerPixel = (format) => {
    if (format === 0x81a5 || format === 0x8056 || format === 0x8057) return 2;
    if (format === 0x8d48) return 1; // STENCIL_INDEX8
    return 4; // RGBA8, DEPTH24_STENCIL8, DEPTH_STENCIL, DEPTH_COMPONENT24/32F
  };
  const sourceSize = (source) => ({
    w:
      (source && (source.videoWidth || source.naturalWidth || source.width)) ||
      0,
    h:
      (source &&
        (source.videoHeight || source.naturalHeight || source.height)) ||
      0,
  });

  function instrument(gl, canvas, type, requested) {
    const S = {
      gl,
      canvas,
      type,
      requested: requested || null,
      textures: new Map(),
      framebuffers: new Set(),
      renderbuffers: new Map(),
      buffers: new Map(),
      programs: 0,
      contextLost: 0,
      activeUnit: 0x84c0,
      boundTexture: {},
      boundFramebuffer: null,
      boundRenderbuffer: null,
      boundBuffer: {},
      boundArrayBuffer: null,
      boundElementBuffer: null,
    };
    R.glContexts.push(S);
    try {
      canvas.addEventListener("webglcontextlost", () => S.contextLost++);
    } catch (e) {
      // OffscreenCanvas without events
    }
    const wrap = (name, before, after) => {
      const original = gl[name];
      if (typeof original !== "function") return;
      gl[name] = function () {
        if (before) before(arguments);
        const result = original.apply(gl, arguments);
        if (after) after(result, arguments);
        return result;
      };
    };
    // Hot-path wrappers (called hundreds of times a frame). They must not
    // touch `arguments`: materialising it allocated ~4 MB/s on this farm,
    // which the heap sampler then charged to Phaser's `flush` (the caller the
    // wrapper was inlined into). Fixed arity, direct call, no allocation.
    // Only for functions with a single WebGL1/2 signature of that length.
    const hot1 = (name, before) => {
      const original = gl[name];
      if (typeof original !== "function") return;
      gl[name] = function (a) {
        before(a);
        return original.call(gl, a);
      };
    };
    const hot2 = (name, before) => {
      const original = gl[name];
      if (typeof original !== "function") return;
      gl[name] = function (a, b) {
        before(a, b);
        return original.call(gl, a, b);
      };
    };
    const hot3 = (name, before) => {
      const original = gl[name];
      if (typeof original !== "function") return;
      gl[name] = function (a, b, c) {
        before(a, b, c);
        return original.call(gl, a, b, c);
      };
    };
    const hot4 = (name, before) => {
      const original = gl[name];
      if (typeof original !== "function") return;
      gl[name] = function (a, b, c, d) {
        before(a, b, c, d);
        return original.call(gl, a, b, c, d);
      };
    };
    const boundTex = (target) => {
      const unit = boundByUnit.get(S.activeUnit);
      return unit ? unit.get(target) : undefined;
    };
    // Bound textures per unit, without building a string key per bind.
    const boundByUnit = new Map();

    hot1("activeTexture", (unit) => {
      S.activeUnit = unit;
    });
    hot2("bindTexture", (target, texture) => {
      C.bindTexture++;
      let unit = boundByUnit.get(S.activeUnit);
      if (!unit) boundByUnit.set(S.activeUnit, (unit = new Map()));
      unit.set(target, texture);
    });
    wrap("createTexture", null, (texture) => {
      C.createTexture++;
      if (texture)
        S.textures.set(texture, { w: 0, h: 0, bpp: 4, mip: false, rt: false });
    });
    wrap("deleteTexture", (a) => {
      C.deleteTexture++;
      S.textures.delete(a[0]);
    });
    wrap("texImage2D", (a) => {
      C.texImage2D++;
      let w, h, bpp;
      if (a.length >= 9) {
        w = a[3];
        h = a[4];
        bpp = bytesPerPixel(a[6], a[7]);
      } else {
        const size = sourceSize(a[5]);
        w = size.w;
        h = size.h;
        bpp = bytesPerPixel(a[3], a[4]);
      }
      // An allocation with null pixels reserves memory but uploads nothing.
      if (!(a.length >= 9 && a[8] == null)) {
        C.texUploadBytes += w * h * bpp;
        uploadKind(a.length >= 9 ? a[8] : a[5], w * h * bpp);
      }
      const info = S.textures.get(boundTex(a[0]));
      if (info && a[1] === 0) {
        info.w = w;
        info.h = h;
        info.bpp = bpp;
      }
    });
    wrap("texStorage2D", (a) => {
      const info = S.textures.get(boundTex(a[0]));
      if (info) {
        info.w = a[3];
        info.h = a[4];
        info.bpp = 4;
        info.mip = a[1] > 1;
      }
    });
    wrap("texSubImage2D", (a) => {
      C.texSubImage2D++;
      if (a.length >= 9) {
        C.texUploadBytes += a[4] * a[5] * bytesPerPixel(a[6], a[7]);
        uploadKind(a[8], a[4] * a[5] * bytesPerPixel(a[6], a[7]));
      } else {
        const size = sourceSize(a[6]);
        C.texUploadBytes += size.w * size.h * bytesPerPixel(a[4], a[5]);
        uploadKind(a[6], size.w * size.h * bytesPerPixel(a[4], a[5]));
      }
    });
    wrap("compressedTexImage2D", (a) => {
      C.texImage2D++;
      const info = S.textures.get(boundTex(a[0]));
      const bytes = (a[6] && a[6].byteLength) || 0;
      C.texUploadBytes += bytes;
      if (info && a[1] === 0) {
        info.w = a[3];
        info.h = a[4];
        info.bpp = bytes / Math.max(1, a[3] * a[4]);
      }
    });
    wrap("generateMipmap", (a) => {
      const info = S.textures.get(boundTex(a[0]));
      if (info) info.mip = true;
    });
    wrap("createFramebuffer", null, (framebuffer) => {
      C.createFramebuffer++;
      if (framebuffer) S.framebuffers.add(framebuffer);
    });
    wrap("deleteFramebuffer", (a) => {
      C.deleteFramebuffer++;
      S.framebuffers.delete(a[0]);
    });
    hot2("bindFramebuffer", (target, framebuffer) => {
      C.bindFramebuffer++;
      S.boundFramebuffer = framebuffer;
    });
    wrap("framebufferTexture2D", (a) => {
      const info = S.textures.get(a[3]);
      if (info) info.rt = true;
    });
    wrap("createRenderbuffer", null, (renderbuffer) => {
      if (renderbuffer) S.renderbuffers.set(renderbuffer, 0);
    });
    wrap("deleteRenderbuffer", (a) => {
      S.renderbuffers.delete(a[0]);
    });
    wrap("bindRenderbuffer", (a) => {
      S.boundRenderbuffer = a[1];
    });
    wrap("renderbufferStorage", (a) => {
      C.renderbufferStorage++;
      if (S.boundRenderbuffer)
        S.renderbuffers.set(
          S.boundRenderbuffer,
          a[2] * a[3] * renderbufferBytesPerPixel(a[1]),
        );
    });
    wrap("renderbufferStorageMultisample", (a) => {
      if (S.boundRenderbuffer)
        S.renderbuffers.set(
          S.boundRenderbuffer,
          a[3] * a[4] * renderbufferBytesPerPixel(a[2]) * Math.max(1, a[1]),
        );
    });
    wrap("createBuffer", null, (buffer) => {
      if (buffer) S.buffers.set(buffer, 0);
    });
    wrap("deleteBuffer", (a) => {
      S.buffers.delete(a[0]);
    });
    hot2("bindBuffer", (target, buffer) => {
      // 0x8892 ARRAY_BUFFER, 0x8893 ELEMENT_ARRAY_BUFFER
      if (target === 0x8892) S.boundArrayBuffer = buffer;
      else if (target === 0x8893) S.boundElementBuffer = buffer;
      else S.boundBuffer[target] = buffer;
    });
    wrap("bufferData", (a) => {
      C.bufferData++;
      const bytes =
        typeof a[1] === "number" ? a[1] : (a[1] && a[1].byteLength) || 0;
      C.bufferUploadBytes += typeof a[1] === "number" ? 0 : bytes;
      const buffer =
        a[0] === 0x8892
          ? S.boundArrayBuffer
          : a[0] === 0x8893
            ? S.boundElementBuffer
            : S.boundBuffer[a[0]];
      if (buffer) S.buffers.set(buffer, bytes);
    });
    if (type === "webgl" || type === "experimental-webgl") {
      // WebGL1 has the one 3-argument form.
      hot3("bufferSubData", (target, offset, data) => {
        C.bufferSubData++;
        C.bufferUploadBytes += (data && data.byteLength) || 0;
      });
    } else {
      wrap("bufferSubData", (a) => {
        C.bufferSubData++;
        C.bufferUploadBytes += (a[2] && a[2].byteLength) || 0;
      });
    }
    wrap("createProgram", null, () => {
      S.programs++;
      C.createProgram++;
    });
    hot1("useProgram", () => {
      C.useProgram++;
    });
    hot1("clear", () => {
      C.clear++;
    });
    hot3("drawArrays", (mode, first, count) => {
      C.draws++;
      C.verts += count;
    });
    hot4("drawElements", (mode, count) => {
      C.draws++;
      C.verts += count;
    });
    wrap("drawArraysInstanced", (a) => {
      C.draws++;
      C.verts += a[2] * a[3];
    });
    wrap("drawElementsInstanced", (a) => {
      C.draws++;
      C.verts += a[1] * a[4];
    });
  }

  const patchGetContext = (proto) => {
    if (!proto || !proto.getContext) return;
    const original = proto.getContext;
    proto.getContext = function (type, attributes) {
      const context = original.apply(this, arguments);
      try {
        if (
          context &&
          typeof type === "string" &&
          /webgl/i.test(type) &&
          !R.glContexts.some((entry) => entry.gl === context)
        ) {
          instrument(context, this, type, attributes);
        }
      } catch (e) {
        R.instrumentError = String(e);
      }
      return context;
    };
  };
  patchGetContext(HTMLCanvasElement.prototype);
  if (window.OffscreenCanvas) patchGetContext(OffscreenCanvas.prototype);

  R.glSummary = () =>
    R.glContexts.map((S) => {
      const gl = S.gl;
      const game = window.__farmGame;
      const lost = gl.isContextLost();
      let textureBytes = 0;
      let textureBytesWithMips = 0;
      let mipTextures = 0;
      let renderTargetTextures = 0;
      let renderTargetBytes = 0;
      let unsized = 0;
      const sizes = [];
      S.textures.forEach((info) => {
        const bytes = info.w * info.h * info.bpp;
        textureBytes += bytes;
        textureBytesWithMips += info.mip ? (bytes * 4) / 3 : bytes;
        if (info.mip) mipTextures++;
        if (info.rt) {
          renderTargetTextures++;
          renderTargetBytes += bytes;
        }
        if (!bytes) unsized++;
        sizes.push([info.w, info.h, info.rt ? "rt" : ""]);
      });
      sizes.sort((a, b) => b[0] * b[1] - a[0] * a[1]);
      let renderbufferBytes = 0;
      S.renderbuffers.forEach((bytes) => (renderbufferBytes += bytes));
      let bufferBytes = 0;
      S.buffers.forEach((bytes) => (bufferBytes += bytes));
      const attributes = lost ? null : gl.getContextAttributes();
      const debug = lost ? null : gl.getExtension("WEBGL_debug_renderer_info");
      const isWebGL2 =
        typeof WebGL2RenderingContext !== "undefined" &&
        gl instanceof WebGL2RenderingContext;
      const samples = lost ? null : gl.getParameter(gl.SAMPLES);
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      // Drawing-buffer estimate. Formula:
      //   resolved colour (w*h*4)
      // + multisampled colour (w*h*4*samples) when samples > 0
      // + depth/stencil (w*h*4 * max(1, samples)) when either was requested
      // The compositor's own copy/swap chain is NOT included.
      const colour = width * height * 4;
      const msaa = samples > 0 ? colour * samples : 0;
      const depthStencil =
        attributes && (attributes.depth || attributes.stencil)
          ? colour * Math.max(1, samples || 0)
          : 0;
      return {
        isGameCanvas: !!game && game.canvas === S.canvas,
        contextType: S.type,
        webgl2: isWebGL2,
        requestedAttributes: S.requested,
        actualAttributes: attributes,
        samples,
        sampleBuffers: lost ? null : gl.getParameter(gl.SAMPLE_BUFFERS),
        maxSamples: isWebGL2 && !lost ? gl.getParameter(0x8d57) : null,
        maxTextureSize: lost ? null : gl.getParameter(gl.MAX_TEXTURE_SIZE),
        vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
        version: lost ? null : gl.getParameter(gl.VERSION),
        contextLost: lost,
        contextLostEvents: S.contextLost,
        canvasWidth: S.canvas.width,
        canvasHeight: S.canvas.height,
        drawingBufferWidth: width,
        drawingBufferHeight: height,
        drawingBufferBytes: {
          resolvedColour: colour,
          multisampleColour: msaa,
          depthStencil,
          total: colour + msaa + depthStencil,
        },
        textures: S.textures.size,
        textureBytes,
        textureBytesWithMips,
        mipTextures,
        unsizedTextures: unsized,
        renderTargetTextures,
        renderTargetBytes,
        largestTextures: sizes.slice(0, 12),
        framebuffers: S.framebuffers.size,
        renderbuffers: S.renderbuffers.size,
        renderbufferBytes,
        buffers: S.buffers.size,
        bufferBytes,
        programs: S.programs,
        // P112: is a GPU timer query available on this backend at all?
        timerQueryExt: lost
          ? null
          : !!(gl.getSupportedExtensions() || []).some((name) =>
              /disjoint_timer_query/i.test(name),
            ),
      };
    });

  // --------------------------------------------------------- frame recorder
  const rec = (R.rec = { on: false });
  const resetRec = () => {
    rec.dt = [];
    rec.draws = [];
    rec.verts = [];
    rec.bindTexture = [];
    rec.bindFramebuffer = [];
    rec.useProgram = [];
    rec.texUploads = [];
    rec.texUploadBytes = [];
    rec.bufferSubData = [];
    rec.heap = [];
    rec.longtasks = [];
    rec.light = [];
  };
  resetRec();
  let lastTime = 0;
  let lastCounters = Object.assign({}, C);
  let frameIndex = 0;
  const tick = (time) => {
    if (rec.on) {
      if (lastTime) {
        rec.dt.push(time - lastTime);
        rec.draws.push(C.draws - lastCounters.draws);
        rec.verts.push(C.verts - lastCounters.verts);
        rec.bindTexture.push(C.bindTexture - lastCounters.bindTexture);
        rec.bindFramebuffer.push(
          C.bindFramebuffer - lastCounters.bindFramebuffer,
        );
        rec.useProgram.push(C.useProgram - lastCounters.useProgram);
        rec.texUploads.push(
          C.texImage2D +
            C.texSubImage2D -
            lastCounters.texImage2D -
            lastCounters.texSubImage2D,
        );
        rec.texUploadBytes.push(C.texUploadBytes - lastCounters.texUploadBytes);
        rec.bufferSubData.push(C.bufferSubData - lastCounters.bufferSubData);
        if (rec.withHeap && performance.memory)
          rec.heap.push(performance.memory.usedJSHeapSize);
        // Cheap scene-size samples, twice a second or so.
        if (frameIndex % 30 === 0) {
          const scene = window.__farmScene;
          if (scene && scene.children && scene.tweens) {
            rec.light.push([
              scene.children.list.length,
              scene.tweens.tweens ? scene.tweens.tweens.length : 0,
            ]);
          }
        }
      }
    }
    lastTime = time;
    frameIndex++;
    lastCounters.draws = C.draws;
    lastCounters.verts = C.verts;
    lastCounters.bindTexture = C.bindTexture;
    lastCounters.bindFramebuffer = C.bindFramebuffer;
    lastCounters.useProgram = C.useProgram;
    lastCounters.texImage2D = C.texImage2D;
    lastCounters.texSubImage2D = C.texSubImage2D;
    lastCounters.texUploadBytes = C.texUploadBytes;
    lastCounters.bufferSubData = C.bufferSubData;
    R.frames = frameIndex;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  try {
    new PerformanceObserver((list) => {
      if (!rec.on) return;
      list
        .getEntries()
        .forEach((entry) => rec.longtasks.push(Math.round(entry.duration)));
    }).observe({ type: "longtask" });
  } catch (e) {
    // unsupported
  }
  R.startRec = (withHeap) => {
    resetRec();
    rec.withHeap = !!withHeap;
    rec.startedAt = performance.now();
    rec.on = true;
  };
  R.stopRec = () => {
    rec.on = false;
    return {
      wallMs: performance.now() - rec.startedAt,
      dt: rec.dt,
      draws: rec.draws,
      verts: rec.verts,
      bindTexture: rec.bindTexture,
      bindFramebuffer: rec.bindFramebuffer,
      useProgram: rec.useProgram,
      texUploads: rec.texUploads,
      texUploadBytes: rec.texUploadBytes,
      bufferSubData: rec.bufferSubData,
      heap: rec.heap,
      longtasks: rec.longtasks,
      light: rec.light,
    };
  };

  // ------------------------------------------------------------------ audio
  const A = (R.audio = {
    contexts: [],
    decoded: [],
    decodedBytes: 0,
    createBufferBytes: 0,
    audioElementsCreated: 0,
  });
  try {
    const Original = window.AudioContext || window.webkitAudioContext;
    if (Original) {
      const Wrapped = function () {
        const context = new Original(...arguments);
        A.contexts.push({
          context,
          createdAtMs: Math.round(performance.now()),
          initialState: context.state,
          stack: String(new Error().stack || ""),
        });
        return context;
      };
      Wrapped.prototype = Original.prototype;
      Object.setPrototypeOf(Wrapped, Original);
      if (window.AudioContext) window.AudioContext = Wrapped;
      if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
    }
    const base = window.BaseAudioContext && BaseAudioContext.prototype;
    if (base) {
      const decode = base.decodeAudioData;
      base.decodeAudioData = function (data, success, failure) {
        const encodedBytes = (data && data.byteLength) || 0;
        const record = (buffer) => {
          if (!buffer) return;
          const bytes = buffer.length * buffer.numberOfChannels * 4;
          A.decodedBytes += bytes;
          A.decoded.push({
            encodedBytes,
            bytes,
            seconds: Math.round(buffer.duration * 100) / 100,
            channels: buffer.numberOfChannels,
            sampleRate: buffer.sampleRate,
          });
        };
        if (typeof success === "function") {
          return decode.call(
            this,
            data,
            (buffer) => {
              record(buffer);
              success(buffer);
            },
            failure,
          );
        }
        const promise = decode.call(this, data);
        promise.then(record, () => {});
        return promise;
      };
      const createBuffer = base.createBuffer;
      base.createBuffer = function (channels, length) {
        A.createBufferBytes += channels * length * 4;
        return createBuffer.apply(this, arguments);
      };
    }
    const OriginalAudio = window.Audio;
    if (OriginalAudio) {
      const WrappedAudio = function () {
        A.audioElementsCreated++;
        return new OriginalAudio(...arguments);
      };
      WrappedAudio.prototype = OriginalAudio.prototype;
      window.Audio = WrappedAudio;
    }
    const createElement = Document.prototype.createElement;
    Document.prototype.createElement = function (tag) {
      if (typeof tag === "string" && tag.toLowerCase() === "audio")
        A.audioElementsCreated++;
      return createElement.apply(this, arguments);
    };
  } catch (e) {
    A.error = String(e);
  }
  R.audioSummary = () => {
    const howler = window.Howler;
    const game = window.__farmGame;
    const phaserContext =
      game && game.sound && game.sound.context ? game.sound.context : null;
    const howls = howler && howler._howls ? howler._howls : [];
    return {
      audioContexts: A.contexts.map((entry) => ({
        createdAtMs: entry.createdAtMs,
        initialState: entry.initialState,
        state: entry.context.state,
        sampleRate: entry.context.sampleRate,
        baseLatency: entry.context.baseLatency,
        isPhaserSoundManager:
          !!phaserContext && phaserContext === entry.context,
        isHowler: !!howler && howler.ctx === entry.context,
        stack: entry.stack,
      })),
      audioContextCount: A.contexts.length,
      decodedBuffers: A.decoded.length,
      decodedBytes: A.decodedBytes,
      decodedList: A.decoded.slice(0, 60),
      createBufferBytes: A.createBufferBytes,
      audioElementsCreated: A.audioElementsCreated,
      audioElementsInDom: document.querySelectorAll("audio").length,
      gameMutedSetting: (() => {
        try {
          return localStorage.getItem("settings.audioMuted");
        } catch (e) {
          return null;
        }
      })(),
      howler: howler
        ? {
            present: true,
            usingWebAudio: howler.usingWebAudio,
            noAudio: howler.noAudio,
            muted: howler._muted,
            volume: howler._volume,
            ctxState: howler.ctx ? howler.ctx.state : null,
            state: howler.state,
            howls: howls.length,
            howlsLoaded: howls.filter((h) => h._state === "loaded").length,
            howlsHtml5: howls.filter((h) => h._html5).length,
            howlsWebAudio: howls.filter((h) => !h._html5).length,
            soundNodes: howls.reduce(
              (n, h) => n + (h._sounds ? h._sounds.length : 0),
              0,
            ),
            playing: howls.filter((h) => h.playing && h.playing()).length,
            loadedSeconds:
              Math.round(
                howls.reduce((n, h) => n + (h._duration || 0), 0) * 100,
              ) / 100,
          }
        : { present: false },
      phaserSound: game
        ? {
            manager:
              game.sound && game.sound.context
                ? "WebAudioSoundManager"
                : game.sound && game.sound.override !== undefined
                  ? "HTML5AudioSoundManager"
                  : game.sound
                    ? "NoAudioSoundManager"
                    : "none",
            contextState: phaserContext ? phaserContext.state : null,
            locked: game.sound ? game.sound.locked : null,
            sounds:
              game.sound && game.sound.sounds ? game.sound.sounds.length : 0,
            mute: game.sound ? game.sound.mute : null,
            pauseOnBlur: game.sound ? game.sound.pauseOnBlur : null,
          }
        : null,
    };
  };

  // -------------------------------------------------------- DOM listeners
  const L = (R.listeners = { live: 0, byKey: {} });
  try {
    const registry = new WeakMap();
    const category = (target) => {
      if (target === window) return "window";
      if (target === document) return "document";
      if (target === document.body) return "body";
      if (
        typeof HTMLCanvasElement !== "undefined" &&
        target instanceof HTMLCanvasElement
      )
        return "canvas";
      if (typeof Node !== "undefined" && target instanceof Node) return "node";
      return "other";
    };
    const captureOf = (o) => (typeof o === "boolean" ? o : !!(o && o.capture));
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, o) {
      try {
        // `once` listeners remove themselves without removeEventListener.
        if (listener && !(o && typeof o === "object" && o.once)) {
          let types = registry.get(this);
          if (!types) registry.set(this, (types = new Map()));
          const id = type + "|" + captureOf(o);
          let set = types.get(id);
          if (!set) types.set(id, (set = new Set()));
          if (!set.has(listener)) {
            set.add(listener);
            L.live++;
            const cat = category(this);
            const key =
              cat === "node" || cat === "other" ? cat : cat + ":" + type;
            L.byKey[key] = (L.byKey[key] || 0) + 1;
          }
        }
      } catch (e) {
        // never break the page
      }
      return add.apply(this, arguments);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, o) {
      try {
        const types = registry.get(this);
        const set = types && types.get(type + "|" + captureOf(o));
        if (set && set.delete(listener)) {
          L.live--;
          const cat = category(this);
          const key =
            cat === "node" || cat === "other" ? cat : cat + ":" + type;
          L.byKey[key] = (L.byKey[key] || 0) - 1;
        }
      } catch (e) {
        // never break the page
      }
      return remove.apply(this, arguments);
    };
  } catch (e) {
    L.error = String(e);
  }

  R.visibility = [];
  document.addEventListener("visibilitychange", () =>
    R.visibility.push([
      Math.round(performance.now()),
      document.visibilityState,
    ]),
  );

  // -------------------------------------------------------- Phaser snapshot
  const emitterCount = (emitter) => {
    if (!emitter || !emitter.eventNames) return null;
    const byEvent = {};
    let total = 0;
    emitter.eventNames().forEach((name) => {
      const count = emitter.listenerCount(name);
      byEvent[String(name)] = count;
      total += count;
    });
    return { total, byEvent };
  };

  R.snapshot = (detail) => {
    const game = window.__farmGame;
    const scene = window.__farmScene;
    const out = { hasGame: !!game, hasScene: !!scene };
    out.gl = R.glSummary();
    out.domListeners = { live: L.live, byKey: Object.assign({}, L.byKey) };
    out.domNodes = document.getElementsByTagName("*").length;
    out.canvases = document.querySelectorAll("canvas").length;
    if (performance.memory)
      out.jsHeap = {
        used: performance.memory.usedJSHeapSize,
        total: performance.memory.totalJSHeapSize,
      };
    if (!game) return out;

    const canvas = game.canvas;
    const rect = canvas.getBoundingClientRect();
    out.canvas = {
      width: canvas.width,
      height: canvas.height,
      cssWidth: rect.width,
      cssHeight: rect.height,
      inDocument: document.contains(canvas),
    };
    out.env = {
      devicePixelRatio: window.devicePixelRatio,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      pointerCoarse: window.matchMedia("(pointer: coarse)").matches,
      hoverNone: window.matchMedia("(hover: none)").matches,
      maxTouchPoints: navigator.maxTouchPoints,
      userAgent: navigator.userAgent,
      visibilityState: document.visibilityState,
      // The engine's DPR: the canvas is CSS px * DPR and scale.zoom = 1 / DPR.
      engineDpr: game.scale && game.scale.zoom ? 1 / game.scale.zoom : null,
      engineDprFromCanvas: window.innerWidth
        ? canvas.width / window.innerWidth
        : null,
    };
    const renderer = game.renderer;
    const pipelines = renderer && renderer.pipelines;
    const targets = (pipelines && pipelines.renderTargets) || [];
    out.renderer = {
      type: renderer ? (renderer.type === 2 ? "webgl" : "canvas") : null,
      configAntialias: game.config.antialias,
      configAntialiasGL: game.config.antialiasGL,
      configPixelArt: game.config.pixelArt,
      configRoundPixels: game.config.roundPixels,
      configPowerPreference: game.config.powerPreference,
      configBatchSize: game.config.batchSize,
      configMaxTextures: game.config.maxTextures,
      // Phaser swaps in its single-texture "Mobile" pipeline on non-desktop
      // devices unless told otherwise; it flushes on every texture change.
      configAutoMobilePipeline: game.config.autoMobilePipeline,
      deviceOsDesktop:
        game.device && game.device.os ? game.device.os.desktop : null,
      defaultPipeline:
        pipelines && pipelines.default ? pipelines.default.name : null,
      maxTextures: renderer && renderer.maxTextures,
      glTextureWrappers:
        renderer && renderer.glTextureWrappers
          ? renderer.glTextureWrappers.length
          : null,
      glFramebufferWrappers:
        renderer && renderer.glFramebufferWrappers
          ? renderer.glFramebufferWrappers.length
          : null,
      glBufferWrappers:
        renderer && renderer.glBufferWrappers
          ? renderer.glBufferWrappers.length
          : null,
      glProgramWrappers:
        renderer && renderer.glProgramWrappers
          ? renderer.glProgramWrappers.length
          : null,
      // The FX render-target pool Phaser allocates up front for preFX/postFX.
      fxRenderTargets: targets.length,
      fxRenderTargetBytes: targets.reduce(
        (sum, target) => sum + (target.width || 0) * (target.height || 0) * 4,
        0,
      ),
      fxRenderTargetSizes: targets
        .slice(0, 40)
        .map((target) => [target.width, target.height]),
      fxMaxDimension: pipelines ? pipelines.maxDimension : null,
      fxFrameInc: pipelines ? pipelines.frameInc : null,
      pipelines:
        pipelines && pipelines.pipelines ? pipelines.pipelines.size : null,
      postPipelineClasses:
        pipelines && pipelines.postPipelineClasses
          ? pipelines.postPipelineClasses.size
          : null,
    };
    out.loop = {
      actualFps: game.loop.actualFps,
      targetFps: game.loop.targetFps,
      running: game.loop.running,
      rawDelta: game.loop.rawDelta,
    };

    // Texture manager, as PerfPanel reads it: unique sources, w*h*4.
    const seen = new Set();
    let phaserTextureBytes = 0;
    const largest = [];
    const keys = Object.keys(game.textures.list);
    for (const key of keys) {
      const texture = game.textures.list[key];
      for (const source of texture.source || []) {
        if (seen.has(source)) continue;
        seen.add(source);
        const bytes = (source.width || 0) * (source.height || 0) * 4;
        phaserTextureBytes += bytes;
        largest.push([source.width, source.height, key.slice(-60)]);
      }
    }
    largest.sort((a, b) => b[0] * b[1] - a[0] * a[1]);
    out.phaserTextures = {
      keys: keys.length,
      uniqueSources: seen.size,
      bytes: phaserTextureBytes,
      largest: detail ? largest.slice(0, 15) : undefined,
    };
    out.phaser = {
      scenes: game.scene.scenes.length,
      globalAnims:
        game.anims && game.anims.anims ? game.anims.anims.size : null,
      emitters: {
        "game.events": emitterCount(game.events),
        "game.scale": emitterCount(game.scale),
        "game.textures": emitterCount(game.textures),
        "game.anims": emitterCount(game.anims),
        "game.input.events": emitterCount(game.input && game.input.events),
      },
      caches: game.cache
        ? {
            json: game.cache.json.entries.size,
            audio: game.cache.audio.entries.size,
            binary: game.cache.binary.entries.size,
          }
        : null,
    };
    if (!scene || !scene.sys || !scene.cameras || !scene.cameras.main)
      return out;

    const camera = scene.cameras.main;
    const view = camera.worldView;
    out.camera = {
      zoom: camera.zoom,
      scrollX: camera.scrollX,
      scrollY: camera.scrollY,
      view: [view.x, view.y, view.width, view.height],
    };
    const byType = {};
    const byTypeRendering = {};
    const byTypeInView = {};
    const stats = {
      total: 0,
      topLevel: scene.children.list.length,
      visible: 0,
      willRender: 0,
      inCameraView: 0,
      renderingInCameraView: 0,
      interactive: 0,
      withPreFX: 0,
      withPostFX: 0,
      preFXEffects: 0,
      withMask: 0,
      playingAnimations: 0,
      textObjects: 0,
      textCanvasBytes: 0,
      renderTextures: 0,
      renderTextureBytes: 0,
      maxDepth: 0,
    };
    const bounds = { x: 0, y: 0, width: 0, height: 0, right: 0, bottom: 0 };
    const walk = (list, parentVisible, parentWill, depth) => {
      if (depth > stats.maxDepth) stats.maxDepth = depth;
      for (let i = 0; i < list.length; i++) {
        const object = list[i];
        const type = object.type || "?";
        stats.total++;
        byType[type] = (byType[type] || 0) + 1;
        const visible =
          parentVisible &&
          object.visible !== false &&
          (object.alpha === undefined || object.alpha > 0);
        if (visible) stats.visible++;
        let will = false;
        try {
          will =
            parentWill &&
            (object.willRender ? object.willRender(camera) : true);
        } catch (e) {
          will = false;
        }
        if (will) {
          stats.willRender++;
          byTypeRendering[type] = (byTypeRendering[type] || 0) + 1;
        }
        if (object.input) stats.interactive++;
        if (object.preFX && object.preFX.list && object.preFX.list.length) {
          stats.withPreFX++;
          stats.preFXEffects += object.preFX.list.length;
        }
        if (object.postFX && object.postFX.list && object.postFX.list.length)
          stats.withPostFX++;
        if (object.mask) stats.withMask++;
        if (object.anims && object.anims.isPlaying) stats.playingAnimations++;
        if (type === "Text") {
          stats.textObjects++;
          if (object.canvas)
            stats.textCanvasBytes +=
              object.canvas.width * object.canvas.height * 4;
        }
        if (type === "RenderTexture" || type === "DynamicTexture") {
          stats.renderTextures++;
          stats.renderTextureBytes +=
            (object.width || 0) * (object.height || 0) * 4;
        }
        if (type !== "Container" && type !== "Zone" && object.getBounds) {
          try {
            const b = object.getBounds(bounds);
            const inView =
              b.x < view.x + view.width &&
              b.x + b.width > view.x &&
              b.y < view.y + view.height &&
              b.y + b.height > view.y;
            if (inView) {
              stats.inCameraView++;
              byTypeInView[type] = (byTypeInView[type] || 0) + 1;
              if (will) stats.renderingInCameraView++;
            }
          } catch (e) {
            // some shapes have no bounds
          }
        }
        if (object.list && Array.isArray(object.list) && type === "Container") {
          walk(object.list, visible, will, depth + 1);
        }
      }
    };
    walk(scene.children.list, true, true, 0);
    out.displayList = Object.assign(stats, {
      byType,
      byTypeRendering,
      byTypeInView,
    });

    const tweens = scene.tweens;
    const clock = scene.time;
    const updateList = scene.sys.updateList;
    out.sceneCounts = {
      key: scene.sys.settings.key,
      activeTweens:
        tweens && tweens.getTweens ? tweens.getTweens().length : null,
      tweensTotal: tweens && tweens.tweens ? tweens.tweens.length : null,
      timerEvents: clock && clock._active ? clock._active.length : null,
      timerEventsPending:
        clock && clock._pendingInsertion
          ? clock._pendingInsertion.length
          : null,
      updateList: updateList
        ? updateList._active
          ? updateList._active.length
          : updateList.length
        : null,
      inputInteractive:
        scene.input && scene.input._list ? scene.input._list.length : null,
      sceneEmitter: emitterCount(scene.events),
      inputEmitter: emitterCount(scene.input),
      loaderEmitter: emitterCount(scene.load),
      revealed: scene.revealed,
    };

    // Per renderer: the size of every Map/Set/Array it owns (its reconciled
    // objects). Names come from the renderer map's keys, in mount order.
    if (detail && scene.renderers && scene.rendererSet) {
      const names = Object.keys(scene.rendererSet);
      out.renderers = {};
      scene.renderers.forEach((renderer, index) => {
        const owned = {};
        for (const prop of Object.keys(renderer)) {
          const value = renderer[prop];
          if (value instanceof Map || value instanceof Set)
            owned[prop] = value.size;
        }
        out.renderers[names[index] || "renderer" + index] = owned;
      });
    }
    return out;
  };

  /** Screen positions (CSS px) of ready-to-harvest plots under the canvas. */
  R.readyCrops = () => {
    const game = window.__farmGame;
    const scene = window.__farmScene;
    const bridge = window.__farmBridge;
    if (!game || !scene || !bridge) return [];
    const state = bridge.select((s) => s.context.state);
    const camera = scene.cameras.main;
    const view = camera.worldView;
    const rect = game.canvas.getBoundingClientRect();
    const scale = rect.width / game.canvas.width; // buffer px -> CSS px
    const out = [];
    for (const id of Object.keys(state.crops).sort()) {
      const plot = state.crops[id];
      if (!plot.crop || plot.crop.plantedAt !== 0) continue;
      const worldX = plot.x * 16 + 8;
      const worldY = -(plot.y * 16) + 8;
      const x = rect.left + (worldX - view.x) * camera.zoom * scale;
      const y = rect.top + (worldY - view.y) * camera.zoom * scale;
      if (
        x < 4 ||
        y < 4 ||
        x > window.innerWidth - 4 ||
        y > window.innerHeight - 4
      )
        continue;
      const hit = document.elementFromPoint(x, y);
      out.push({
        id,
        x: Math.round(x),
        y: Math.round(y),
        onCanvas: hit === game.canvas,
      });
    }
    return out;
  };
  R.cropCount = () => {
    const bridge = window.__farmBridge;
    if (!bridge) return null;
    const crops = bridge.select((s) => s.context.state.crops);
    return Object.values(crops).filter((plot) => !!plot.crop).length;
  };

  // ------------------------------------------- boot sampler (P113), 100 ms
  // When did textures / the display list / the loader LAST change after
  // navigation? Started at load, stopped by the rig at the end of boot().
  const B = (R.bootSampler = { last: "", lastChangeMs: 0, samples: 0 });
  const bootTimer = setInterval(() => {
    try {
      const main = R.glContexts.find(
        (c) => window.__farmGame && c.canvas === window.__farmGame.canvas,
      );
      const scene = window.__farmScene;
      const now = [
        main ? main.textures.size : 0,
        scene && scene.children ? scene.children.list.length : 0,
        scene && scene.load ? scene.load.isLoading() : false,
      ].join("/");
      B.samples++;
      if (now !== B.last) {
        B.last = now;
        B.lastChangeMs = Math.round(performance.now());
      }
    } catch (e) {
      // keep sampling
    }
  }, 100);
  R.stopBootSampler = () => {
    clearInterval(bootTimer);
    return { lastChangeMs: B.lastChangeMs, samples: B.samples, state: B.last };
  };
  // Long tasks from navigation on (boot attribution).
  R.bootLongtasks = [];
  try {
    new PerformanceObserver((list) =>
      list
        .getEntries()
        .forEach((entry) =>
          R.bootLongtasks.push([
            Math.round(entry.startTime),
            Math.round(entry.duration),
          ]),
        ),
    ).observe({ type: "longtask", buffered: true });
  } catch (e) {
    // unsupported
  }

  /** Screen positions (CSS px) of interactive objects whose art can glow. */
  R.hoverTargets = (max) => {
    const game = window.__farmGame;
    const scene = window.__farmScene;
    if (!game || !scene) return [];
    const camera = scene.cameras.main;
    const view = camera.worldView;
    const rect = game.canvas.getBoundingClientRect();
    const scale = rect.width / game.canvas.width;
    const out = [];
    const list = (scene.input && scene.input._list) || [];
    for (const object of list) {
      if (!object.active || !object.input || !object.input.enabled) continue;
      const b = object.getBounds ? object.getBounds() : null;
      if (!b || b.width < 4 || b.height < 4) continue;
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const x = rect.left + (cx - view.x) * camera.zoom * scale;
      const y = rect.top + (cy - view.y) * camera.zoom * scale;
      if (x < 8 || y < 8 || x > innerWidth - 8 || y > innerHeight - 8) continue;
      if (document.elementFromPoint(x, y) !== game.canvas) continue;
      out.push({ x: Math.round(x), y: Math.round(y) });
      if (out.length >= (max || 60)) break;
    }
    return out;
  };

  /** A placed collectible near the view centre, for the landscaping drag. */
  R.dragTarget = () => {
    const game = window.__farmGame;
    const scene = window.__farmScene;
    const bridge = window.__farmBridge;
    if (!game || !scene || !bridge) return null;
    const state = bridge.select((s) => s.context.state);
    const camera = scene.cameras.main;
    const view = camera.worldView;
    const rect = game.canvas.getBoundingClientRect();
    const scale = rect.width / game.canvas.width;
    const cx = view.x + view.width / 2;
    const cy = view.y + view.height / 2;
    let best = null;
    for (const [name, items] of Object.entries(state.collectibles || {})) {
      for (const item of items || []) {
        if (!item.coordinates || item.readyAt > Date.now()) continue;
        const worldX = item.coordinates.x * 16 + 8;
        const worldY = -(item.coordinates.y * 16) + 8;
        const d = Math.hypot(worldX - cx, worldY - cy);
        if (best && d >= best.d) continue;
        const x = rect.left + (worldX - view.x) * camera.zoom * scale;
        const y = rect.top + (worldY - view.y) * camera.zoom * scale;
        if (x < 40 || y < 40 || x > innerWidth - 40 || y > innerHeight - 40)
          continue;
        best = {
          name,
          id: item.id,
          x: Math.round(x),
          y: Math.round(y),
          d,
          tilePx: Math.round(16 * camera.zoom * scale),
        };
      }
    }
    return best;
  };

  /** P067: a whole-tree identity swap, as a real autosave response does. */
  R.resyncState = () => {
    const bridge = window.__farmBridge;
    if (!bridge) return false;
    const state = bridge.select((s) => s.context.state);
    const seen = new Map();
    const clone = (value) => {
      if (!value || typeof value !== "object") return value;
      if (seen.has(value)) return seen.get(value);
      if (
        typeof value.toNumber === "function" &&
        value.constructor &&
        "d" in value
      ) {
        const copy = new value.constructor(value);
        seen.set(value, copy);
        return copy;
      }
      if (value instanceof Date) return new Date(value.getTime());
      const copy = Array.isArray(value) ? [] : {};
      seen.set(value, copy);
      for (const key of Object.keys(value)) copy[key] = clone(value[key]);
      return copy;
    };
    bridge.dispatch({ type: "LAYOUT_APPLIED", state: clone(state) });
    return true;
  };

  /** Live (not lost) WebGL contexts on the page. */
  R.liveContexts = () =>
    R.glContexts.filter((c) => {
      try {
        return !c.gl.isContextLost();
      } catch (e) {
        return false;
      }
    }).length;
};
